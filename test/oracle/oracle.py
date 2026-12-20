#!/usr/bin/env python3
"""Oracle indépendant de l'application (Python 3, module math seul).
Les formules sont écrites d'après les références citées dans docsrc/audit_calculs.md, SANS lire le code de l'appli.
Sortie : test/oracle/expected.json (entrées + valeurs attendues) et test/fixtures/synth-*.grib / *.json
Usage : python3 test/oracle/oracle.py
"""
import math, json, os, struct, random
R2D = 180.0 / math.pi
D2R = math.pi / 180.0
OUT = {}
HERE = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(HERE, '..', 'fixtures')

# ---------------------------------------------------------------- vent vrai (triangle des vitesses)
# Vent vrai = vent apparent (vecteur dans le repère du bateau, x = proue, y = tribord) + vitesse du bateau (x).
def true_wind(aws, awa, v):
    x = aws * math.cos(awa * D2R) - v
    y = aws * math.sin(awa * D2R)
    return math.hypot(x, y), math.atan2(y, x) * R2D

tw = []
# (aws, awa, stw, sog, windRef) ; expected computed with the reference choice written below
for aws, awa, stw, sog, ref in [
    (15, 40, 6, 6.4, 'auto'), (15, -40, 6, 6.4, 'auto'), (15, 40, None, 6.4, 'auto'), (15, 40, 6, 6.4, 'ground'),
    (15, 40, 6, 6.4, 'water'), (15, 40, None, 6.4, 'water'), (15, 40, None, None, 'auto'), (15, 40, 6, None, 'ground'),
    (12, 0, 5, 5, 'auto'), (12, 180, 5, 5, 'auto'), (12, -180, 5, 5, 'auto'), (20, 90, 0, 0, 'auto'),
    (0, 0, 6, 6, 'auto'), (8, 150, 7, 7, 'auto'), (25, 30, 8, 8, 'auto'), (11.6619, 59.0362, 6, 6, 'auto'),
    (10, 179, 12, 12, 'auto'), (5, 90, 8, 8, 'auto'), (30, -120, 4, 4, 'auto')]:
    # convention de référence (voile) : vitesse surface si disponible, sinon vitesse fond ; imposé : 'ground' = fond, 'water' = surface
    if ref == 'ground': v = sog; r = 'ground'
    elif ref == 'water': v = stw; r = 'water'
    else:
        if stw is not None: v, r = stw, 'water'
        elif sog is not None: v, r = sog, 'ground'
        else: v, r = None, None
    e = None
    if v is not None:
        s, a = true_wind(aws, awa, v); e = {'tws': s, 'twa': a, 'ref': r}
    tw.append({'in': {'aws': aws, 'awa': awa, 'stw': stw, 'sog': sog, 'ref': ref}, 'exp': e})
OUT['truewind'] = tw

# ---------------------------------------------------------------- géodésie
RN = 3440.065  # rayon moyen 6371,0088 km en milles
def hav(a, b):
    p1, p2 = a[0] * D2R, b[0] * D2R
    dl = (b[1] - a[1]) * D2R
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * RN * math.asin(math.sqrt(h))
def brg(a, b):
    p1, p2 = a[0] * D2R, b[0] * D2R
    dl = (b[1] - a[1]) * D2R
    y = math.sin(dl) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.atan2(y, x) * R2D + 360) % 360
def vincenty(a, b):  # distance sur l'ellipsoïde WGS84 (NM)
    A, F = 6378137.0, 1 / 298.257223563
    B = A * (1 - F)
    U1 = math.atan((1 - F) * math.tan(a[0] * D2R)); U2 = math.atan((1 - F) * math.tan(b[0] * D2R))
    L = (b[1] - a[1]) * D2R
    while L > math.pi: L -= 2 * math.pi
    while L < -math.pi: L += 2 * math.pi
    lam = L
    for _ in range(200):
        sl, cl = math.sin(lam), math.cos(lam)
        ss = math.hypot(math.cos(U2) * sl, math.cos(U1) * math.sin(U2) - math.sin(U1) * math.cos(U2) * cl)
        if ss == 0: return 0.0
        cs = math.sin(U1) * math.sin(U2) + math.cos(U1) * math.cos(U2) * cl
        sg = math.atan2(ss, cs)
        sa = math.cos(U1) * math.cos(U2) * sl / ss
        c2a = 1 - sa * sa
        c2m = cs - 2 * math.sin(U1) * math.sin(U2) / c2a if c2a else 0
        C = F / 16 * c2a * (4 + F * (4 - 3 * c2a))
        lp = lam
        lam = L + (1 - C) * F * sa * (sg + C * ss * (c2m + C * cs * (-1 + 2 * c2m * c2m)))
        if abs(lam - lp) < 1e-12: break
    u2 = c2a * (A * A - B * B) / (B * B)
    Ka = 1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)))
    Kb = u2 / 1024 * (256 + u2 * (-128 + u2 * (74 - 47 * u2)))
    ds = Kb * ss * (c2m + Kb / 4 * (cs * (-1 + 2 * c2m * c2m) - Kb / 6 * c2m * (-3 + 4 * ss * ss) * (-3 + 4 * c2m * c2m)))
    return B * Ka * (sg - ds) / 1852.0
