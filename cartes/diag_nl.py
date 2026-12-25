"""Diagnostic : une même fenêtre de 2 km, extraite de demandes de tailles différentes."""
import io
import numpy as np, tifffile
from pyproj import Transformer
from fond_nl import BASE, requete

vers = Transformer.from_crs(4326, 28992, always_xy=True)
POINTS = {"sud": (4.00, 51.70), "centre": (3.97, 51.73), "nord": (3.93, 51.75)}
COUCHES = ["bodemhoogte_20mtr__bodemhoogte_20mtr", "bodemhoogte_20mtr__bodemhoogte_20mtr_2024"]

def lit(couche, a, c, b, e):
    p = [("service", "WCS"), ("version", "2.0.1"), ("request", "GetCoverage"), ("coverageid", couche),
         ("format", "image/tiff"), ("subset", f"X({a},{b})"), ("subset", f"Y({c},{e})"),
         ("scalesize", f"i({int((b - a) / 20)}),j({int((e - c) / 20)})")]
    r = requete(BASE.format("bodemhoogte_20mtr"), p)
    if r is None or r.content[:2] not in (b"II", b"MM"):
        print("refus", "-" if r is None else r.text[-300:])
        return None
    with tifffile.TiffFile(io.BytesIO(r.content)) as f:
        page = f.pages[0]
        m = page.tags["ModelTransformationTag"].value
        return page.asarray().astype("float64"), m[3], m[7]

def fraction(bloc, x, y):
    if bloc is None:
        return "refus"
    t, x0, y1 = bloc
    i, j = int((x - 1000 - x0) / 20), int((y1 - (y + 1000)) / 20)
    w = t[j:j + 100, i:i + 100]
    return "%.0f%% (origine %d,%d forme %s)" % (100 * (np.isfinite(w) & (np.abs(w) < 1000)).mean(), x0, y1, t.shape)

for couche in COUCHES:
    print("==", couche, flush=True)
    for nom, (lon, lat) in POINTS.items():
        x, y = vers.transform(lon, lat)
        x, y = round(x / 20) * 20, round(y / 20) * 20
        for cote in (2000, 5000, 10000, 25000):
            a, c = x - cote // 2, y - cote // 2
            print(nom, cote, "m centré :", fraction(lit(couche, a, c, a + cote, c + cote), x, y), flush=True)
        a, c = int(x // 25000) * 25000, int((y - 300000) // 25000) * 25000 + 300000
        print(nom, "dalle de la zone 7 :", fraction(lit(couche, a, c, a + 25000, c + 25000), x, y), flush=True)
