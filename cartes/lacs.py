"""Lacs néerlandais fermés (sans marée) : EMODnet n'y a pas de fonds (il affiche 0).
On y met les fonds de Rijkswaterstaat (20 m), comptés sous le niveau géré du lac."""
import numpy as np
from PIL import Image, ImageDraw
from seamarks import overpass_q
from terre import anneaux

# nom OSM -> niveau géré en m NAP (valeur basse, approximative, prudente)
NIVEAUX = {"Grevelingenmeer": -0.2, "Veerse Meer": -0.3, "Volkerak": -0.1, "Zoommeer": -0.1,
           "IJsselmeer": -0.4, "Markermeer": -0.4}

# contour grossier (digue à digue), utilisé si OpenStreetMap ne donne pas le lac sous ce nom ;
# la terre est redessinée par-dessus et Rijkswaterstaat n'a de valeurs que sur l'eau
SECOURS = {
    "Grevelingenmeer": [(3.86, 51.755), (3.88, 51.73), (3.93, 51.70), (4.05, 51.665), (4.13, 51.67),
                        (4.15, 51.70), (4.07, 51.75), (3.93, 51.78), (3.87, 51.77)],
    "Veerse Meer": [(3.62, 51.575), (3.66, 51.56), (3.72, 51.545), (3.80, 51.535), (3.85, 51.54),
                    (3.84, 51.56), (3.76, 51.565), (3.70, 51.585), (3.66, 51.60), (3.63, 51.595)],
}

def secours(bbox, lacs):
    o, s, e, n = bbox
    for nom, p in SECOURS.items():
        if nom not in lacs and all(o <= x <= e and s <= y <= n for x, y in p):
            print("lac", nom, ": absent d'OpenStreetMap sous ce nom, contour de secours", flush=True)
            lacs[nom] = {"outer": [p], "inner": []}
    return lacs

def contours(bbox):
    o, s, e, n = bbox
    q = (f'nwr["natural"="water"]["name"~"^({"|".join(NIVEAUX)})$"]({s},{o},{n},{e});out tags geom qt;')
    lacs = {}
    for el in overpass_q(q):
        nom = el["tags"]["name"]
        if el["type"] == "relation":
            for role in ("outer", "inner"):
                segs = [[(p["lon"], p["lat"]) for p in m["geometry"] if p] for m in el.get("members", [])
                        if m.get("geometry") and (m.get("role") or "outer") == role]
                lacs.setdefault(nom, {"outer": [], "inner": []})[role] += list(anneaux(segs))
        elif el.get("geometry"):
            lacs.setdefault(nom, {"outer": [], "inner": []})["outer"].append(
                [(p["lon"], p["lat"]) for p in el["geometry"]])
    return {k: v for k, v in lacs.items() if v["outer"]}

def double(p):
    """Grille deux fois plus fine (interpolation linéaire ; les bords de données restent nets)."""
    for axe in (0, 1):
        a = np.repeat(p, 2, axis=axe)
        suivant = np.concatenate([a.take(range(1, a.shape[axe]), axe), a.take([-1], axe)], axe)
        milieu = (a + suivant) / 2
        impair = [slice(None), slice(None)]
        impair[axe] = slice(1, None, 2)
        impair = tuple(impair)
        a[impair] = np.where(np.isfinite(milieu[impair]), milieu[impair], a[impair])
        p = a
    return p

def applique(bbox, prof, lacs=None, fonds=None):
    """Renvoie la grille (affinée s'il y a un lac dans la zone) avec les fonds des lacs."""
    o, s, e, n = bbox
    lacs = secours(bbox, contours(bbox)) if lacs is None else lacs
    if not lacs:
        return prof
    prof = double(prof)
    h, w = prof.shape
    pts = [p for l in lacs.values() for a in l["outer"] for p in a]
    lon0, lon1 = max(o, min(p[0] for p in pts)), min(e, max(p[0] for p in pts))
    lat0, lat1 = max(s, min(p[1] for p in pts)), min(n, max(p[1] for p in pts))
    if fonds is None:
        fonds = rijkswaterstaat((lon0, lat0, lon1, lat1))
    lon = o + (np.arange(w) + 0.5) * (e - o) / w
    for nom, l in lacs.items():
        img = Image.new("L", (w, h), 0)
        d = ImageDraw.Draw(img)
        for role, encre in (("outer", 1), ("inner", 0)):
            for a in l[role]:
                d.polygon([((x - o) / (e - o) * w, (n - y) / (n - s) * h) for x, y in a], fill=encre)
        dedans = np.asarray(img) > 0
        lignes = np.nonzero(dedans.any(1))[0]
        recu = 0
        for i in lignes:
            cols = np.nonzero(dedans[i])[0]
            lat = n - (i + 0.5) * (n - s) / h
            v = fonds(lon[cols], np.full(len(cols), lat)) + NIVEAUX[nom]  # profondeur sous le niveau géré
            prof[i, cols] = v
            recu += int(np.isfinite(v).sum())
        print("lac", nom, ":", int(dedans.sum()), "points,", recu, "avec fond", flush=True)
        if dedans.sum() > 1000 and not recu:
            if nom == "Grevelingenmeer":
                raise SystemExit("aucun fond Rijkswaterstaat pour " + nom)
            print("ATTENTION : pas de fond pour", nom, ": aucune profondeur affichée sur ce lac")
    return prof

def rijkswaterstaat(bbox):
    """Fonction (lon, lat) -> profondeur sous NAP, à partir des grilles de Rijkswaterstaat."""
    from pyproj import Transformer
    import fond_nl
    vers_rd = Transformer.from_crs(4326, 28992, always_xy=True)
    xs, ys = vers_rd.transform([bbox[0], bbox[2], bbox[0], bbox[2]], [bbox[1], bbox[1], bbox[3], bbox[3]])
    g, (x0, y1) = fond_nl.mosaique((min(xs), min(ys), max(xs), max(ys)))
    def lire(lon, lat):
        x, y = vers_rd.transform(lon, lat)
        i = ((np.asarray(x) - x0) / fond_nl.RES).astype(int)
        j = ((y1 - np.asarray(y)) / fond_nl.RES).astype(int)
        ok = (i >= 0) & (i < g.shape[1]) & (j >= 0) & (j < g.shape[0])
        v = np.full(len(i), np.nan, "float32")
        v[ok] = -g[j[ok], i[ok]]
        return v
    return lire