geo = []
for a, b in [((48.0, -4.5), (48.2, -4.0)), ((0.0, 0.0), (1.0 / 60, 0.0)), ((-33.9, 18.4), (-34.5, 19.0)),
             ((10.0, 179.9), (10.0, -179.9)), ((-0.05, 120.0), (0.05, 120.1)), ((80.0, 10.0), (80.5, 40.0)),
             ((51.0, 1.5), (40.7, -74.0)), ((35.0, 140.0), (-35.0, -140.0)), ((60.0, -179.99), (60.0, 179.99)),
             ((48.5, -5.0), (48.5, -5.0)), ((89.0, 0.0), (89.0, 180.0)), ((-60.0, -60.0), (-60.0, 60.0))]:
    geo.append({'a': a, 'b': b, 'hav': hav(a, b), 'brg': brg(a, b) if hav(a, b) > 1e-9 else None, 'vinc': vincenty(a, b) if a != b else 0.0})
OUT['geo'] = geo

# ---------------------------------------------------------------- XTE (écart de route), formule sphérique (Williams, Aviation Formulary)
def xte(A, B, P):
    d13 = hav(A, P) / RN
    t13 = brg(A, P) * D2R
    t12 = brg(A, B) * D2R
    return math.asin(math.sin(d13) * math.sin(t13 - t12)) * RN  # + à droite de la route A->B
xt = []
for A, B, P in [((48.0, -4.0), (48.0, -3.0), (48.05, -3.5)), ((48.0, -4.0), (48.0, -3.0), (47.95, -3.5)),
                ((48.0, -4.0), (49.0, -4.0), (48.5, -3.9)), ((48.0, -4.0), (49.0, -4.0), (48.5, -4.1)),
                ((-34.0, 18.0), (-34.0, 19.0), (-34.02, 18.5)), ((70.0, 20.0), (70.0, 22.0), (70.03, 21.0)),
                ((0.0, 179.9), (0.0, -179.9), (0.02, 180.0)), ((48.0, -4.0), (48.0, -3.0), (48.0, -3.5))]:
    xt.append({'A': A, 'B': B, 'P': P, 'exp': xte(A, B, P), 'leg': hav(A, B)})
OUT['xte'] = xt

# ---------------------------------------------------------------- CPA / TCPA (mouvement relatif ; intégration pas à pas indépendante)
def cpa(own, tgt):
    # own/tgt : (lat, lon, sog, cog) ; plan tangent local autour de own (milles)
    dl = (tgt[1] - own[1] + 540) % 360 - 180   # différence de longitude ramenée à ±180°
    dy = (tgt[0] - own[0]) * 60; dx = dl * 60 * math.cos(own[0] * D2R)
    ov = (own[2] * math.sin(own[3] * D2R), own[2] * math.cos(own[3] * D2R))
    tv = (tgt[2] * math.sin(tgt[3] * D2R), tgt[2] * math.cos(tgt[3] * D2R))
    best = None; bt = None
    for k in range(0, 3 * 3600 * 4):  # 3 h par pas de 0,25 s
        t = k * 0.25 / 3600
        x = dx + (tv[0] - ov[0]) * t; y = dy + (tv[1] - ov[1]) * t
        d = math.hypot(x, y)
        if best is None or d < best: best, bt = d, t
    rel = math.hypot(tv[0] - ov[0], tv[1] - ov[1])
    return {'dist': math.hypot(dx, dy), 'brg': (math.atan2(dx, dy) * R2D + 360) % 360, 'cpa': best, 'tcpa': bt * 60, 'rel': rel}
ais = []
for name, own, tgt in [
    ('face à face', (48.0, -5.0, 6, 90), (48.0, -4.8, 6, 270)),
    ('croisement', (48.0, -5.0, 6, 0), (47.95, -4.9, 8, 300)),
    ('rattrapage', (48.0, -5.0, 8, 90), (48.0, -4.9, 4, 90)),
    ('route parallèle même vitesse', (48.0, -5.0, 6, 90), (48.02, -5.0, 6, 90)),
    ('cible immobile devant', (48.0, -5.0, 5, 90), (48.01, -4.9, 0, 0)),
    ('cible immobile derrière', (48.0, -5.0, 5, 270), (48.0, -4.9, 0, 0)),
    ('nous immobiles, cible approche', (48.0, -5.0, 0, 0), (48.1, -5.0, 10, 180)),
    ('divergent', (48.0, -5.0, 6, 270), (48.0, -4.9, 6, 90)),
    ('hémisphère sud, ouest', (-34.0, -58.0, 7, 45), (-33.9, -57.8, 9, 225)),
    ('antiméridien', (10.0, 179.95, 6, 90), (10.0, -179.95, 6, 270)),
    ('haute latitude', (75.0, 20.0, 5, 0), (75.05, 20.3, 5, 180))]:
    e = cpa(own, tgt); e['name'] = name; e['own'] = own; e['tgt'] = tgt; ais.append(e)
