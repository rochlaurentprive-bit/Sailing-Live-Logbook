"""Bouées, balises, feux, épaves, dangers, zones : OpenStreetMap / OpenSeaMap via Overpass."""
import json, math, sys, time
from collections import defaultdict
import requests
from commun import MBTiles, lon2x, lat2y
from bathy import UA
import symboles

SERVEURS = ["https://overpass-api.de/api/interpreter",
            "https://overpass.private.coffee/api/interpreter",
            "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]

def overpass_q(q):
    """Exécute une requête Overpass ; None si elle échoue partout."""
    q = "[out:json][timeout:600][maxsize:536870912];" + q
    for essai in range(6):
        url = SERVEURS[essai % len(SERVEURS)]
        try:
            r = requests.post(url, data={"data": q}, headers=UA, timeout=900)
            if r.ok:
                j = r.json()
                if "remark" not in j:
                    return j["elements"]
                print("Overpass :", j["remark"][:200], file=sys.stderr)
            else:
                print("Overpass", url, r.status_code, file=sys.stderr)
        except (requests.RequestException, ValueError) as ex:
            print("Overpass", url, ex, file=sys.stderr)
        time.sleep(30 * (essai + 1))
    raise SystemExit("Overpass injoignable : " + q[:200])

def overpass(bbox, niveau=0):
    o, s, e, n = bbox
    b = f"({s},{o},{n},{e})"
    q = (f'(nwr["seamark:type"]{b};nwr["waterway"="lock_gate"]{b};'
         f'nwr["lock"="yes"]{b};nwr["leisure"="marina"]{b};);out tags geom qt;')
    try:
        return overpass_q(q)
    except SystemExit:
        if niveau >= 2:
            raise
    mx, my = (o + e) / 2, (s + n) / 2  # zone trop lourde : on la coupe en quatre
    res = []
    for c in ([o, s, mx, my], [mx, s, e, my], [o, my, mx, n], [mx, my, e, n]):
        res += overpass(c, niveau + 1)
    return res

def charge(bbox):
    uniques = {(el["type"], el["id"]): el for el in overpass(bbox)}
    print(len(uniques), "objets OSM")
    return list(uniques.values())

DANGERS = {"wreck", "rock", "obstruction"}
BALISAGE_PREF = ("buoy_", "beacon_", "light")
PORTS = {"harbour", "mooring", "anchorage", "small_craft_facility", "bridge", "gate", "lock_basin"}

def calque(tags):
    t = tags.get("seamark:type", "")
    if t in DANGERS:
        return "dangers"
    if t.startswith(BALISAGE_PREF) or t in PORTS or tags.get("leisure") == "marina" \
            or tags.get("waterway") == "lock_gate" or tags.get("lock") == "yes" or t == "landmark":
        return "balises"
    return "zones" if t else None

def car_feu(tags):
    """Caractère d'un feu, ex. Fl(2)R.6s."""
    pre = "seamark:light:"
    if pre + "character" not in tags:
        pre = "seamark:light:1:"
    c = tags.get(pre + "character")
    if not c:
        return ""
    g, col, per = tags.get(pre + "group"), tags.get(pre + "colour", ""), tags.get(pre + "period")
    s = c + (f"({g})" if g else "")
    s += {"red": "R", "green": "G", "white": "W", "yellow": "Y"}.get(col, "")
    return s + (f".{per}s" if per else "")

def important(tags, z):
    t = tags.get("seamark:type", "")
    if z >= 12:
        return True
    if z >= 11:
        return not t.startswith("buoy_special") and t != "mooring"
    return t.startswith("light") or "cardinal" in t or "safe_water" in t or t in ("harbour", "wreck")

STYLE_ZONE = {"cable": (150, 60, 170), "pipeline": (90, 60, 170), "restricted": (210, 30, 90),
              "separation": (200, 20, 160), "fairway": (80, 90, 100), "recommended": (60, 60, 60),
              "navigation": (60, 60, 60), "production": (120, 120, 0), "anchorage": (200, 20, 160)}

def style_zone(t):
    return next((c for k, c in STYLE_ZONE.items() if k in t), (110, 120, 110)) + (210,)

def lignes(el):
    if "geometry" in el:
        yield [(p["lon"], p["lat"]) for p in el["geometry"] if p]
    for m in el.get("members", []):
        if m.get("geometry"):
            yield [(p["lon"], p["lat"]) for p in m["geometry"] if p]

def position(el):
    if el["type"] == "node":
        return el["lon"], el["lat"]
    pts = [p for l in lignes(el) for p in l]
    if not pts:
        return None
    return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))

