"""python habille.py <profondeurs.mbtiles> <osm.geojsonseq> <o> <s> <e> <n>
Ajoute à une carte de profondeurs NOROHE le fond terrestre OpenStreetMap, et retire de la terre
les eaux intérieures (lacs, fleuves, canaux) que le trait de côte marin laisse en terre.
Table ajoutée : fond2(niv, col, lig, data), dalles web aux niveaux 11 et 13, JSON compressé, coordonnées en 1e-5 degré."""
import json, math, sqlite3, sys, zlib
import numpy as np
import shapely
from shapely.geometry import Polygon, box, shape
from shapely.strtree import STRtree

VIDE = -2147483648
# deux niveaux de dalles : vue d'ensemble (zooms 11-12) et détail (13 et plus).
# Par niveau : simplification (degrés), plus petite surface gardée (degrés²), classes gardées.
NIV = {11: (3e-4, 2e-5, {"v", "u", "l", "d", "f", "r1", "r2", "r3", "n"}),
       13: (5e-5, 5e-7, {"v", "u", "l", "d", "f", "r1", "r2", "r3", "r4", "n"})}
MARE = 3e-7   # en dessous (~2000 m²), une eau intérieure reste de la terre
# niveau géré (m NAP) des plans d'eau dont on sait compter les fonds Rijkswaterstaat
NIVEAUX = {"Grevelingenmeer": -0.2, "Veerse Meer": -0.3, "Volkerak": -0.1, "Zoommeer": -0.1,
           "Haringvliet": -0.1, "Hollands Diep": -0.1}
ROUTES = {"motorway": "r1", "trunk": "r1", "primary": "r2", "secondary": "r2", "tertiary": "r3",
          "unclassified": "r3", "residential": "r4", "living_street": "r4"}
VERT = {"forest", "meadow", "grass", "orchard", "wood", "wetland", "heath", "scrub", "park", "grassland"}
VILLES = {"city": 1, "town": 2, "village": 3, "hamlet": 4}

def classe(t, geom):
    """(classe, est_une_surface) d'un objet OSM, ou None."""
    aire = geom in ("Polygon", "MultiPolygon")
    if geom == "Point":
        return ("n", False) if t.get("place") in VILLES and t.get("name") else None
    if t.get("natural") == "water" or t.get("waterway") in ("riverbank", "dock") or t.get("landuse") in ("reservoir", "basin"):
        return ("e", True) if aire else None
    if not aire:
        if t.get("waterway") in ("river", "canal") and t.get("tunnel") != "yes":
            return ("l", False)
        if t.get("highway") in ROUTES:
            return (ROUTES[t["highway"]], False)
        if t.get("railway") == "rail":
            return ("f", False)
        if t.get("man_made") in ("dyke", "breakwater", "groyne", "pier"):
            return ("d", False)
        return None
    u = t.get("landuse") or t.get("natural") or t.get("leisure")
    if u in VERT:
        return ("v", True)
    if u == "farmland":
        return None
    if u in ("residential", "industrial", "commercial", "retail"):
        return ("u", True)
    return None

def tuile(lon, lat, z):
    k = 2 ** z
    return (int((lon + 180) / 360 * k),
            int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * k))

def cadre(x, y, z):
    k = 2 ** z
    lat = lambda j: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * j / k))))
    return (x / k * 360 - 180, lat(y + 1), (x + 1) / k * 360 - 180, lat(y))

def plat(coords):
    a = np.round(np.asarray(coords) * 1e5).astype("int64")
    return a.ravel().tolist()

def parties(g, genre):
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == genre and not p.is_empty]