OUT['ais'] = ais

# ---------------------------------------------------------------- point de rosée (Magnus, constantes Alduchov & Eskridge 1996 utilisées par NOAA/Wikipedia)
def dew(t, rh):
    b, c = 17.625, 243.04
    g = math.log(rh / 100) + b * t / (c + t)
    return c * g / (b - g)
OUT['dew'] = [{'t': t, 'rh': rh, 'exp': dew(t, rh)} for t, rh in
              [(20, 50), (25, 60), (0, 80), (-10, 70), (35, 40), (15, 100), (30, 90), (5, 30), (40, 20), (-20, 50)]]
OUT['dew_ref'] = {'20/50': 9.3, '25/60': 16.7}   # valeurs usuelles des tables psychrométriques (arrondies à 0,1 °C)

# ---------------------------------------------------------------- Beaufort (OMM / Met Office), limites basses en nœuds
BFL = [1, 4, 7, 11, 17, 22, 28, 34, 41, 48, 56, 64]
def bft(k):
    n = 0
    for lim in BFL:
        if k >= lim: n += 1
    return n
OUT['bft'] = [{'k': k, 'exp': bft(k)} for k in [0, 0.99, 1, 3.99, 4, 6.99, 7, 10.99, 11, 16.99, 17, 21.99, 22, 27.99, 28, 33.99, 34, 40.99, 41, 47.99, 48, 55.99, 56, 63.99, 64, 90]]
# État de la mer (échelle de Douglas), hauteur significative en m : code 0 = 0 m, 1 = 0-0,1, 2 = 0,1-0,5, 3 = 0,5-1,25, 4 = 1,25-2,5, 5 = 2,5-4, 6 = 4-6, 7 = 6-9, 8 = 9-14, 9 > 14
def douglas(h):
    if h <= 0: return 0
    for i, lim in enumerate([0.1, 0.5, 1.25, 2.5, 4, 6, 9, 14]):
        if h < lim: return i + 1
    return 9
DOUGLAS_FR = ['calme (glassy)', 'ridée', 'belle', 'peu agitée', 'agitée', 'forte', 'très forte', 'grosse', 'très grosse', 'énorme']   # codes OMM 0-9 (Douglas)
OUT['douglas'] = [{'h': h, 'exp': douglas(h), 'fr': DOUGLAS_FR[douglas(h)]} for h in [0, 0.05, 0.1, 0.3, 0.5, 1.0, 1.25, 2.0, 2.5, 3.9, 4, 5.9, 6, 8.9, 9, 13.9, 14, 20]]

# ---------------------------------------------------------------- conversions (définitions exactes)
OUT['units'] = {'kn_kmh': 1.852, 'kn_ms': 1852 / 3600, 'kn_mph': 1852 / 1609.344, 'm_ft': 1 / 0.3048, 'm_fm': 1 / 1.8288,
                'hPa_inHg': 0.029529983, 'hPa_mmHg': 0.750061683, 'hPa_kPa': 0.1, 'bar_psi': 14.5037738, 'L_gal': 1 / 3.785411784,
                'ms_kn': 3600 / 1852}

# ---------------------------------------------------------------- formats de position (degrés, minutes décimales, 3 décimales)
def ddm(v, dec):
    a = abs(v); q = 10 ** dec
    tot = int(round(a * 60 * q))
    d, rest = divmod(tot, 60 * q)
    return d, rest / q
pos = []
for lat, lon in [(48.5, -4.5), (47.9999999, 0.0), (-0.0000001, -0.0000001), (0, 0), (89.99999, 179.9999999), (-33.8688, 151.2093),
                 (48.99999, -4.99999), (12.0083333, -122.9999), (-45.5, 7.00016), (0.0166666, 0.0166666)]:
    pos.append({'lat': lat, 'lon': lon, 'la': ddm(lat, 3), 'lo': ddm(lon, 3), 'la2': ddm(lat, 2), 'lo2': ddm(lon, 2)})
OUT['pos'] = pos

# ---------------------------------------------------------------- polaire : interpolation bilinéaire (TWA puis TWS)
P = {'tws': [6, 10, 14], 'twa': [0, 40, 60, 90, 120, 150, 180],
     'bs': [[0, 0, 0], [3.0, 4.5, 5.2], [4.5, 6.0, 7.0], [5.0, 6.8, 7.8], [4.8, 6.6, 7.9], [4.0, 6.0, 8.0], [3.2, 5.0, 7.0]]}
