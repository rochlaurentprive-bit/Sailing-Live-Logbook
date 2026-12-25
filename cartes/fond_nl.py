"""python fond_nl.py <dossier> : fonds des eaux néerlandaises (Rijkswaterstaat, réf. NAP)."""
import io, json, math, os, re, sys, time
import numpy as np, requests, tifffile
from pyproj import Transformer
import bathy, vecteur
from bathy import UA

BASE = "https://geo.rijkswaterstaat.nl/services/ogc/gdr/{0}/ows"
SOURCES = [("bodemhoogte_20mtr", "bodemhoogte_20mtr__bodemhoogte_20mtr"),
           ("bodemhoogte_ijsselmeergebied", "bodemhoogte_ijsselmeergebied__bodemhoogte_ijg_2022")]
RES, DALLE = 20.0, 25000.0  # maille (m) et côté d'une requête (m)

def requete(url, params):
    for essai in range(4):
        try:
            r = requests.get(url, params=params, headers=UA, timeout=240)
            if r.status_code < 500:
                return r
            print("WCS", r.status_code, r.text[:200], file=sys.stderr)
        except requests.RequestException as e:
            print("WCS", e, file=sys.stderr)
        time.sleep(10 * (essai + 1))
    return None

def blocs(url, couche, axes, a, b, c, e):
    """Demande une dalle ; si le serveur ne la donne pas, réessaie puis la coupe en quatre."""
    w, h = int(round((b - a) / RES)), int(round((e - c) / RES))
    for essai in range(3):
        r = requete(url, [("service", "WCS"), ("version", "2.0.1"), ("request", "GetCoverage"),
                          ("coverageid", couche), ("format", "image/tiff"),
                          ("subset", f"{axes[0]}({a},{b})"), ("subset", f"{axes[1]}({c},{e})"),
                          ("scalesize", f"i({w}),j({h})")])
        if r is not None and r.content[:2] in (b"II", b"MM"):
            yield a, c, tifffile.imread(io.BytesIO(r.content))
            return
        print("dalle refusée", (a, c, b, e), "-" if r is None else r.text[:300].replace("\n", " "), flush=True)
        time.sleep(5 * (essai + 1))
    if min(b - a, e - c) <= 6500:
        print("ATTENTION : dalle manquante", (a, c, b, e), flush=True)
        return
    mx, my = a + round((b - a) / 2 / RES) * RES, c + round((e - c) / 2 / RES) * RES
    for xa, xb in ((a, mx), (mx, b)):
        for ya, yb in ((c, my), (my, e)):
            yield from blocs(url, couche, axes, xa, xb, ya, yb)

def mosaique(emprise=(0.0, 300000.0, 300000.0, 625000.0)):
    """Grille RD (EPSG:28992) couvrant les Pays-Bas, altitude en m NAP."""
    x0, y0 = [math.floor(v / RES) * RES for v in emprise[:2]]
    x1, y1 = [math.ceil(v / RES) * RES for v in emprise[2:]]
    g = np.full((int((y1 - y0) / RES), int((x1 - x0) / RES)), np.nan, "float32")
    for service, couche in SOURCES:
        url = BASE.format(service)
        d = requete(url, dict(service="WCS", version="2.0.1", request="DescribeCoverage", coverageid=couche)).text
        axes = re.search(r'axisLabels="([^"]+)"', d).group(1).split()
        bas = [float(v) for v in re.search(r"lowerCorner>([^<]+)<", d).group(1).split()]
        haut = [float(v) for v in re.search(r"upperCorner>([^<]+)<", d).group(1).split()]
        print(couche, axes, bas, haut, flush=True)
        recu = 0
        for xa in np.arange(x0, x1, DALLE):
            for ya in np.arange(y0, y1, DALLE):
                a, b = max(xa, bas[0]), min(xa + DALLE, haut[0], x1)
                c, e = max(ya, bas[1]), min(ya + DALLE, haut[1], y1)
                if b - a < RES or e - c < RES:
                    continue
                for a2, c2, t in blocs(url, couche, axes, a, b, c, e):
                    t = t.astype("float32")
                    t[~((t > -10000) & (t < 10000))] = np.nan
                    if np.isfinite(t).any() and np.nanpercentile(np.abs(t), 50) > 100:
                        t /= 100  # certaines grilles sont en centimètres
                    t[(t < -100) | (t > 2)] = np.nan  # terre et valeurs aberrantes
                    i, j = int(round((a2 - x0) / RES)), int(round((y1 - (c2 + t.shape[0] * RES)) / RES))
                    bloc = g[j:j + t.shape[0], i:i + t.shape[1]]
                    t = t[:bloc.shape[0], :bloc.shape[1]]
                    np.copyto(bloc, t, where=np.isfinite(t))
                    recu += 1
        print(couche, ":", recu, "dalles", flush=True)
    return g, (x0, y1)

def main(sortie):
    cfg = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "regions.json")))
    bbox = cfg["7-eaux-interieures-nl"]["bbox"]
    o, s, e, n = bbox
    g, (x0, y1) = mosaique()
    if not np.isfinite(g).any():
        raise SystemExit("aucune donnée reçue de Rijkswaterstaat")
    pas = 1 / 2400
    larg, haut = round((e - o) / pas), round((n - s) / pas)
    prof = np.full((haut, larg), np.nan, "float32")
    vers_rd = Transformer.from_crs(4326, 28992, always_xy=True)
    lon = o + (np.arange(larg) + 0.5) * pas
    for l0 in range(0, haut, 200):
        lat = n - (np.arange(l0, min(l0 + 200, haut)) + 0.5) * pas
        x, y = vers_rd.transform(*np.meshgrid(lon, lat))
        i = ((x - x0) / RES).astype(int)
        j = ((y1 - y) / RES).astype(int)
        ok = (i >= 0) & (i < g.shape[1]) & (j >= 0) & (j < g.shape[0])
        bloc = prof[l0:l0 + len(lat)]
        bloc[ok] = -g[j[ok], i[ok]]
    print("profondeurs NAP : min %.1f max %.1f, %.1f%% couvert" %
          (np.nanmin(prof), np.nanmax(prof), 100 * np.isfinite(prof).mean()))
    os.makedirs(sortie, exist_ok=True)
    for style in os.environ.get("STYLES", "standard").split():
        f = os.path.join(sortie, f"7-eaux-interieures-nl_profondeurs-NAP_{style}.mbtiles")
        bathy.rendu(prof, bbox, f, f"Profondeurs eaux néerlandaises (NAP, {style})", "Rijkswaterstaat (CC0)",
                    8, 11, style=style)
        vecteur.ecrit(f, prof, bbox, [])

if __name__ == "__main__":
    main(sys.argv[1])
