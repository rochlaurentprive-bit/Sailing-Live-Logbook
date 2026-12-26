"""python habille.py <profondeurs.mbtiles> <osm.geojsonseq> <o> <s> <e> <n>
Ajoute à une carte de profondeurs NOROHE le fond terrestre OpenStreetMap, et retire de la terre
les eaux intérieures (lacs, fleuves, canaux) que le trait de côte marin laisse en terre.
Table ajoutée : fond(col, lig, data), dalles web au niveau 11, JSON compressé, coordonnées en 1e-5 degré."""
import json, math, sqlite3, sys, zlib
import numpy as np
import shapely
from shapely.geometry import Polygon, box, shape
from shapely.strtree import STRtree

Z, VIDE = 11, -2147483648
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
        return ("c", True)
    if u in ("residential", "industrial", "commercial", "retail"):
        return ("u", True)
    return None

def tuile(lon, lat):
    k = 2 ** Z
    return (int((lon + 180) / 360 * k),
            int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * k))

def cadre(x, y):
    k = 2 ** Z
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
                x, y = tuile(g.x, g.y)
                dalles.setdefault((x, y), {}).setdefault("n", []).append(
                    [round(g.x * 1e5), round(g.y * 1e5), t["name"], VILLES[t["place"]]])
                continue
            g = shapely.simplify(g, 3e-5)
            if aire:
                g = shapely.make_valid(g)
            if c == "e":
                for p in parties(g, "Polygon"):
                    eaux.append(p)
                    noms.append(t.get("name", ""))
            x0, y0, x1, y1 = g.bounds
            (i0, j0), (i1, j1) = tuile(max(x0, bbox[0]), min(y1, bbox[3])), tuile(min(x1, bbox[2]), max(y0, bbox[1]))
            for i in range(i0, i1 + 1):
                for j in range(j0, j1 + 1):
                    m = shapely.clip_by_rect(g, *cadre(i, j))
                    if m.is_empty:
                        continue
                    if aire:
                        v = [[plat(r.coords) for r in (p.exterior, *p.interiors)]
                             for p in parties(m, "Polygon")]
                    else:
                        v = [plat(p.coords) for p in parties(m, "LineString")]
                    if v:
                        dalles.setdefault((i, j), {}).setdefault(c, []).extend(v)
    return dalles, eaux, noms

def retire_eau(db, eaux, noms, fonds):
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
        rang = db.execute("SELECT data FROM grille WHERE col=? AND lig=?", (col, lig)).fetchone()
        avant = (np.frombuffer(zlib.decompress(rang[0]), "<i4") if rang
                 else np.full(B * B, VIDE, "<i4")).reshape(B, B)
        g = avant.copy()
        lon, lat = np.meshgrid(x0 + (np.arange(B) + .5) * G["px"], y1 - (np.arange(B) + .5) * G["py"])
        if devenu is not None and not devenu.is_empty:
            g[shapely.contains_xy(devenu, lon, lat)] = VIDE
        for i in ids:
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

def habille(carte, osm, bbox, fonds=None):
    dalles, eaux, noms = lire(osm, bbox)
    print("fond : %d dalles, %d surfaces d'eau" % (len(dalles), len(eaux)), flush=True)
    if callable(fonds) and getattr(fonds, "paresseux", False):
        vus = [e for e, n in zip(eaux, noms) if n in NIVEAUX]
        print("plans d'eau avec fonds connus :", sorted({n for n in noms if n in NIVEAUX}), flush=True)
        fonds = fonds(shapely.union_all(vus).bounds) if vus else None
    db = sqlite3.connect(carte)
    retire_eau(db, eaux, noms, fonds)
    db.executescript("DROP TABLE IF EXISTS fond; CREATE TABLE fond(col INTEGER, lig INTEGER, data BLOB);"
                     "CREATE UNIQUE INDEX fond_index ON fond(col, lig);")
    for (i, j), d in dalles.items():
        db.execute("INSERT INTO fond VALUES(?,?,?)", (i, j, zlib.compress(
            json.dumps(d, separators=(",", ":"), ensure_ascii=False).encode(), 9)))
    db.execute("INSERT OR REPLACE INTO metadata VALUES('fond', ?)", (str(Z),))
    db.commit()
    db.execute("VACUUM")
    db.close()

if __name__ == "__main__":
    import lacs
    def fonds(b):
        return lacs.rijkswaterstaat(b)
    fonds.paresseux = True
    habille(sys.argv[1], sys.argv[2], [float(v) for v in sys.argv[3:7]], fonds)
