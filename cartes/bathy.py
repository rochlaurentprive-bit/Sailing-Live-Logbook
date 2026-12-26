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

COUVERTURE = (-35.999, 15.001, 42.999, 89.999)  # emprise du modèle EMODnet

def reduit(t, k):
    """Moyenne par blocs k×k (vues d'ensemble)."""
    h, w = t.shape[0] // k * k, t.shape[1] // k * k
    return t[:h, :w].reshape(h // k, k, w // k, k).mean((1, 3))

def grille(bbox, k=1):
    """Grille des profondeurs (positives vers le bas), nord en haut ; k = facteur de réduction."""
    o, s, e, n = bbox
    pas = PAS * k
    larg, haut = round((e - o) / pas), round((n - s) / pas)
    g = np.full((haut, larg), np.nan, "float32")
    for i in range(math.ceil(e - o)):
        for j in range(math.ceil(n - s)):
            a, b = o + i, min(o + i + 1, e)
            c, d = s + j, min(s + j + 1, n)
            a, c = max(a, COUVERTURE[0]), max(c, COUVERTURE[1])
            b, d = min(b, COUVERTURE[2]), min(d, COUVERTURE[3])
            if b - a < PAS or d - c < PAS:
                continue  # hors du modèle, ou reste d'arrondi (bande de largeur nulle)
            t = telecharge([("service", "WCS"), ("version", "2.0.1"), ("request", "GetCoverage"),
                            ("coverageid", "emodnet__mean"), ("format", "image/tiff"),
                            ("subset", f"Long({a},{b})"), ("subset", f"Lat({c},{d})")])
            if k > 1:
                t = reduit(t, k)
            x0, y0 = round((a - o) / pas), round((n - d) / pas)
            h, w = min(t.shape[0], haut - y0), min(t.shape[1], larg - x0)
            g[y0:y0 + h, x0:x0 + w] = t[:h, :w]
    g[(g < -11000) | (g > 9000)] = np.nan
    prof = -g  # EMODnet donne des altitudes
    print("profondeurs : min %.1f max %.1f, %.0f%% de mer" %
          (np.nanmin(prof), np.nanmax(prof), 100 * np.isfinite(prof).mean()))
    return prof

def relief(prof):
    """Ombrage doux (-1..1), lumière du nord-ouest."""
    v = np.nan_to_num(prof)
    gy, gx = np.gradient(v)
    return np.clip((gx + gy) / (2.0 + np.abs(gx) + np.abs(gy)), -1, 1).astype("float32")

RAMPE = np.array([-6, 0, 0.2, 2, 5, 10, 20, 50, 200, 2000], "float32")
TONS = np.array([(176, 196, 166), (150, 196, 178), (38, 128, 190), (56, 158, 208), (100, 192, 222),
                 (146, 216, 232), (190, 233, 240), (218, 242, 246), (176, 214, 236), (120, 172, 214)], "float32")
# courbes bathymétriques (m), chiffrées sur la carte
COURBES = np.array([2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 3000, 4000, 5000], "float32")
TERRE = {"standard": (246, 233, 186), "moderne": (244, 240, 230)}

def sonde(d, x, y, val, police, petite, style):
    """Sonde en mètres ; valeur soulignée = hauteur qui découvre."""
    a = abs(val)
    dm = int(a * 10 + 0.5) if a < 21 else int(a) * 10
    entier, dixieme = str(dm // 10), str(dm % 10) if a < 21 and dm % 10 else ""
    w1, w2 = d.textlength(entier, font=police), d.textlength(dixieme, font=petite) if dixieme else 0
    x0 = x - (w1 + w2) / 2
    opts = dict(anchor="ls", fill=(12, 40, 62, 255))
    if style == "moderne":
        opts.update(stroke_width=1, stroke_fill=(255, 255, 255, 170))
    d.text((x0, y + 3), entier, font=police, **opts)
    if dixieme:
        d.text((x0 + w1, y + 6), dixieme, font=petite, **opts)
    if val <= -0.05:
        d.line([(x0, y + 6), (x0 + w1, y + 6)], fill=(12, 40, 62, 255))

def chiffres(d, trait, niv, police):
    """Écrit la profondeur sur les courbes : au plus une étiquette par quart de tuile."""
    for cy in (64, 192):
        for cx in (64, 192):
            ys, xs = np.nonzero(trait[cy - 44:cy + 44, cx - 44:cx + 44] & (niv[cy - 44:cy + 44, cx - 44:cx + 44] >= 1))
            if len(ys) < 12:
                continue
            i = int(np.argmin((ys - 44) ** 2 + (xs - 44) ** 2))
            x, y = cx - 44 + int(xs[i]), cy - 44 + int(ys[i])
            n = int(niv[y, x])
            val = int(COURBES[n - 2]) if n >= 2 else 0  # niv 1 = courbe 0 m, niv 2 = 2 m…
            d.text((x, y), str(val), font=police, anchor="mm", fill=(20, 60, 110, 255),
                   stroke_width=2, stroke_fill=(255, 255, 255, 235))

def rendu(prof, bbox, chemin, nom, attribution, zmin=6, zmax=12, style="standard", terre=None):
    o, s, e, n = bbox
    h, w = prof.shape
    pasx, pasy = (e - o) / w, (n - s) / h
    mb = MBTiles(chemin, nom, bbox, zmin, zmax, attribution, overlay=False)
    police = ImageFont.truetype("DejaVuSans-Oblique.ttf", 11)
    petite = ImageFont.truetype("DejaVuSans-Oblique.ttf", 8)
    police_cote = ImageFont.truetype("DejaVuSans-Oblique.ttf", 10)
    seuils = np.array([t[0] for t in TEINTES[:-1]])
    palette = np.array([t[1] for t in TEINTES], "uint8")
    ombre = relief(prof) if style == "moderne" else None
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
                niv = np.searchsorted(np.concatenate(([0], COURBES)), np.nan_to_num(v), side="right")
                ici, haut_, gauche = niv[1:, 1:], niv[:-1, 1:], niv[1:, :-1]
                trait = ((ici != haut_) | (ici != gauche)) & plein[1:, 1:]
                rgba[..., 3] = np.where(plein[1:, 1:], 255, 0)
                if style == "moderne":
                    val = np.nan_to_num(v[1:, 1:])
                    rgb = np.stack([np.interp(val, RAMPE, TONS[:, k]) for k in range(3)], -1)
                    ix = np.clip(np.rint(fx[1:]), 0, w - 1).astype(int)
                    iy = np.clip(np.rint(fy[1:]), 0, h - 1).astype(int)
                    om = (ombre[np.ix_(y0[1:], x0[1:])] * (1 - ax[:, 1:]) * (1 - ay[1:])
                          + ombre[np.ix_(y0[1:], x1[1:])] * ax[:, 1:] * (1 - ay[1:])
                          + ombre[np.ix_(y1[1:], x0[1:])] * (1 - ax[:, 1:]) * ay[1:]
                          + ombre[np.ix_(y1[1:], x1[1:])] * ax[:, 1:] * ay[1:])
                    rgb += om[..., None] * 34
                    rgb[trait] = rgb[trait] * 0.3 + 255 * 0.7
                    rgba[..., :3] = np.clip(rgb, 0, 255)
                else:
                    rgba[..., :3] = palette[c]
                    rgba[trait, :3] = (38, 88, 138)
                sec = np.zeros((256, 256), bool)
                if terre is not None:  # trait de côte OSM
                    th, tw = terre.shape
                    lon1 = lon - o
                    jx = np.clip((lon1 / (e - o) * tw).astype(int), 0, tw - 1)
                    jy = np.clip(((n - lat) / (n - s) * th).astype(int), 0, th - 1)
                    sol = (terre[np.ix_(jy, jx)] > 0) & dedans
                    sec = sol[1:, 1:]
                    rgba[sec] = TERRE[style] + (255,)
                    cote = (sol[1:, 1:] != sol[:-1, 1:]) | (sol[1:, 1:] != sol[1:, :-1])
                    cote &= dedans[1:, 1:]
                    rgba[cote] = ((90, 80, 60, 255) if style == "standard" else (58, 96, 110, 255))
                image = Image.fromarray(rgba, "RGBA")
                if z >= 11:  # sondes chiffrées, décimale en indice (convention des cartes marines)
                    d = ImageDraw.Draw(image)
                    for py in range(32, 256, 64):
                        for px in range(32, 256, 64):
                            if plein[py + 1, px + 1] and not sec[py, px]:
                                sonde(d, px, py, float(v[py + 1, px + 1]), police, petite, style)
                if z >= (10 if zmax >= 11 else zmax - 1):
                    cote_niv = np.where(ici != haut_, np.maximum(ici, haut_), np.maximum(ici, gauche))
                    chiffres(ImageDraw.Draw(image), trait & ~sec, cote_niv, police_cote)
                mb.ajoute(z, tx, ty, image, reduire=style == "standard")
        print("zoom", z, "tuiles", mb.n, flush=True)
    mb.ferme()