def bil(tws, twa):
    twa = abs(twa) % 360
    if twa > 180: twa = 360 - twa
    def seg(arr, x):
        if x <= arr[0]: return 0, 0, 0.0
        if x >= arr[-1]: return len(arr) - 1, len(arr) - 1, 0.0
        for i in range(1, len(arr)):
            if x <= arr[i]: return i - 1, i, (x - arr[i - 1]) / (arr[i] - arr[i - 1])
    a0, a1, fa = seg(P['twa'], twa)
    scale, w = 1.0, tws
    if tws < P['tws'][0]: scale = tws / P['tws'][0]; w = P['tws'][0]   # convention : au-dessous du premier vent, proportionnel
    w0, w1, fw = seg(P['tws'], w)
    v = lambda i: P['bs'][i][w0] * (1 - fw) + P['bs'][i][w1] * fw
    return (v(a0) * (1 - fa) + v(a1) * fa) * scale
OUT['polar'] = {'P': P, 'cases': [{'tws': w, 'twa': a, 'exp': bil(w, a)} for w, a in
    [(6, 40), (10, 90), (8, 50), (12, 135), (10, 20), (10, 200), (10, -90), (10, 350), (20, 90), (3, 90), (0, 90), (14, 180), (6, 0), (10, 0), (10, 179.5), (7.3, 77.7)]]}

# ---------------------------------------------------------------- courant = vecteur fond - vecteur surface
def current(cog, sog, hdg, stw, lee=0.0):
    gx, gy = sog * math.sin(cog * D2R), sog * math.cos(cog * D2R)
    c = hdg + lee
    wx, wy = stw * math.sin(c * D2R), stw * math.cos(c * D2R)
    return gx - wx, gy - wy
cu = []
for cog, sog, hdg, stw in [(90, 7, 90, 6), (90, 5, 90, 6), (90, 6.08, 80, 6), (350, 5, 10, 6), (0, 6, 0, 6), (180, 4, 0, 6), (270, 6.5, 260, 6)]:
    ex, ey = current(cog, sog, hdg, stw)
    cu.append({'cog': cog, 'sog': sog, 'hdg': hdg, 'stw': stw, 'cx': ex, 'cy': ey})
OUT['current'] = cu
json.dump(OUT, open(os.path.join(HERE, 'expected.json'), 'w'), indent=1)
print('expected.json écrit :', {k: (len(v) if hasattr(v, '__len__') else v) for k, v in OUT.items()})

