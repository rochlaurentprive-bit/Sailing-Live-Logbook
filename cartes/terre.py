"""Masque terre/eau : trait de côte OSM (land-polygons) moins les grands plans d'eau intérieurs."""
import os, sys
import numpy as np, shapefile
from PIL import Image, ImageDraw
from seamarks import overpass_q

Image.MAX_IMAGE_PIXELS = None

def anneaux(segments):
    """Recolle des segments en anneaux fermés."""
    bouts = [list(s) for s in segments if len(s) > 1]
    index = {}
    for i, s in enumerate(bouts):
        index.setdefault(s[0], []).append(i)
        index.setdefault(s[-1], []).append(i)
    pris = set()
    for i, s in enumerate(bouts):
        if i in pris:
            continue
        pris.add(i)
        a = list(s)
        while a[0] != a[-1]:
            j = next((k for k in index.get(a[-1], []) if k not in pris), None)
            if j is None:
                break
            pris.add(j)
            t = bouts[j]
            a += t[1:] if t[0] == a[-1] else t[::-1][1:]
        if len(a) > 3:
            yield a

def masque(bbox, forme, shp, plans_d_eau=True):
    """uint8 (h, w) : 255 = terre. `forme` = taille de la grille des profondeurs, sur-échantillonnée 4×."""
    o, s, e, n = bbox
    h, w = forme[0] * 4, forme[1] * 4
    img = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(img)
    def px(pts):
        return [((x - o) / (e - o) * w, (n - y) / (n - s) * h) for x, y in pts]
    lecteur = shapefile.Reader(shp)
    for forme_ in lecteur.iterShapes(bbox=[o, s, e, n]):
        debuts = list(forme_.parts) + [len(forme_.points)]
        for a, b in zip(debuts, debuts[1:]):
            pts = forme_.points[a:b]
            aire = sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:]))
            d.polygon(px(pts), fill=255 if aire < 0 else 0)  # horaire = contour extérieur
    q = f'rel["natural"="water"]({s},{o},{n},{e});out geom qt;'
    eaux = overpass_q(q) if plans_d_eau else []
    for rel in eaux:
        for role, encre in (("outer", 0), ("inner", 255)):
            segs = [[(p["lon"], p["lat"]) for p in m["geometry"] if p]
                    for m in rel.get("members", []) if m.get("geometry") and (m.get("role") or "outer") == role]
            for a in anneaux(segs):
                d.polygon(px(a), fill=encre)
    m = np.asarray(img)
    print("terre : %.0f%%, plans d'eau : %d" % (100 * (m > 0).mean(), len(eaux)))
    return m, eaux
