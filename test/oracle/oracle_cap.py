# Oracle du lot « référence du cap » : modèle magnétique WMM2025 (algorithme indépendant), décodage des PGN 127250 / 127258,
# matrice type de cap reçu × source de déclinaison × affichage. Exécuté par oracle.py (exec) ; écrit dans OUT['cap'].
import math, json, os, struct
CAP = {}
HERE_ = os.path.dirname(os.path.abspath(__file__))

# ------------------------------------------------------------------ WMM2025 : potentiel scalaire, gradient par différences centrales
# Coefficients : test/fixtures/WMM2025.COF (fichier officiel WMM2025). Les polynômes de Legendre sont calculés par la formule de Rodrigues
# (sommes explicites), la normalisation de Schmidt par factorielles, le champ par différences finies du potentiel : rien de commun avec la récurrence de l'appli.
COF = []
for l in open(os.path.join(HERE_, '..', 'fixtures', 'WMM2025.COF')).read().splitlines()[1:]:
    p = l.split()
    if len(p) == 6: COF.append((int(p[0]), int(p[1]), *map(float, p[2:])))
A_, F_, RE_ = 6378.137, 1 / 298.257223563, 6371.2

def legendre_poly(n):  # coefficients de P_n(x) (liste indexée par la puissance)
    c = [0.0] * (n + 1)
    for k in range(n // 2 + 1):
        c[n - 2 * k] += (-1) ** k * math.comb(n, k) * math.comb(2 * n - 2 * k, n) / 2 ** n
    return c

def Pnm_schmidt(n, m, x):  # (1-x²)^(m/2) d^m P_n/dx^m, normalisation de Schmidt (m>0 : sqrt(2 (n-m)!/(n+m)!))
    c = legendre_poly(n)
    for _ in range(m):
        c = [i * c[i] for i in range(1, len(c))]
    v = sum(ci * x ** i for i, ci in enumerate(c))
    v *= (1 - x * x) ** (m / 2)
    if m > 0: v *= math.sqrt(2 * math.factorial(n - m) / math.factorial(n + m))
    return v

def potential(r, phi, lam, yr):
    x = math.sin(phi); dt = yr - 2025.0; V = 0.0
    for (n, m, g, h, gd, hd) in COF:
        gg, hh = g + dt * gd, h + dt * hd
        V += (RE_ / r) ** (n + 1) * (gg * math.cos(m * lam) + hh * math.sin(m * lam)) * Pnm_schmidt(n, m, x)
    return RE_ * V

def wmm(lat, lon, h_km, yr):
    phi = lat * D2R; e2 = F_ * (2 - F_); s, c = math.sin(phi), math.cos(phi)
    rc = A_ / math.sqrt(1 - e2 * s * s); p = (rc + h_km) * c; z = (rc * (1 - e2) + h_km) * s
    r = math.hypot(p, z); phg = math.asin(z / r); lam = lon * D2R
    e = 1e-4
    dV_dphi = (potential(r, phg + e, lam, yr) - potential(r, phg - e, lam, yr)) / (2 * e)
    dV_dlam = (potential(r, phg, lam + e, yr) - potential(r, phg, lam - e, yr)) / (2 * e)
    dr = 1e-3
    dV_dr = (potential(r + dr, phg, lam, yr) - potential(r - dr, phg, lam, yr)) / (2 * dr)
    Xp = -dV_dphi / r; Yp = -dV_dlam / (r * math.cos(phg)); Zp = dV_dr
    dd = phg - phi
    X = Xp * math.cos(dd) - Zp * math.sin(dd); Z = Xp * math.sin(dd) + Zp * math.cos(dd)
    H = math.hypot(X, Yp)
    return {'X': X, 'Y': Yp, 'Z': Z, 'H': H, 'F': math.hypot(H, Z), 'I': math.atan2(Z, H) * R2D, 'D': math.atan2(Yp, X) * R2D}

pts = [(48.4, -4.5), (48.4, -4.5), (60.0, 5.0), (-34.0, 151.0), (0.0, 0.0), (47.0, -2.7), (25.0, -80.0), (-45.0, -70.0), (70.0, -150.0), (10.0, 179.9), (36.0, -5.6)]
yrs = [2025.0, 2026.4534, 2027.5, 2029.9, 2026.9, 2025.5, 2028.2, 2026.0, 2027.0, 2025.2, 2029.0]
CAP['wmm'] = [{'lat': la, 'lon': lo, 'h': 0.0, 'yr': y, **wmm(la, lo, 0.0, y)} for (la, lo), y in zip(pts, yrs)]

# ------------------------------------------------------------------ décodage PGN 127250 / 127258 (octets construits ici, valeurs physiques attendues)
def q(rad): return int(round(rad / 1e-4))
def pack127250(sid, hd, dev, var, ref):
    u = lambda v: 0xFFFF if v is None else q(v) & 0xFFFF
    s = lambda v: 0x7FFF if v is None else q(v) & 0xFFFF
    return list(struct.pack('<BHHHB', sid, u(hd), s(dev), s(var), 0xFC | ref))
def exp127250(hd, dev, var, ref):
    f = lambda v, k=1: None if v is None else q(v) * 1e-4 * R2D
    return {'hd': f(hd), 'dev': f(dev), 'var': f(var), 'ref': ref}
C127250 = [
    ('cap 70,7° magnétique, déviation −0,7°, variation +1,8° E', 1.2345, -0.0123, 0.0314, 1),
    ('cap vrai 270° (4,7124 rad), variation −3,4° (W)', 4.7124, 0.0, -0.0593, 0),
    ('cap 359,99° juste sous 360°', 6.2831, None, 0.0, 1),
    ('cap non disponible (0xFFFF)', None, None, None, 1),
    ('référence « erreur » (2) : cap ignoré', 1.0, None, 0.01, 2),
    ('référence 3 (non disponible) : cap sans étiquette', 2.0, 0.0, 0.0, 3),
    ('variation −0,5° (W) seule, cap magnétique 0,0001 rad', 0.0001, 0.0, -0.0087, 1),
]
CAP['p127250'] = [{'name': n, 'bytes': pack127250(0xAA, hd, dv, va, rf), **exp127250(hd, dv, va, rf)} for n, hd, dv, va, rf in C127250]
SRC_NAMES = ['Manual', 'Automatic Chart', 'Automatic Table', 'Automatic Calculation', 'WMM 2000', 'WMM 2005', 'WMM 2010', 'WMM 2015', 'WMM 2020', 'WMM 2025']
def pack127258(sid, src, age, var):
    return list(struct.pack('<BBHhH', sid, 0xF0 | src, age, 0x7FFF if var is None else q(var), 0xFFFF))
C127258 = [('WMM 2025, âge 20 000 jours, variation +2,1° E', 9, 20000, 0.0367), ('manuelle, variation −4,0° (W)', 0, 0, -0.0698), ('WMM 2020, variation non disponible', 8, 20500, None), ('calcul automatique, +0,0°', 3, 19000, 0.0)]
CAP['p127258'] = [{'name': n, 'bytes': pack127258(0x55, s, a, v), 'src': SRC_NAMES[s], 'age_days': a, 'var': None if v is None else q(v) * 1e-4 * R2D} for n, s, a, v in C127258]

# ------------------------------------------------------------------ matrice : type de cap reçu × source de déclinaison × affichage
# Date figée (2026-06-15 12:00 UTC), position 48,4 N 4,5 O ; déclinaison réseau +2,3° (E), saisie −3,4° (W), modèle = WMM de l'oracle.
import datetime
T0 = datetime.datetime(2026, 6, 15, 12, 0, 0, tzinfo=datetime.timezone.utc)
yr0 = 2026 + (T0 - datetime.datetime(2026, 1, 1, tzinfo=datetime.timezone.utc)).total_seconds() / (365 * 86400)
DEC_MODEL = wmm(48.4, -4.5, 0.0, yr0)['D']
DEC = {'net': 2.3, 'model': DEC_MODEL, 'man': -3.4}
def norm(a): return a % 360.0
mat = []
for raw in [10.0, 359.0, 1.0, 180.5]:
    for msg in ['T', 'M']:                       # étiquette du message reçu
        for opt in ['auto', 'M', 'T']:           # réglage « type de cap reçu »
            for ds in ['net', 'model', 'man', 'none']:   # source de déclinaison imposée ('none' = manuelle non saisie)
                for disp in ['V', 'M']:
                    typ = msg if opt == 'auto' else opt
                    dec = None if ds == 'none' else DEC[ds]
                    twa, tws = 40.0, 12.0
                    if typ == 'T': tru, unc = raw, False
                    elif dec is not None: tru, unc = norm(raw + dec), False
                    else: tru, unc = raw, True
                    if unc: shown, sfx = tru, 'M*'
                    elif disp == 'M' and dec is not None: shown, sfx = norm(tru - dec), 'M'
                    elif disp == 'M': shown, sfx = tru, 'V'
                    else: shown, sfx = tru, 'V'
                    twd = norm(tru + twa)
                    if unc: twd_shown, twd_sfx = twd, 'M*'
                    elif disp == 'M' and dec is not None: twd_shown, twd_sfx = norm(twd - dec), 'M'
                    else: twd_shown, twd_sfx = twd, 'V'
                    mat.append({'raw': raw, 'msg': msg, 'opt': opt, 'ds': ds, 'disp': disp, 'dec': dec, 'tru': tru, 'unc': unc,
                                'txt': '%03d' % (math.floor(shown + 0.5) % 360) + '°' + sfx, 'twd': twd, 'twdTxt': '%03d' % (math.floor(twd_shown + 0.5) % 360) + '°' + twd_sfx})
CAP['matrix'] = {'yr': yr0, 't0': int(T0.timestamp() * 1000), 'dec': DEC, 'cases': mat}
# bords : relèvement vers un point (MOB / ancre) affiché dans les deux références, déclinaison est et ouest
def brg(a, b):
    la1, la2, dl = a[0] * D2R, b[0] * D2R, (b[1] - a[1]) * D2R
    return (math.atan2(math.sin(dl) * math.cos(la2), math.cos(la1) * math.sin(la2) - math.sin(la1) * math.cos(la2) * math.cos(dl)) * R2D) % 360
CAP['bearing'] = {'from': [48.4, -4.5], 'to': [48.5, -4.3], 'brg': brg((48.4, -4.5), (48.5, -4.3))}
OUT['cap'] = CAP
json.dump(OUT, open(os.path.join(HERE, 'expected.json'), 'w'), indent=1)
