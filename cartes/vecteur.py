"""Données que NOROHE dessine lui-même (net à tous les zooms), rangées dans le MBTiles des profondeurs :
  grille(col, lig, data) : profondeurs en décimètres (int32, deflate), blocs de 128×128, nord en haut ;
  cote(col, lig, data)   : terre découpée aux mêmes blocs, JSON [[anneau, …], …] en 1e-6 degré (deflate).
Les tuiles image du fichier restent, à petite échelle, pour les autres lecteurs MBTiles."""
import json, sqlite3, zlib
import numpy as np, shapefile
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
from shapely import STRtree
from terre import anneaux

BLOC = 128
VIDE = -2147483648

def terre(bbox, shp, eaux=()):
    """Terre (trait de côte OSM moins les plans d'eau `eaux`, relations Overpass) : liste de polygones."""
    cadre = box(*bbox)
    morceaux = []
    for f in shapefile.Reader(shp).iterShapes(bbox=list(bbox)):
        debuts = list(f.parts) + [len(f.points)]
        ext, trous = [], []
        for a, b in zip(debuts, debuts[1:]):
            pts = f.points[a:b]
            aire = sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:]))
            (ext if aire < 0 else trous).append(pts)
        for e in ext:
            p = Polygon(e, trous if len(ext) == 1 else []).buffer(0).intersection(cadre)
            if not p.is_empty:
                morceaux.append(p.simplify(2e-5))
    sol = unary_union(morceaux)
    lacs = []
    for rel in eaux:
        pleins = [Polygon(a).buffer(0) for a in _anneaux(rel, "outer")]
        iles = [Polygon(a).buffer(0) for a in _anneaux(rel, "inner")]
        if pleins:
            lacs.append(unary_union(pleins).difference(unary_union(iles)))
    if lacs:
        sol = sol.difference(unary_union(lacs))
    return [p for p in getattr(sol, "geoms", [sol]) if p.geom_type == "Polygon" and not p.is_empty]

def _anneaux(rel, role):
    segs = [[(p["lon"], p["lat"]) for p in m["geometry"] if p]
            for m in rel.get("members", []) if m.get("geometry") and (m.get("role") or "outer") == role]
    return anneaux(segs)

def ecrit(chemin, prof, bbox, polygones):
    o, s, e, n = bbox
    h, w = prof.shape
    pasx, pasy = (e - o) / w, (n - s) / h
    db = sqlite3.connect(chemin)
    db.executescript("CREATE TABLE grille(col INTEGER, lig INTEGER, data BLOB);"
                     "CREATE UNIQUE INDEX grille_index ON grille(col, lig);"
                     "CREATE TABLE cote(col INTEGER, lig INTEGER, data BLOB);"
                     "CREATE UNIQUE INDEX cote_index ON cote(col, lig);")
    meta = dict(norohe_vecteur="1", grille=json.dumps(dict(o=o, n=n, px=pasx, py=pasy, w=w, h=h, bloc=BLOC)))
    db.executemany("INSERT OR REPLACE INTO metadata VALUES(?,?)", meta.items())
    arbre = STRtree(polygones) if polygones else None
    for lig in range((h + BLOC - 1) // BLOC):
        for col in range((w + BLOC - 1) // BLOC):
            t = np.full((BLOC, BLOC), VIDE, "<i4")
            p = prof[lig * BLOC:(lig + 1) * BLOC, col * BLOC:(col + 1) * BLOC]
            fini = np.isfinite(p)
            t[:p.shape[0], :p.shape[1]][fini] = np.round(p[fini] * 10).astype("<i4")
            if fini.any():
                db.execute("INSERT INTO grille VALUES(?,?,?)", (col, lig, zlib.compress(t.tobytes(), 9)))
            if arbre is None:
                continue
            x0, y1 = o + col * BLOC * pasx, n - lig * BLOC * pasy
            cadre = box(x0, max(s, y1 - BLOC * pasy), min(e, x0 + BLOC * pasx), y1)
            terres = []
            for i in arbre.query(cadre):
                g = polygones[i].intersection(cadre)
                for q in getattr(g, "geoms", [g]):
                    if q.geom_type == "Polygon" and not q.is_empty:
                        terres.append([[[round(x * 1e6), round(y * 1e6)] for x, y in r.coords]
                                       for r in (q.exterior, *q.interiors)])
            if terres:
                db.execute("INSERT INTO cote VALUES(?,?,?)",
                           (col, lig, zlib.compress(json.dumps(terres, separators=(",", ":")).encode(), 9)))
    db.commit()
    db.close()
