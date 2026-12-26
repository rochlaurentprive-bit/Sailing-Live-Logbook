"""python fin.py <profondeurs.mbtiles> <releve.nc> <crédit>
Incruste un relevé fin (grille NetCDF lat/lon, référencée à la basse mer comme le reste de la carte).
La maille de la carte est divisée par deux (blocs deux fois plus grands, même découpage géographique :
la table de la terre ne change pas). Chaque maille prend la valeur la moins profonde du relevé (prudence)."""
import json, sqlite3, sys, zlib
import numpy as np
import netCDF4
import lacs

VIDE = -2147483648

def releve(chemin):
    d = netCDF4.Dataset(chemin)
    lon, lat = np.asarray(d["lon"][:], "float64"), np.asarray(d["lat"][:], "float64")
    for nom, v in d.variables.items():
        if v.ndim == 2 and v.shape == (len(lat), len(lon)) and v.dtype.kind in "fi":
            if any(k in nom.lower() for k in ("depth", "elevation", "mean")):
                return lon, lat, v, nom
    raise SystemExit("pas de grille de profondeurs dans " + chemin + " : " + str(list(d.variables)))

def incruste(carte, chemin, credit):
    db = sqlite3.connect(carte)
    G = json.loads(dict(db.execute("SELECT name, value FROM metadata"))["grille"])
    B = G["bloc"]
    lon, lat, v, nom = releve(chemin)
    px, py, B2 = G["px"] / 2, G["py"] / 2, B * 2
    # le relevé ramené sur la nouvelle maille : valeur la moins profonde de chaque maille
    i0 = int((lon.min() - G["o"]) / px) - 1
    j0 = int((G["n"] - lat.max()) / py) - 1
    larg = int((lon.max() - G["o"]) / px) + 2 - i0
    haut = int((G["n"] - lat.min()) / py) + 2 - j0
    haut_bas = np.full((haut, larg), np.inf, "float32")   # minimum des valeurs
    haut_haut = np.full((haut, larg), -np.inf, "float32")   # maximum (si le fichier compte en altitude)
    ii = ((lon - G["o"]) / px).astype(int) - i0
    for a in range(0, len(lat), 400):
        z = np.ma.filled(v[a:a + 400].astype("float32"), np.nan)
        z[np.abs(z) > 12000] = np.nan
        jj = ((G["n"] - lat[a:a + 400]) / py).astype(int) - j0
        y, x = np.nonzero(np.isfinite(z))
        np.minimum.at(haut_bas, (jj[y], ii[x]), z[y, x])
        np.maximum.at(haut_haut, (jj[y], ii[x]), z[y, x])
    connu = np.isfinite(haut_bas)
    assert connu.any(), "relevé vide"
    # sens du fichier : comparé à la carte (profondeurs positives)
    cartes_, fins = [], []
    anciens = {(c, l): np.frombuffer(zlib.decompress(d), "<i4").reshape(B, B)
               for c, l, d in db.execute("SELECT col, lig, data FROM grille")}
    for j, i in zip(*(a[::97] for a in np.nonzero(connu))):
        I, J = (i + i0) // 2, (j + j0) // 2
        g = anciens.get((I // B, J // B))
        if g is not None and g[J % B, I % B] != VIDE and g[J % B, I % B] > 30:
            cartes_.append(g[J % B, I % B] / 10)
            fins.append(haut_bas[j, i])
    assert len(fins) > 50, "relevé et carte ne se recouvrent pas"
    ecart_pos = np.median(np.abs(np.array(cartes_) - np.array(fins)))
    ecart_neg = np.median(np.abs(np.array(cartes_) + np.array(fins)))
    valeurs = haut_bas if ecart_pos < ecart_neg else -haut_haut
    print("relevé « %s » : écart médian avec la carte %.2f m sur %d points (%s)" %
          (nom, min(ecart_pos, ecart_neg), len(fins), "profondeurs" if ecart_pos < ecart_neg else "altitudes"))
    assert min(ecart_pos, ecart_neg) < 1.5, "référence ou sens douteux : rien n'est modifié"
    blocs = {(c, l) for c, l in anciens}
    for j, i in zip(*(a[::500] for a in np.nonzero(connu))):
        blocs.add(((i + i0) // B2, (j + j0) // B2))
    modif = 0
    db.execute("DELETE FROM grille")
    for col, lig in sorted(blocs):
        g = anciens.get((col, lig))
        p = np.full((B, B), np.nan, "float32") if g is None else np.where(g == VIDE, np.nan, g / 10).astype("float32")
        p = lacs.double(p)
        # partie du relevé qui tombe dans ce bloc
        x0, y0 = col * B2 - i0, lig * B2 - j0
        a, b = max(x0, 0), min(x0 + B2, larg)
        c, d = max(y0, 0), min(y0 + B2, haut)
        if a < b and c < d:
            fen = p[c - y0:d - y0, a - x0:b - x0]
            src = valeurs[c:d, a:b]
            ok = connu[c:d, a:b]
            fen[ok] = src[ok]
            modif += int(ok.sum())
        q = np.where(np.isfinite(p), np.round(np.nan_to_num(p) * 10), VIDE).astype("<i4")
        if (q != VIDE).any():
            db.execute("INSERT INTO grille VALUES(?,?,?)", (col, lig, zlib.compress(q.tobytes(), 9)))
    G.update(px=px, py=py, bloc=B2, w=G["w"] * 2, h=G["h"] * 2)
    db.execute("UPDATE metadata SET value=? WHERE name='grille'", (json.dumps(G),))
    db.execute("UPDATE metadata SET value=value||? WHERE name='attribution'", (" · " + credit,))
    db.commit()
    db.execute("VACUUM")
    db.close()
    print("maille %.0f m ; %d mailles prises au relevé fin" % (py * 111000, modif), flush=True)
    return modif

if __name__ == "__main__":
    incruste(sys.argv[1], sys.argv[2], sys.argv[3])