# =====================================================================================================
# VOLET ENVIRONNEMENT : fichiers GRIB de synthèse (écrits octet par octet d'après la spécification WMO FM 92 GRIB 1 / GRIB 2)
# =====================================================================================================
import datetime
def bits_pack(vals, widths):
    acc = 0; n = 0
    for v, w in zip(vals, widths):
        acc = (acc << w) | v; n += w
    pad = (-n) % 8
    acc <<= pad; n += pad
    return acc.to_bytes(n // 8, 'big') if n else b''
def sm(v, nbytes):  # entier signe-magnitude (GRIB)
    m = abs(int(v)); b = nbytes * 8
    if v < 0: m |= 1 << (b - 1)
    return m.to_bytes(nbytes, 'big')
REF = datetime.datetime(2026, 7, 1, 12, 0, 0)
REF_MS = int(REF.replace(tzinfo=datetime.timezone.utc).timestamp() * 1000)

# paramètres : (clé, GRIB2 disc, cat, num, GRIB1 param, unité de la valeur écrite)
PARAMS = [('u10', 0, 2, 2, 33), ('v10', 0, 2, 3, 34), ('gust', 0, 2, 22, 180), ('msl', 0, 3, 1, 2),
          ('hs', 10, 0, 3, 100), ('hsDir', 10, 0, 10, 107), ('hsPer', 10, 0, 11, 108),
          ('sw', 10, 0, 8, 105), ('swDir', 10, 0, 7, 104), ('swPer', 10, 0, 9, 106)]
# grille : 5 lignes (lat 51 → 47), 6 colonnes (lon -6 → -1)
LATS = [51, 50, 49, 48, 47]; LONS = [-6, -5, -4, -3, -2, -1]
def field(key, lat, lon, h):
    """champ analytique linéaire en (lat, lon) -> interpolation bilinéaire exacte ; directions : 350° à l'ouest, 10° à l'est (franchissent le nord)"""
    if key == 'u10': return 3.0 + 0.5 * (lat - 48) - 0.2 * (lon + 4) + 0.1 * h
    if key == 'v10': return -4.0 + 0.3 * (lat - 48) + 0.4 * (lon + 4) - 0.05 * h
    if key == 'gust': return 9.0 + 0.2 * (lat - 48) + 0.1 * (lon + 4) + 0.2 * h
    if key == 'msl': return 101300.0 + 100 * (lat - 48) - 50 * (lon + 4) + 30 * h
    if key == 'hs': return 2.0 + 0.1 * (lat - 48) + 0.05 * (lon + 4) + 0.1 * h
    if key == 'sw': return 1.2 + 0.05 * (lat - 48) - 0.02 * (lon + 4) + 0.05 * h
    if key in ('hsPer', 'swPer'): return 8.0 + 0.1 * (lat - 48) + 0.2 * h
    if key in ('hsDir', 'swDir'): return 350.0 + 4.0 * (lon + 6) if lon < -3.5 else 10.0   # valeurs stockées 0..360 : 350, 354, 358 puis 10 (non linéaire volontairement)
    raise KeyError(key)
def dirfield(lat, lon, h):
    # champ de direction : 350° sur les colonnes -6 et -5, 10° sur les colonnes -4... (franchit le nord entre -5 et -4)
    return 350.0 if lon <= -5 else 10.0

def scan_flat(V, ni, nj, scan):
    """V[j][i] canonique -> ordre du fichier selon l'octet de balayage (0x20 : j consécutifs ; 0x10 : lignes en sens alterné)"""
    jc = bool(scan & 0x20); bo = bool(scan & 0x10)
    L = nj if jc else ni; N = ni if jc else nj
    out = []
    for s_ in range(N):
        line = [(V[k][s_] if jc else V[s_][k]) for k in range(L)]
        if bo and (s_ & 1): line = line[::-1]
        out += line
    return out

def g2_msg(key, disc, cat, num, fh, packing='simple', scan=0x00, lon360=True, nbits=16, dec=2):
    nj, ni = len(LATS), len(LONS)
    lats = LATS if not (scan & 0x40) else LATS[::-1]
    V = [[dirfield(la, lo, fh) if key in ('hsDir', 'swDir') else field(key, la, lo, fh) for lo in LONS] for la in lats]
    vals = scan_flat(V, ni, nj, scan)
    sec1 = struct.pack('>IBHHBBBHBBBBBBB', 21, 1, 85, 0, 28, 0, 1, REF.year, REF.month, REF.day, REF.hour, REF.minute, REF.second, 0, 1)
    lo1 = LONS[0] % 360 if lon360 else LONS[0]; lo2 = LONS[-1] % 360 if lon360 else LONS[-1]
    la1, la2 = lats[0], lats[-1]
    sec3 = struct.pack('>IBBIBBH', 72, 3, 0, ni * nj, 0, 0, 0) + struct.pack('>BBIBIBI', 6, 0, 0, 0, 0, 0, 6371229)[0:0]
    # forme de la terre : 6 = sphère 6371229 m ; champs 15-30
    sec3 = struct.pack('>IBBIBBH', 72, 3, 0, ni * nj, 0, 0, 0)
    sec3 += struct.pack('>BBIBIBI', 6, 0, 0, 0, 0, 0, 0)  # shape, scale/val rayon, scale/val grand axe, scale/val petit axe (non utilisés)
    sec3 += struct.pack('>II', ni, nj) + struct.pack('>II', 0, 0xFFFFFFFF)
    sec3 += sm(round(la1 * 1e6), 4) + sm(round(lo1 * 1e6), 4) + bytes([0x30]) + sm(round(la2 * 1e6), 4) + sm(round(lo2 * 1e6), 4)
    sec3 += struct.pack('>II', 1000000, 1000000) + bytes([scan])
    assert len(sec3) == 72, len(sec3)
    sec4 = struct.pack('>IBHHBBBBBHBBIBBIBBI', 34, 4, 0, 0, cat, num, 2, 0, 0, 0, 0, 1, fh, 103, 0, 10, 255, 0, 0)
    sec4 = sec4[:22] + bytes([103, 0]) + struct.pack('>I', 10) + bytes([255, 0]) + struct.pack('>I', 0)
    assert len(sec4) == 34, len(sec4)
    D = dec; q = 10 ** D
    sc = [round(v * q) for v in vals]
    mn = min(sc)
    if packing == 'simple':
        X = [v - mn for v in sc]
        data = bits_pack(X, [nbits] * len(X))
        sec5 = struct.pack('>IBIH', 21, 5, len(vals), 0) + struct.pack('>f', float(mn)) + sm(0, 2) + sm(D, 2) + bytes([nbits, 0])
    else:   # complexe + différences spatiales d'ordre 2 (modèle 5.3), groupes de 4 valeurs
        order = 2
        X = sc[:]
        g1, g2 = X[0], X[1]
        dif = X[:]
        for i in range(len(X) - 1, 1, -1): dif[i] = X[i] - 2 * X[i - 1] + X[i - 2]
        mnd = min(dif[2:])
        stored = [0, 0] + [d - mnd for d in dif[2:]]
        NG = (len(stored) + 3) // 4
        groups = [stored[i * 4:(i + 1) * 4] for i in range(NG)]
        lens = [len(g) for g in groups]
        refs = [min(g) for g in groups]; widths = [(max(g) - min(g)).bit_length() for g in groups]
        nbref = max(refs).bit_length() or 1
        refW = 0; nbW = max(widths).bit_length() or 1
        refL = 4; incL = 1; lastL = lens[-1]
        lens_s = [(l - refL) // incL for l in lens[:-1]] + [0]
        nbL = max(lens_s).bit_length() or 1
        body = bits_pack(refs, [nbref] * NG) + bits_pack(widths, [nbW] * NG) + bits_pack(lens_s, [nbL] * NG)
        flat = []; fw = []
        for g, r, w in zip(groups, refs, widths):
            for v in g: flat.append(v - r); fw.append(w)
        body += bits_pack(flat, fw)
        nx = 4
        data = sm(g1 - 0, nx) + sm(g2, nx) + sm(mnd, nx) + body
        sec5 = struct.pack('>IBIH', 49, 5, len(vals), 3) + struct.pack('>f', 0.0) + sm(0, 2) + sm(D, 2) + bytes([nbref, 0])
        sec5 += bytes([1, 0]) + struct.pack('>II', 0, 0) + struct.pack('>I', NG) + bytes([refW, nbW]) + struct.pack('>I', refL) + bytes([incL]) + struct.pack('>I', lastL) + bytes([nbL, order, nx])
        # R = 0 (références déjà contenues dans les données) ; les valeurs finales sont X / 10^D avec X = sc (pas de décalage mn)
        assert len(sec5) == 49, len(sec5)
    sec6 = struct.pack('>IBB', 6, 6, 255)
    sec7 = struct.pack('>IB', 5 + len(data), 7) + data
    body = sec1 + sec3 + sec4 + sec5 + sec6 + sec7
    total = 16 + len(body) + 4
    return b'GRIB' + bytes([0, 0, disc, 2]) + struct.pack('>Q', total) + body + b'7777'

def g1_msg(key, par, fh, scan=0x00):
    nj, ni = len(LATS), len(LONS)
    lats = LATS if not (scan & 0x40) else LATS[::-1]
    V = [[dirfield(la, lo, fh) if key in ('hsDir', 'swDir') else field(key, la, lo, fh) for lo in LONS] for la in lats]
    vals = scan_flat(V, ni, nj, scan)
    D = 2; q = 10 ** D; sc = [round(v * q) for v in vals]; mn = min(sc); nb = 16
    # PDS 28 octets
    cen, yoc = REF.year // 100 + 1, REF.year % 100
    pds = struct.pack('>I', 28)[1:] + bytes([2, 7, 255, 0, 0xC0, par, 105, 0, 10 if key in ('u10', 'v10', 'gust') else 0, yoc, REF.month, REF.day, REF.hour, REF.minute, 1, fh, 0, 0, 0, 0, 0, cen, 0]) + sm(D, 2)
    pds = pds[:3] + pds[3:]
    pds = pds + bytes(28 - len(pds))
    assert len(pds) == 28, len(pds)
    # PDS : octet 4 table version=2, 5 centre=7, 6 process=255, 7 grid=0, 8 flags=0xC0 (GDS+BMS), 9 par, 10 niveau type, 11-12 niveau, 13 an, 14 mois, 15 jour, 16 h, 17 min, 18 unité=1(h), 19 P1, 20 P2, 21 tri, 22-23 N, 24 manquants, 25 siècle, 26 sous-centre, 27-28 échelle D
    pds = bytearray(28)
    pds[0:3] = (28).to_bytes(3, 'big'); pds[3] = 2; pds[4] = 7; pds[5] = 255; pds[6] = 0; pds[7] = 0x80
    pds[8] = par; pds[9] = 105 if key in ('u10', 'v10', 'gust') else 1; pds[10:12] = (10 if key in ('u10', 'v10', 'gust') else 0).to_bytes(2, 'big')
    pds[12] = yoc; pds[13] = REF.month; pds[14] = REF.day; pds[15] = REF.hour; pds[16] = REF.minute; pds[17] = 1; pds[18] = fh; pds[19] = 0; pds[20] = 0
    pds[24] = cen; pds[26:28] = sm(D, 2)
    la1, la2 = lats[0], lats[-1]
    gds = bytearray(32)
    gds[0:3] = (32).to_bytes(3, 'big'); gds[3] = 0; gds[4] = 255; gds[5] = 0
    gds[6:8] = ni.to_bytes(2, 'big'); gds[8:10] = nj.to_bytes(2, 'big')
    gds[10:13] = sm(round(la1 * 1000), 3); gds[13:16] = sm(round(LONS[0] * 1000), 3); gds[16] = 0x80
    gds[17:20] = sm(round(la2 * 1000), 3); gds[20:23] = sm(round(LONS[-1] * 1000), 3)
    gds[23:25] = (1000).to_bytes(2, 'big'); gds[25:27] = (1000).to_bytes(2, 'big'); gds[27] = scan
    X = [v - mn for v in sc]
    data = bits_pack(X, [nb] * len(X))
    # BDS : octet 4 drapeaux (0 = grille, simple), 5-6 E, 7-10 R (IBM), 11 bits
    def ibm(x):
        if x == 0: return bytes(4)
        s = 0x80 if x < 0 else 0; x = abs(x); e = 0
        while x >= 1: x /= 16; e += 1
        while x < 1 / 16: x *= 16; e -= 1
        m = int(round(x * (1 << 24)))
        if m >= (1 << 24): m >>= 4; e += 1
        return bytes([s | (e + 64)]) + m.to_bytes(3, 'big')
    bds = (11 + len(data) + (len(data) % 2)).to_bytes(3, 'big') + bytes([0]) + sm(0, 2) + ibm(float(mn)) + bytes([nb]) + data
    if len(bds) % 2: bds += b'\0'
    bds = (len(bds)).to_bytes(3, 'big') + bds[3:]
    total = 8 + 28 + 32 + len(bds) + 4
    return b'GRIB' + total.to_bytes(3, 'big') + bytes([1]) + bytes(pds) + bytes(gds) + bds + b'7777'

os.makedirs(FIX, exist_ok=True)
FHS = [0, 3]
def write_file(name, maker):
    with open(os.path.join(FIX, name), 'wb') as f:
        for key, disc, cat, num, par in PARAMS:
            for fh in FHS: f.write(maker(key, disc, cat, num, par, fh))
write_file('synth-g2-simple-ns.grib', lambda k, d, c, n, p, fh: g2_msg(k, d, c, n, fh, 'simple', 0x00, True))
write_file('synth-g2-simple-sn.grib', lambda k, d, c, n, p, fh: g2_msg(k, d, c, n, fh, 'simple', 0x40, False))
write_file('synth-g2-complex3.grib', lambda k, d, c, n, p, fh: g2_msg(k, d, c, n, fh, 'complex', 0x00, True, dec=2))
write_file('synth-g1.grib', lambda k, d, c, n, p, fh: g1_msg(k, p, fh, 0x00))
write_file('synth-g2-simple-jcons.grib', lambda k, d, c, n, p, fh: g2_msg(k, d, c, n, fh, 'simple', 0x20, True))
write_file('synth-g2-simple-boustro.grib', lambda k, d, c, n, p, fh: g2_msg(k, d, c, n, fh, 'simple', 0x10, True))
write_file('synth-g2-complex3-boustro-jcons-sn.grib', lambda k, d, c, n, p, fh: g2_msg(k, d, c, n, fh, 'complex', 0x70, False, dec=2))
write_file('synth-g1-jcons.grib', lambda k, d, c, n, p, fh: g1_msg(k, p, fh, 0x20))
# valeurs attendues (grille des 10 paramètres, 2 échéances) et points de test
def exp_at(key, lat, lon, h, circ=False):
    def f(la, lo, hh): return dirfield(la, lo, hh) if key in ('hsDir', 'swDir') else field(key, la, lo, hh)
    i0 = max(0, min(len(LATS) - 2, int((51 - lat)))); j0 = max(0, min(len(LONS) - 2, int(lon + 6)))
    la0, la1 = LATS[i0], LATS[i0 + 1]; lo0, lo1 = LONS[j0], LONS[j0 + 1]
    fy = (la0 - lat) / (la0 - la1); fx = (lon - lo0) / (lo1 - lo0)
    vv = [f(la0, lo0, h), f(la0, lo1, h), f(la1, lo0, h), f(la1, lo1, h)]
    w = [(1 - fy) * (1 - fx), (1 - fy) * fx, fy * (1 - fx), fy * fx]
    if circ:   # moyenne circulaire pondérée
        sx = sum(wi * math.sin(v * D2R) for wi, v in zip(w, vv)); cy = sum(wi * math.cos(v * D2R) for wi, v in zip(w, vv))
        return (math.atan2(sx, cy) * R2D + 360) % 360
    return sum(wi * v for wi, v in zip(w, vv))
PTS = [(49.5, -4.5), (48.2, -2.7), (50.9, -5.9), (47.1, -1.2), (49.0, -4.5), (48.5, -5.4)]
GR = {'ref_ms': REF_MS, 'fhs': FHS, 'pts': [], 'files': ['synth-g2-simple-ns.grib', 'synth-g2-simple-sn.grib', 'synth-g2-complex3.grib', 'synth-g1.grib', 'synth-g2-simple-jcons.grib', 'synth-g2-simple-boustro.grib', 'synth-g2-complex3-boustro-jcons-sn.grib', 'synth-g1-jcons.grib']}
for la, lo in PTS:
    e = {'lat': la, 'lon': lo}
    for key, *_ in PARAMS:
        circ = key in ('hsDir', 'swDir')
        e[key] = [exp_at(key, la, lo, h, circ) for h in FHS]
    GR['pts'].append(e)
OUT['grib'] = GR

# ---------------------------------------------------------------- Open-Meteo Marine : réponse construite selon la documentation (unixtime, GMT, km/h, direction VERS)
# marée : somme d'harmoniques (M2, S2, K1) + niveau moyen non nul ; le maximum / minimum exact est cherché par balayage à la minute
T0H = 24            # la série commence 24 h avant l'heure pleine courante (past_days = 1)
NH = 24 + 72 + 1
HARM = [(1.6, 12.4206012, 0.3), (0.5, 12.0, 1.1), (0.25, 23.93447, 2.0)]; Z0 = 0.37
def tide_h(th): return Z0 + sum(a * math.cos(2 * math.pi * th / p - ph) for a, p, ph in HARM)
def cur_kmh(th): return abs(3.0 * math.sin(2 * math.pi * th / 12.4206012 + 0.7)) + 0.2
def cur_dir(th): return (70 + 180 * (1 if math.sin(2 * math.pi * th / 12.4206012 + 0.7) < 0 else 0)) % 360
ext = []
prev = None
step = 1 / 60
vals = [(i * step, tide_h(i * step)) for i in range(0, int(NH * 60))]
for i in range(1, len(vals) - 1):
    a, b, c = vals[i - 1][1], vals[i][1], vals[i + 1][1]
    if b > a and b >= c: ext.append({'type': 'PM', 'th': vals[i][0], 'h': b})
    elif b < a and b <= c: ext.append({'type': 'BM', 'th': vals[i][0], 'h': b})
OUT['tide'] = {'T0H': T0H, 'NH': NH, 'harm': HARM, 'z0': Z0, 'ext': ext,
               'cur': [{'th': th, 'kmh': cur_kmh(th), 'dir': cur_dir(th)} for th in range(NH)],
               'h': [tide_h(th) for th in range(NH)]}

# ---------------------------------------------------------------- Windy : réponse construite selon la documentation (ts en ms, vent u/v en m/s, direction des vagues = d'où elles viennent)
def wind_from(u, v): return (math.atan2(-u, -v) * R2D + 360) % 360
OUT['windy'] = {'cases': [{'u': u, 'v': v, 'tws': math.hypot(u, v) * 1.943844, 'from': wind_from(u, v)} for u, v in
                         [(0, -5), (5, 0), (0, 5), (-5, 0), (3, -4), (-3, 4), (0, 0.0001), (2.5, 2.5)]]}
json.dump(OUT, open(os.path.join(HERE, 'expected.json'), 'w'), indent=1)
print('volet environnement écrit :', [f for f in os.listdir(FIX) if f.startswith('synth')])

# ---------------------------------------------------------------- position du soleil (algorithme NOAA / Meeus, sans réfraction)
def sun_noaa(lat, lon, ms):
    jd = ms / 86400000.0 + 2440587.5
    jc = (jd - 2451545.0) / 36525.0
    l0 = (280.46646 + jc * (36000.76983 + jc * 0.0003032)) % 360
    m = 357.52911 + jc * (35999.05029 - 0.0001537 * jc)
    e = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc)
    mr = m * D2R
    c = math.sin(mr) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) + math.sin(2 * mr) * (0.019993 - 0.000101 * jc) + math.sin(3 * mr) * 0.000289
    tl = l0 + c
    om = 125.04 - 1934.136 * jc
    lam = tl - 0.00569 - 0.00478 * math.sin(om * D2R)
    eps0 = 23 + (26 + ((21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813)))) / 60) / 60
    eps = eps0 + 0.00256 * math.cos(om * D2R)
    dec = math.asin(math.sin(eps * D2R) * math.sin(lam * D2R))
    y = math.tan(eps * D2R / 2) ** 2
    l0r = l0 * D2R
    eqt = 4 * R2D * (y * math.sin(2 * l0r) - 2 * e * math.sin(mr) + 4 * e * y * math.sin(mr) * math.cos(2 * l0r) - 0.5 * y * y * math.sin(4 * l0r) - 1.25 * e * e * math.sin(2 * mr))
    utc_min = (ms / 60000.0) % 1440
    tst = (utc_min + eqt + 4 * lon) % 1440
    ha = tst / 4 - 180
    la = lat * D2R
    el = math.asin(math.sin(la) * math.sin(dec) + math.cos(la) * math.cos(dec) * math.cos(ha * D2R)) * R2D
    return el
