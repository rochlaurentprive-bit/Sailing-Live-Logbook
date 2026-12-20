# Oracle du lot « VMG » : VMG au vent = vitesse SURFACE × cos(TWA) ; repli sur la vitesse fond étiqueté ; rendement polaire = STW / cible.
import math, json, os
VM = {}
cases = []
for twa in (0, 30, 45, 52, 60, 90, 110, 135, 150, 180, -30, -52, -90, -135, -170):
    for stw, sog in ((6.0, 6.0), (6.0, 7.5), (6.0, 4.4), (4.8, 6.4), (7.3, 5.9)):
        c = math.cos(twa * D2R)
        cases.append({'twa': twa, 'stw': stw, 'sog': sog, 'vmg_stw': stw * c, 'vmg_sog': sog * c, 'up': c >= 0})
VM['grid'] = cases
# polaire exacte aux nœuds : TWS 10 nd / TWA 90° = 7,5 nd (valeur lue sans interpolation)
VM['polar'] = {'tws': [6, 10, 14], 'twa': [0, 52, 90, 150], 'bs': [[0, 0, 0], [3.9, 5.6, 6.8], [5.2, 7.5, 8.9], [4.6, 6.9, 8.4]], 'target': 7.5}
VM['pct'] = [{'stw': 6.0, 'sog': 7.0, 'exp_stw': round(100 * 6.0 / 7.5 + 1e-9), 'exp_sog': round(100 * 7.0 / 7.5 + 1e-9)},
             {'stw': 7.5, 'sog': 6.0, 'exp_stw': 100, 'exp_sog': 80}]
OUT['vmg'] = VM
json.dump(OUT, open(os.path.join(HERE, 'expected.json'), 'w'), indent=1)