def fiches(db, objets):
    """Table des objets, pour afficher leur fiche au toucher dans l'application (licence ODbL)."""
    db.execute("CREATE TABLE objets(id TEXT PRIMARY KEY, lat REAL, lon REAL, type TEXT, nom TEXT, tags TEXT, geometrie TEXT)")
    for el in objets:
        p, t = position(el), el["tags"]
        if p:
            db.execute("INSERT OR REPLACE INTO objets VALUES(?,?,?,?,?,?,?)",
                       (f"{el['type']}/{el['id']}", p[1], p[0],
                        t.get("seamark:type") or ("lock_gate" if t.get("waterway") == "lock_gate" else t.get("leisure", "")),
                        t.get("seamark:name") or t.get("name", ""), json.dumps(t, ensure_ascii=False),
                        None if el["type"] == "node" else
                        json.dumps([[[round(a, 6), round(b, 6)] for a, b in l] for l in lignes(el)])))
    db.execute("CREATE INDEX objets_pos ON objets(lat, lon)")

ATTR = "© OpenStreetMap contributors (ODbL) / OpenSeaMap"

def rendu(elements, nom_calque, bbox, chemin, nom, zmin=9, zmax=15, style="standard"):
    mb = MBTiles(chemin, nom, bbox, zmin, zmax, ATTR)
    objets = [e for e in elements if calque(e.get("tags", {})) == nom_calque]
    print(nom_calque, ":", len(objets), "objets")
    for z in range(zmin, zmax + 1):
        points, traits = defaultdict(list), defaultdict(list)
        for el in objets:
            tags = el["tags"]
            if nom_calque == "zones" and el["type"] != "node":
                for l in lignes(el):
                    px = [(lon2x(a, z), lat2y(b, z)) for a, b in l]
                    cles = set()
                    for (ax, ay), (bx, by) in zip(px, px[1:]):
                        k = int(max(abs(bx - ax), abs(by - ay)) // 128) + 1
                        for i in range(k + 1):
                            qx, qy = ax + (bx - ax) * i / k, ay + (by - ay) * i / k
                            cles.add((int(qx // 256), int(qy // 256)))
                    for cle in cles:
                        traits[cle].append((px, style_zone(tags.get("seamark:type", ""))))
                continue
            p = position(el)
            if not p or not important(tags, z):
                continue
            x, y = lon2x(p[0], z), lat2y(p[1], z)
            m = 90 if z >= 13 else 20  # marge pour les étiquettes à cheval
            for tx in range(int((x - m) // 256), int((x + m) // 256) + 1):
                for ty in range(int((y - 30) // 256), int((y + 30) // 256) + 1):
                    points[tx, ty].append((x, y, tags))
        for tx, ty in sorted(set(points) | set(traits)):
            mb.ajoute(z, tx, ty, symboles.tuile(tx, ty, z, traits.get((tx, ty), []), points.get((tx, ty), []), style),
                      reduire=False)
        print("zoom", z, "tuiles", mb.n, flush=True)
    fiches(mb.db, objets)
    mb.db.execute("INSERT INTO metadata VALUES('norohe_vecteur', '1')")  # NOROHE dessine les objets lui-même
    mb.ferme()
