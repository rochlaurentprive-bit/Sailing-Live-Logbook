"""Diagnostic : ce que renvoie Rijkswaterstaat autour du Grevelingen (tailles de dalle, position, valeurs)."""
import io, re
import numpy as np, tifffile
from pyproj import Transformer
from fond_nl import BASE, requete

vers = Transformer.from_crs(4326, 28992, always_xy=True)
POINTS = {"sud": (4.00, 51.70), "centre": (3.97, 51.73), "nord": (3.93, 51.75), "veere": (3.70, 51.57)}

def demande(service, couche, a, c, cote, echelle):
    axes = ("X", "Y")
    p = [("service", "WCS"), ("version", "2.0.1"), ("request", "GetCoverage"), ("coverageid", couche),
         ("format", "image/tiff"), ("subset", f"X({a},{a + cote})"), ("subset", f"Y({c},{c + cote})")]
    if echelle:
        n = int(cote / echelle)
        p.append(("scalesize", f"i({n}),j({n})"))
    r = requete(BASE.format(service), p)
    if r is None or r.content[:2] not in (b"II", b"MM"):
        return "refus " + ("-" if r is None else r.text[:200].replace("\n", " "))
    with tifffile.TiffFile(io.BytesIO(r.content)) as f:
        page = f.pages[0]
        t = page.asarray().astype("float64")
        tags = {k: page.tags[k].value for k in ("ModelTiepointTag", "ModelPixelScaleTag", "ModelTransformationTag",
                                               "GDAL_NODATA") if k in page.tags}
    ok = np.isfinite(t) & (np.abs(t) < 10000)
    val = np.round(np.percentile(t[ok], [0, 50, 100]), 2).tolist() if ok.any() else None
    return f"forme {t.shape} valides {100 * ok.mean():.0f}% valeurs {val} {tags}"

for service in ("bodemhoogte_20mtr", "bodemhoogte_1mtr"):
    cap = requete(BASE.format(service), dict(service="WCS", version="2.0.1", request="GetCapabilities")).text
    ids = re.findall(r"CoverageId>([^<]+)<", cap)
    print("==", service, ids[:12], flush=True)
    if not ids:
        continue
    couche = ids[0]
    d = requete(BASE.format(service), dict(service="WCS", version="2.0.1", request="DescribeCoverage", coverageid=couche)).text
    for motif in (r'axisLabels="[^"]+"', r"lowerCorner>[^<]+", r"upperCorner>[^<]+", r"offsetVector[^>]*>[^<]+",
                  r"low>[^<]+", r"high>[^<]+", r"pos>[^<]+"):
        print(re.findall(motif, d)[:2])
    pas = 20 if "20mtr" in service else 1
    for nom, (lon, lat) in POINTS.items():
        x, y = vers.transform(lon, lat)
        a, c = round(x / 20) * 20 - 1000, round(y / 20) * 20 - 1000
        print(nom, "RD", a, c)
        print("  2 km natif   :", demande(service, couche, a, c, 2000, None), flush=True)
        print("  2 km à 20 m  :", demande(service, couche, a, c, 2000, 20), flush=True)
        if pas == 20:
            print("  10 km à 20 m :", demande(service, couche, a - 4000, c - 4000, 10000, 20), flush=True)