def lire(chemin, bbox):
    """Dalles du fond, et surfaces d'eau avec leur nom."""
    dalles, eaux, noms = {}, [], []
    emprise = box(*bbox)
    with open(chemin, encoding="utf-8") as f:
        for ligne in f:
            o = json.loads(ligne.lstrip("\x1e"))
            t = o.get("properties") or {}
            c = classe(t, o["geometry"]["type"])
            if c is None:
                continue
            c, aire = c
            g = shape(o["geometry"])
            if not g.intersects(emprise):
                continue
            if c == "n":
                for z, (_, _, gardes) in NIV.items():
                    if z == 11 and VILLES[t["place"]] > 3:
                        continue
                    x, y = tuile(g.x, g.y, z)
                    dalles.setdefault((z, x, y), {}).setdefault("n", []).append(
                        [round(g.x * 1e5), round(g.y * 1e5), t["name"], VILLES[t["place"]]])
                continue
            if aire:
                g = shapely.make_valid(g)
            if c == "e":   # sert seulement à retirer l'eau de la terre : pas dessiné
                for p in parties(shapely.simplify(g, 3e-5), "Polygon"):
                    if p.area >= MARE:
                        eaux.append(p)
                        noms.append(t.get("name", ""))
                continue
            for z, (tol, mini, gardes) in NIV.items():
                if c not in gardes or (aire and g.area < mini):
                    continue
                h = shapely.simplify(g, tol)
                if h.is_empty:
                    continue
                if aire:
                    h = shapely.make_valid(h)
                x0, y0, x1, y1 = h.bounds
                i0, j0 = tuile(max(x0, bbox[0]), min(y1, bbox[3]), z)
                i1, j1 = tuile(min(x1, bbox[2]), max(y0, bbox[1]), z)
                for i in range(i0, i1 + 1):
                    for j in range(j0, j1 + 1):
                        m = shapely.clip_by_rect(h, *cadre(i, j, z))
                        if m.is_empty:
                            continue
                        if aire:
                            v = [[plat(r.coords) for r in (p.exterior, *p.interiors)]
                                 for p in parties(m, "Polygon") if p.area >= mini / 4]
                        else:
                            v = [plat(p.coords) for p in parties(m, "LineString")]
                        if v:
                            dalles.setdefault((z, i, j), {}).setdefault(c, []).extend(v)
    return dalles, eaux, noms

def retire_eau(db, eaux, noms, fonds, grille=True):
    """Retire les eaux de la terre. Dans les eaux intérieures : fonds Rijkswaterstaat quand ils sont
    connus, sinon rien (la source marine n'y a que des zéros, qui passeraient pour un estran)."""
    meta = dict(db.execute("SELECT name, value FROM metadata"))
    G = json.loads(meta["grille"])
    B = G["bloc"]
    if not eaux:
        return 0, 0
    arbre = STRtree(eaux)
    blocs = change = avec = 0
    for col, lig in db.execute("SELECT col, lig FROM cote UNION SELECT col, lig FROM grille").fetchall():
        x0, y1 = G["o"] + col * B * G["px"], G["n"] - lig * B * G["py"]
        c = box(x0, y1 - B * G["py"], x0 + B * G["px"], y1)
        ids = arbre.query(c, predicate="intersects")
        if not len(ids):
            continue
        blocs += 1
        data = db.execute("SELECT data FROM cote WHERE col=? AND lig=?", (col, lig)).fetchone()
        devenu = None
        if data:
            terre = []
            for poly in json.loads(zlib.decompress(data[0])):
                r = [np.asarray(a) / 1e6 for a in poly]
                terre.append(shapely.make_valid(Polygon(r[0], r[1:])))
            terre = shapely.union_all(terre)
            eau = shapely.union_all([shapely.intersection(eaux[i], c) for i in ids])
            devenu = terre.intersection(eau)
            if not devenu.is_empty:
                reste = terre.difference(eau)
                t = [[np.round(np.asarray(r.coords) * 1e6).astype("int64").tolist()
                      for r in (p.exterior, *p.interiors)] for p in parties(reste, "Polygon")]
                db.execute("UPDATE cote SET data=? WHERE col=? AND lig=?",
                           (zlib.compress(json.dumps(t, separators=(",", ":")).encode(), 9), col, lig))
        if not grille:   # carte déjà faite de relevés intérieurs : on ne retire que l'eau de la terre
            continue
        rang = db.execute("SELECT data FROM grille WHERE col=? AND lig=?", (col, lig)).fetchone()
        avant = (np.frombuffer(zlib.decompress(rang[0]), "<i4") if rang
                 else np.full(B * B, VIDE, "<i4")).reshape(B, B)
        g = avant.copy()
        lon, lat = np.meshgrid(x0 + (np.arange(B) + .5) * G["px"], y1 - (np.arange(B) + .5) * G["py"])
        if devenu is not None and not devenu.is_empty:
            efface = shapely.contains_xy(devenu, lon, lat)
            for i in ids:
                if noms[i] in ("IJsselmeer", "Markermeer"):
                    efface &= ~shapely.contains_xy(eaux[i], lon, lat)
            g[efface] = VIDE
        for i in ids:
            if noms[i] in ("IJsselmeer", "Markermeer"):
                continue   # leurs fonds Rijkswaterstaat sont déjà dans la carte : on les garde
            m = shapely.contains_xy(eaux[i], lon, lat)
            if not m.any():
                continue
            g[m & (g <= 30)] = VIDE  # à l'intérieur des terres, la source marine n'est pas fiable sous 3 m
            niveau = NIVEAUX.get(noms[i])
            if niveau is None or fonds is None:
                continue
            v = fonds(lon[m], lat[m]) + niveau
            connu = np.isfinite(v)
            g[m] = np.where(connu, np.round(np.nan_to_num(v) * 10), g[m]).astype("<i4")
            avec += int(connu.sum())
        n = int((g != avant).sum())
        if not n:
            continue
        change += n
        db.execute("DELETE FROM grille WHERE col=? AND lig=?", (col, lig))
        if (g != VIDE).any():
            db.execute("INSERT INTO grille VALUES(?,?,?)", (col, lig, zlib.compress(g.tobytes(), 9)))
    print("eaux intérieures : %d blocs, %d mailles corrigées, %d avec fond Rijkswaterstaat"
          % (blocs, change, avec), flush=True)
    return change, avec

