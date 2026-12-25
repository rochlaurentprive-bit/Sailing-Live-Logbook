"""Calque des profondeurs : EMODnet (réf. LAT) ou Rijkswaterstaat (réf. NAP)."""
import io, math, sys, time
import numpy as np, requests, tifffile
from PIL import Image, ImageDraw, ImageFont
from commun import MBTiles, lon2x, lat2y

WCS = "https://ows.emodnet-bathymetry.eu/wcs"
PAS = 1.0 / 960.0  # 1/16 de minute d'arc (~115 m)
# (profondeur maximale en m, couleur) ; profondeur négative = découvre
TEINTES = [(0.0, (176, 190, 132)), (2.0, (108, 172, 214)), (5.0, (146, 198, 228)),
           (10.0, (178, 217, 238)), (20.0, (205, 232, 245)), (50.0, (224, 242, 250)),
           (1e9, (240, 249, 253))]
UA = {"User-Agent": "NOROHE-cartes/1.0 (github.com/rochlaurentprive-bit/Sailing-Live-Logbook)"}

def telecharge(params):
    for essai in range(5):
        try:
            r = requests.get(WCS, params=params, headers=UA, timeout=180)
            if r.ok and r.content[:2] in (b"II", b"MM"):
                return tifffile.imread(io.BytesIO(r.content)).astype("float32")
            print("WCS", r.status_code, r.text[:300], file=sys.stderr)
        except requests.RequestException as e:
            print("WCS", e, file=sys.stderr)
        time.sleep(10 * (essai + 1))
    raise SystemExit("EMODnet injoignable : " + str(params))

def grille(bbox):
    """Grille des profondeurs (positives vers le bas), nord en haut."""
    o, s, e, n = bbox
    larg, haut = round((e - o) / PAS), round((n - s) / PAS)
    g = np.full((haut, larg), np.nan, "float32")
    for i in range(math.ceil(e - o)):
        for j in range(math.ceil(n - s)):
            a, b = o + i, min(o + i + 1, e)
            c, d = s + j, min(s + j + 1, n)
            t = telecharge([("service", "WCS"), ("version", "2.0.1"), ("request", "GetCoverage"),
                            ("coverageid", "emodnet__mean"), ("format", "image/tiff"),
                            ("subset", f"Long({a},{b})"), ("subset", f"Lat({c},{d})")])
            x0, y0 = round((a - o) / PAS), round((n - d) / PAS)
            h, w = min(t.shape[0], haut - y0), min(t.shape[1], larg - x0)
            g[y0:y0 + h, x0:x0 + w] = t[:h, :w]
    g[(g < -11000) | (g > 9000)] = np.nan
    prof = -g  # EMODnet donne des altitudes
    print("profondeurs : min %.1f max %.1f, %.0f%% de mer" %
          (np.nanmin(prof), np.nanmax(prof), 100 * np.isfinite(prof).mean()))
    return prof

def rendu(prof, bbox, chemin, nom, attribution, zmin=6, zmax=12):
    o, s, e, n = bbox
    h, w = prof.shape
    pasx, pasy = (e - o) / w, (n - s) / h
    mb = MBTiles(chemin, nom, bbox, zmin, zmax, attribution, overlay=False)
    police = ImageFont.truetype("DejaVuSans.ttf", 10)
    seuils = np.array([t[0] for t in TEINTES[:-1]])
    palette = np.array([t[1] for t in TEINTES], "uint8")
    for z in range(zmin, zmax + 1):
        monde = 256 << z
        for tx in range(int(lon2x(o, z) // 256), int(lon2x(e, z) // 256) + 1):
            lon = (tx * 256 + np.arange(-1, 256) + 0.5) / monde * 360 - 180
            fx = (lon - o) / pasx - 0.5
            for ty in range(int(lat2y(n, z) // 256), int(lat2y(s, z) // 256) + 1):
                my = (ty * 256 + np.arange(-1, 256) + 0.5) / monde
                lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * my))))
                fy = (n - lat) / pasy - 0.5
                dedans = ((fy >= -0.5) & (fy <= h - 0.5))[:, None] & ((fx >= -0.5) & (fx <= w - 0.5))[None, :]
                if not dedans.any():
                    continue
                cx, cy = np.clip(fx, 0, w - 1), np.clip(fy, 0, h - 1)
                x0, y0 = cx.astype(int), cy.astype(int)
                x1, y1 = np.minimum(x0 + 1, w - 1), np.minimum(y0 + 1, h - 1)
                ax, ay = (cx - x0)[None, :], (cy - y0)[:, None]
                v = (prof[np.ix_(y0, x0)] * (1 - ax) * (1 - ay) + prof[np.ix_(y0, x1)] * ax * (1 - ay)
                     + prof[np.ix_(y1, x0)] * (1 - ax) * ay + prof[np.ix_(y1, x1)] * ax * ay)
                plein = np.isfinite(v) & dedans
                if not plein[1:, 1:].any():
                    continue
                classe = np.searchsorted(seuils, np.nan_to_num(v), side="right")
                rgba = np.zeros((256, 256, 4), "uint8")
                c = classe[1:, 1:]
                rgba[..., :3] = palette[c]
                rgba[..., 3] = np.where(plein[1:, 1:], 255, 0)
                trait = ((c != classe[:-1, 1:]) | (c != classe[1:, :-1])) & plein[1:, 1:]
                rgba[trait, :3] = (70, 120, 160)
                image = Image.fromarray(rgba, "RGBA")
                if z >= 11:  # sondes chiffrées
                    d = ImageDraw.Draw(image)
                    for py in range(32, 256, 64):
                        for px in range(32, 256, 64):
                            val = v[py + 1, px + 1]
                            if plein[py + 1, px + 1]:
                                texte = f"{val:.1f}" if abs(val) < 10 else f"{val:.0f}"
                                if val < 0:
                                    texte = f"({-val:.1f})"  # hauteur qui découvre
                                d.text((px, py), texte, font=police, fill=(40, 60, 80, 255), anchor="mm")
                mb.ajoute(z, tx, ty, image)
        print("zoom", z, "tuiles", mb.n, flush=True)
    mb.ferme()