sun = []
for (lat, lon, y, mo, d, h, mi) in [(48.4, -4.5, 2026, 6, 21, 12, 0), (48.4, -4.5, 2026, 12, 21, 12, 0), (-34.0, 18.4, 2026, 3, 20, 6, 0),
                                    (0.0, 0.0, 2026, 9, 23, 12, 0), (70.0, 25.0, 2026, 12, 21, 11, 0), (51.2, 2.9, 2026, 7, 1, 20, 30), (-33.9, 151.2, 2026, 1, 15, 2, 0), (10.0, 179.9, 2026, 5, 5, 0, 0)]:
    ms = int(datetime.datetime(y, mo, d, h, mi, tzinfo=datetime.timezone.utc).timestamp() * 1000)
    sun.append({'lat': lat, 'lon': lon, 'ms': ms, 'el': sun_noaa(lat, lon, ms)})
OUT['sun'] = sun
json.dump(OUT, open(os.path.join(HERE, 'expected.json'), 'w'), indent=1)

# ---------------------------------------------------------------- lots Cap / Heure d'arrivée / VMG / Trajet (fichiers séparés)
for _f in ('oracle_cap.py', 'oracle_eta.py', 'oracle_vmg.py', 'oracle_dist.py'):
    if os.path.exists(os.path.join(HERE, _f)): exec(open(os.path.join(HERE, _f)).read())