# Eaux à marée des Pays-Bas : le modèle européen (115 m) y invente des estrans dans les ports.
# On prend les relevés Rijkswaterstaat (20 m, référencés au NAP) ramenés à peu près à la basse mer.
NL_MER = (3.2, 51.2, 4.6, 52.1)

def sous_nap(lon, lat):
    """Mètres à retirer à une profondeur NAP (valeurs prudentes ; Escaut occidental plus marnant)."""
    return np.where((lat < 51.47) & (lon > 3.4), 3.0, 2.0)

def mer_nl(db, eaux, fonds):
    G = json.loads(dict(db.execute("SELECT name, value FROM metadata"))["grille"])
    B = G["bloc"]
    arbre = STRtree(eaux) if eaux else None
    emprise = box(*NL_MER)
    change = 0
    for col, lig, data in db.execute("SELECT col, lig, data FROM grille").fetchall():
        x0, y1 = G["o"] + col * B * G["px"], G["n"] - lig * B * G["py"]
        c = box(x0, y1 - B * G["py"], x0 + B * G["px"], y1)
        if not c.intersects(emprise):
            continue
        g = np.frombuffer(zlib.decompress(data), "<i4").reshape(B, B).copy()
        lon, lat = np.meshgrid(x0 + (np.arange(B) + .5) * G["px"], y1 - (np.arange(B) + .5) * G["py"])
        mer = shapely.contains_xy(emprise, lon, lat)
        for i in (arbre.query(c, predicate="intersects") if arbre else []):
            mer &= ~shapely.contains_xy(eaux[i], lon, lat)
        if not mer.any():
            continue
        v = fonds(lon[mer], lat[mer]) - sous_nap(lon[mer], lat[mer])
        connu = np.isfinite(v)
        if not connu.any():
            continue
        # sans relevé mais à côté d'un relevé (port, pied de digue) : un estran du modèle européen n'est pas fiable
        releve = np.zeros(g.shape, bool)
        releve[mer] = connu
        proche = releve.copy()
        for _ in range(4):
            p = np.pad(proche, 1)
            proche = p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
        douteux = mer & ~releve & proche & (g <= 0) & (g != -2147483648)
        g[douteux] = -2147483648
        g[mer] = np.where(connu, np.round(np.nan_to_num(v) * 10), g[mer]).astype("<i4")
        change += int(connu.sum())
        db.execute("UPDATE grille SET data=? WHERE col=? AND lig=?", (zlib.compress(g.tobytes(), 9), col, lig))
    print("mer néerlandaise : %d mailles prises aux relevés Rijkswaterstaat" % change, flush=True)
    for nom, x, y in (("Roompot entrée", 3.6720, 51.6207), ("Roompot chenal", 3.6745, 51.6212)):
        i, j = int((x - G["o"]) / G["px"]), int((G["n"] - y) / G["py"])
        r = db.execute("SELECT data FROM grille WHERE col=? AND lig=?", (i // B, j // B)).fetchone()
        if r:
            print(nom, np.frombuffer(zlib.decompress(r[0]), "<i4")[(j % B) * B + i % B] / 10, "m")
    return change

ETROIT = 0.0018   # largeur moyenne (degrés, ~150 m) sous laquelle les mailles débordent sur les berges

def etroites(db, eaux, noms):
    """Canaux et petites eaux : la source y mélange eau et berge (faux « 0 », faux estrans). On n'affiche rien."""
    G = json.loads(dict(db.execute("SELECT name, value FROM metadata"))["grille"])
    B = G["bloc"]
    l = [p.buffer(2 * G["px"]) for p, n in zip(eaux, noms)
         if n not in NIVEAUX and n not in ("IJsselmeer", "Markermeer") and 2 * p.area / p.length < ETROIT]
    if not l:
        return 0
    # les grands plans d'eau voisins (lacs, Veerse Meer) gardent leurs fonds jusqu'à la rive
    larges = [p for p in eaux if 2 * p.area / p.length >= ETROIT]
    grands = STRtree(larges) if larges else None
    arbre, change = STRtree(l), 0
    for col, lig, data in db.execute("SELECT col, lig, data FROM grille").fetchall():
        x0, y1 = G["o"] + col * B * G["px"], G["n"] - lig * B * G["py"]
        bloc = box(x0, y1 - B * G["py"], x0 + B * G["px"], y1)
        ids = arbre.query(bloc, predicate="intersects")
        if not len(ids):
            continue
        g = np.frombuffer(zlib.decompress(data), "<i4").reshape(B, B).copy()
        lon, lat = np.meshgrid(x0 + (np.arange(B) + .5) * G["px"], y1 - (np.arange(B) + .5) * G["py"])
        m = np.zeros(g.shape, bool)
        for i in ids:
            m |= shapely.contains_xy(l[i], lon, lat)
        m &= g != VIDE
        for i in (grands.query(bloc, predicate="intersects") if grands else []):
            m &= ~shapely.contains_xy(larges[i], lon, lat)
        if not m.any():
            continue
        change += int(m.sum())
        g[m] = VIDE
        db.execute("UPDATE grille SET data=? WHERE col=? AND lig=?", (zlib.compress(g.tobytes(), 9), col, lig))
    print("canaux et petites eaux : %d mailles douteuses masquées" % change, flush=True)
    return change

def ecrit_fond(db, dalles):
    db.executescript("DROP TABLE IF EXISTS fond; DROP TABLE IF EXISTS fond2;"
                     "CREATE TABLE fond2(niv INTEGER, col INTEGER, lig INTEGER, data BLOB);"
                     "CREATE UNIQUE INDEX fond2_index ON fond2(niv, col, lig);")
    for (z, i, j), d in dalles.items():
        db.execute("INSERT INTO fond2 VALUES(?,?,?,?)", (z, i, j, zlib.compress(
            json.dumps(d, separators=(",", ":"), ensure_ascii=False).encode(), 9)))
    db.execute("DELETE FROM metadata WHERE name='fond'")
    db.execute("INSERT OR REPLACE INTO metadata VALUES('fond2', ?)", (",".join(map(str, sorted(NIV))),))

def habille(carte, osm, bbox, fonds=None, grille=True):
    dalles, eaux, noms = lire(osm, bbox)
    print("fond : %d dalles, %d surfaces d'eau" % (len(dalles), len(eaux)), flush=True)
    paresseux = grille and getattr(fonds, "paresseux", False)
    mer = None
    if paresseux:
        vus = [e for e, n in zip(eaux, noms) if n in NIVEAUX]
        print("plans d'eau avec fonds connus :", sorted({n for n in noms if n in NIVEAUX}), flush=True)
        source = fonds
        fonds = source(shapely.union_all(vus).bounds) if vus else None
        o, s_, e, n = bbox
        z = (max(o, NL_MER[0]), max(s_, NL_MER[1]), min(e, NL_MER[2]), min(n, NL_MER[3]))
        if z[0] < z[2] and z[1] < z[3]:
            mer = source(z)
    db = sqlite3.connect(carte)
    retire_eau(db, eaux, noms, fonds if grille else None, grille)
    if mer:
        mer_nl(db, eaux, mer)
    if grille:
        etroites(db, eaux, noms)
    ecrit_fond(db, dalles)
    db.commit()
    db.execute("VACUUM")
    db.close()

if __name__ == "__main__":
    import lacs
    def fonds(b):
        return lacs.rijkswaterstaat(b)
    fonds.paresseux = True
    habille(sys.argv[1], sys.argv[2], [float(v) for v in sys.argv[3:7]], fonds)
