# Oracle du lot « heure d'arrivée » : près avec virements, VMC instantanée / lissée, SOG, éloignement, arrêt, d'après le routage.
# Géométrie : point visé à 10,0 NM plein nord du bateau (immobile pour le calcul : seule la vitesse change) ; échantillons toutes les 5 s.
import math, json, os
ETA = {}
DT = 5
def vmc(sog, cog, brg=0.0): return sog * math.cos((cog - brg) * D2R)
def tack_series(minutes, sog=6.0, tack_s=540, turn_s=60, turn_sog=2.5):
    s, t, side = [], 0, 45.0
    while t < minutes * 60:
        for _ in range(tack_s // DT): s.append({'t': t, 'cog': side, 'sog': sog}); t += DT
        for _ in range(turn_s // DT): s.append({'t': t, 'cog': 0.0, 'sog': turn_sog}); t += DT   # virement : vitesse perdue, route droit sur le point
        side = 360 - 45.0 if side == 45.0 else 45.0
    return [x for x in s if x['t'] < minutes * 60]
def expect(series, W_min, dist=10.0):
    last = series[-1]
    n = len(series) - 1                                   # le dernier échantillon n'a pas de durée
    k0 = max(0, n - int(W_min * 60 / DT))                 # échantillons dont la date ≥ maintenant − fenêtre
    win = series[k0:n]
    mean = sum(vmc(x['sog'], x['cog']) for x in win) / len(win)
    cover = len(win) * DT
    v = vmc(last['sog'], last['cog'])
    return {'vmc_inst': v, 'vmc_mean': mean, 'cover_s': cover, 'sog': last['sog'],
            'ttg_vmc': dist / v * 60 if v > 0.3 else None, 'ttg_sog': dist / last['sog'] * 60 if last['sog'] > 0.4 else None,
            'ttg_avg': dist / mean * 60 if mean > 0.3 else None}
cases = []
for name, minutes, W in [('près, 2 bords et virements, fenêtre 10 min', 22.5, 10), ('près, fenêtre 5 min', 22.5, 5), ('près, fenêtre 30 min (trop peu de données : 22,5 min)', 22.5, 30)]:
    ser = tack_series(minutes)
    cases.append({'name': name, 'W': W, 'series': ser, 'exp': expect(ser, W)})
# route directe à 6 nd plein nord : VMC = SOG
ser = [{'t': i * DT, 'cog': 0.0, 'sog': 6.0} for i in range(0, 200)]
cases.append({'name': 'route directe 6 nd', 'W': 10, 'series': ser, 'exp': expect(ser, 10)})
# on s'éloigne : cap sud à 5 nd
ser = [{'t': i * DT, 'cog': 180.0, 'sog': 5.0} for i in range(0, 200)]
cases.append({'name': 'on s\'éloigne (cap sud)', 'W': 10, 'series': ser, 'exp': expect(ser, 10)})
# travers du point : VMC nulle
ser = [{'t': i * DT, 'cog': 90.0, 'sog': 5.0} for i in range(0, 200)]
cases.append({'name': 'route perpendiculaire (VMC ≈ 0)', 'W': 10, 'series': ser, 'exp': expect(ser, 10)})
# à l'arrêt
ser = [{'t': i * DT, 'cog': 20.0, 'sog': 0.2} for i in range(0, 200)]
cases.append({'name': 'à l\'arrêt (0,2 nd)', 'W': 10, 'series': ser, 'exp': expect(ser, 10)})
ETA['cases'] = cases
# d'après le routage : route le long du méridien −4,5°, 3 nœuds horodatés ; bateau au quart du 1er tronçon, au milieu du 2e
nodes = [(48.0, 0.0), (48.1, 3600.0), (48.25, 3600.0 * 2.5)]
def remaining(lat):
    for (la0, t0), (la1, t1) in zip(nodes, nodes[1:]):
        if la0 <= lat <= la1: return nodes[-1][1] - (t0 + (t1 - t0) * (lat - la0) / (la1 - la0))
    return None
ETA['route'] = {'nodes': nodes, 'cases': [{'lat': la, 'rem_s': remaining(la)} for la in (48.025, 48.0, 48.175, 48.25)]}
OUT['eta'] = ETA
json.dump(OUT, open(os.path.join(HERE, 'expected.json'), 'w'), indent=1)
