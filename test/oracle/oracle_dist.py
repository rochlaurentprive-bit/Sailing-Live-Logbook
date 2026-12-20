# Oracle du lot « distance du trajet » : trajectoires synthétiques de vérité connue + bruit GPS gaussien (graine fixe), écrites dans dist_cases.json.
# La vérité est calculée sur la trajectoire SANS bruit (mètres locaux) ; la somme brute des segments bruités (ancien calcul) est aussi calculée ici.
import math, json, os, random
CASES = []
LAT0, LON0 = 48.0, -4.5
M_LAT = 1852 * 60.0
M_LON = M_LAT * math.cos(LAT0 * D2R)
def ll(x, y): return (LAT0 + y / M_LAT, LON0 + x / M_LON)
def hav_nm(a, b):
    R = 3440.065
    dl, dn = (b[0] - a[0]) * D2R, (b[1] - a[1]) * D2R
    h = math.sin(dl / 2) ** 2 + math.cos(a[0] * D2R) * math.cos(b[0] * D2R) * math.sin(dn / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))
def make(name, path, dt, dur, sig, sogf, seed, drop=None, stw=None, nosog=False, outliers=None, truth=None, note=''):
    """path(t) -> (x, y) en mètres, sogf(t) -> nœuds vrais ; renvoie les points bruités"""
    rng = random.Random(seed)
    pts, t = [], 0.0
    while t <= dur + 1e-9:
        if not (drop and drop[0] <= t < drop[1]):
            x, y = path(t)
            nx, ny = x + rng.gauss(0, sig), y + rng.gauss(0, sig)
            if outliers and any(abs(t - o[0]) < 1e-6 for o in outliers):
                o = [o for o in outliers if abs(t - o[0]) < 1e-6][0]; nx, ny = nx + o[1], ny + o[2]
            la, lo = ll(nx, ny)
            s = max(0.0, sogf(t) + rng.gauss(0, 0.05 if sogf(t) < 1 else 0.1))
            p = {'t': int(t * 1000), 'lat': round(la, 7), 'lon': round(lo, 7), 'sog': None if nosog else round(s, 3)}
            if stw is not None: p['stw'] = round(max(0.0, stw(t) + rng.gauss(0, 0.05)), 3)
            pts.append(p)
        t += dt
    # vérité : longueur de la trajectoire sans bruit, échantillonnée finement
    L, prev = 0.0, path(0.0)
    tt = 0.0
    while tt < dur:
        tt = min(dur, tt + 1.0); cur = path(tt); L += math.hypot(cur[0] - prev[0], cur[1] - prev[1]); prev = cur
    raw = sum(hav_nm((pts[i - 1]['lat'], pts[i - 1]['lon']), (pts[i]['lat'], pts[i]['lon'])) for i in range(1, len(pts)))
    CASES.append({'name': name, 'points': pts, 'truth_nm': truth if truth is not None else L / 1852.0, 'raw_nm': raw, 'dur': dur, 'note': note})
KN = 1852 / 3600.0
rest = lambda t: (0.0, 0.0)
for sig in (2, 5, 10, 20):
    make(f'à l\'arrêt 1 h, bruit {sig} m, un point toutes les 5 s', rest, 5, 3600, sig, lambda t: 0.05, 100 + sig)
make('à l\'arrêt 1 h, bruit 10 m, vitesse fond bruitée (0,15 ± 0,12 nd)', rest, 5, 3600, 10, lambda t: 0.15, 7)
make('à l\'arrêt 1 h, bruit 10 m, un point toutes les 10 s (enregistrement normal)', rest, 10, 3600, 10, lambda t: 0.05, 8)
for sig in (5, 10, 20):
    make(f'dérive 0,4 nd cap est 1 h, bruit {sig} m', lambda t: (0.4 * KN * t, 0.0), 5, 3600, sig, lambda t: 0.4, 200 + sig)
for sig in (3, 5, 10):
    make(f'6 nd plein est 1 h, bruit {sig} m, un point toutes les 5 s', lambda t: (6 * KN * t, 0.0), 5, 3600, sig, lambda t: 6.0, 300 + sig)
make('6 nd plein est 1 h, bruit 5 m, un point toutes les 10 s', lambda t: (6 * KN * t, 0.0), 10, 3600, 5, lambda t: 6.0, 31)
make('6 nd, vitesse surface 5 nd (courant contraire 1 nd), bruit 5 m', lambda t: (6 * KN * t, 0.0), 5, 3600, 5, lambda t: 6.0, 32, stw=lambda t: 5.0)
make('6 nd sans vitesse fond enregistrée (positions seules), bruit 5 m', lambda t: (6 * KN * t, 0.0), 5, 3600, 5, lambda t: 6.0, 33, nosog=True)
make('6 nd avec un saut de 2 NM (un point)', lambda t: (6 * KN * t, 0.0), 5, 3600, 5, lambda t: 6.0, 34, outliers=[(1800, 0.0, 2 * 1852.0)])
make('6 nd avec 3 points consécutifs à 2 NM (multitrajet)', lambda t: (6 * KN * t, 0.0), 5, 3600, 5, lambda t: 6.0, 35, outliers=[(1800, 0.0, 3704.0), (1805, 0.0, 3704.0), (1810, 0.0, 3704.0)])
make('tunnel : 6 nd, 5 min sans réception (de 20 à 25 min), puis segment direct', lambda t: (6 * KN * t, 0.0), 5, 3600, 5, lambda t: 6.0, 36, drop=(1200, 1500))
for R, T in ((30, 720.0), (45, 900.0)):
    make(f'mouillage : évitage sur un cercle de {R} m (période {int(T/60)} min), bruit 5 m, 2 h', lambda t, R=R, T=T: (R * math.cos(2 * math.pi * t / T), R * math.sin(2 * math.pi * t / T)), 5, 7200, 5,
         lambda t, R=R, T=T: 2 * math.pi * R / T / KN, 40 + R, truth=0.0, note='la trajectoire fait ~0,5 nd mais ne va nulle part')
def trip(t):   # 30 min à 5 nd vers l'est, 30 min au mouillage, 30 min à 5 nd retour
    if t <= 1800: return (5 * KN * t, 0.0)
    if t <= 3600: return (5 * KN * 1800, 0.0)
    return (5 * KN * 1800 - 5 * KN * (t - 3600), 0.0)
make('sortie : 30 min à 5 nd, 30 min au mouillage (bruit 8 m), 30 min de retour', trip, 5, 5400, 8, lambda t: 5.0 if (t < 1800 or t > 3600) else 0.05, 50)
OUT_D = {'cases': CASES}
json.dump(OUT_D, open(os.path.join(HERE, 'dist_cases.json'), 'w'), separators=(',', ':'))
