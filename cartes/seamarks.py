"""Bouées, balises, feux, épaves, dangers, zones : OpenStreetMap / OpenSeaMap via Overpass."""
import json, math, sys, time
from collections import defaultdict
import requests
from PIL import Image, ImageDraw, ImageFont
from commun import MBTiles, lon2x, lat2y
from bathy import UA
import moderne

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

COUL = {"red": (214, 40, 57), "green": (0, 150, 70), "yellow": (250, 200, 0), "black": (20, 20, 20),
        "white": (250, 250, 250), "orange": (240, 130, 20), "blue": (30, 90, 200)}
ENCRE, MAGENTA = (25, 30, 40, 255), (200, 20, 160, 255)
P9 = ImageFont.truetype("DejaVuSans.ttf", 9)
P10 = ImageFont.truetype("DejaVuSans-Bold.ttf", 10)

def texte(d, xy, s, police=P9, fill=ENCRE, anchor="mm"):
    d.text(xy, s, font=police, fill=fill, anchor=anchor, stroke_width=2, stroke_fill=(255, 255, 255, 220))

def couleurs(tags, t):
    brut = tags.get(f"seamark:{t}:colour", "")
    return [COUL[c] for c in brut.split(";") if c in COUL]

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

def symbole(d, x, y, tags, z, r):
    """r = demi-taille du symbole."""
    t = tags.get("seamark:type", "")
    cols = couleurs(tags, t) or [(120, 120, 120)]
    c = cols[0] + (255,)
    forme = tags.get(f"seamark:{t}:shape", "")
    cat = tags.get(f"seamark:{t}:category", "")
    if t in DANGERS:
        if t == "wreck":
            d.line([(x - r, y), (x + r, y)], fill=ENCRE, width=2)
            for dx in (-r * .5, 0, r * .5):
                d.line([(x + dx, y - r * .6), (x + dx, y + r * .6)], fill=ENCRE, width=1)
        elif t == "rock":
            d.line([(x - r, y), (x + r, y)], fill=ENCRE, width=2)
            d.line([(x, y - r), (x, y + r)], fill=ENCRE, width=2)
        else:
            d.ellipse([x - r, y - r, x + r, y + r], outline=ENCRE, width=2)
        if z >= 13:
            prof = tags.get(f"seamark:{t}:depth") or tags.get("depth")
            nom = {"wreck": "Ép", "rock": "R", "obstruction": "Obs"}[t]
            texte(d, (x, y + r + 6), f"{nom} {prof or ''}".strip())
        return
    if "cardinal" in t:
        haut, bas = {"north": ("black", "yellow"), "south": ("yellow", "black")}.get(cat, (None, None))
        boite = [x - r * .6, y - r, x + r * .6, y + r]
        if haut:
            d.rectangle([boite[0], boite[1], boite[2], y], fill=COUL[haut])
            d.rectangle([boite[0], y, boite[2], boite[3]], fill=COUL[bas])
        else:
            ext, mil = ("black", "yellow") if cat == "east" else ("yellow", "black")
            d.rectangle(boite, fill=COUL[ext])
            d.rectangle([boite[0], y - r / 3, boite[2], y + r / 3], fill=COUL[mil])
        d.rectangle(boite, outline=ENCRE)
        sens = {"north": (1, 1), "south": (-1, -1), "east": (1, -1), "west": (-1, 1)}.get(cat)
        if sens:  # voyants : deux cônes (1 = pointe en haut)
            for k, s in enumerate(sens):
                by = y - r - 3 - (1 - k) * (r * .9)
                d.polygon([(x - r * .55, by + s * r * .35), (x + r * .55, by + s * r * .35),
                           (x, by - s * r * .35)], fill=ENCRE)
    elif t.startswith("beacon_"):
        d.line([(x, y + r), (x, y - r * .2)], fill=ENCRE, width=3)
        d.rectangle([x - r * .55, y - r, x + r * .55, y - r * .2], fill=c, outline=ENCRE)
    elif t.startswith("buoy_"):
        if forme == "conical":
            d.polygon([(x - r, y + r * .7), (x, y - r), (x + r, y + r * .7)], fill=c, outline=ENCRE)
        elif forme == "can":
            d.polygon([(x - r, y + r * .7), (x - r * .5, y - r * .8), (x + r * .8, y - r * .8),
                       (x + r, y + r * .7)], fill=c, outline=ENCRE)
        elif forme in ("spar", "pillar"):
            d.polygon([(x - r * .35, y + r), (x - r * .25, y - r), (x + r * .25, y - r),
                       (x + r * .35, y + r)], fill=c, outline=ENCRE)
        else:
            d.ellipse([x - r * .8, y - r * .8, x + r * .8, y + r * .8], fill=c, outline=ENCRE)
        if len(cols) > 1:
            d.line([(x, y - r * .6), (x, y + r * .6)], fill=cols[1] + (255,), width=3)
    elif t.startswith("light"):
        d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=ENCRE)
        d.polygon([(x, y), (x + r * 1.8, y + r * .5), (x + r * .5, y + r * 1.8)], fill=MAGENTA)
    else:
        lettre = {"harbour": "P", "mooring": "M", "anchorage": "⚓", "bridge": "Π", "gate": "E",
                  "lock_basin": "E", "small_craft_facility": "S", "landmark": "▲"}.get(t)
        if tags.get("leisure") == "marina":
            lettre = "P"
        if tags.get("waterway") == "lock_gate" or tags.get("lock") == "yes":
            lettre = "E"  # écluse
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, 230), outline=MAGENTA, width=2)
        texte(d, (x, y), lettre or "•", P10, MAGENTA)

def dessine_point(d, x, y, tags, z):
    r = {9: 3, 10: 3, 11: 4, 12: 5, 13: 6}.get(z, 7)
    symbole(d, x, y, tags, z, r)
    if calque(tags) != "balises":
        return
    feu = car_feu(tags)
    if feu and z >= 11 and not tags.get("seamark:type", "").startswith("light"):
        d.polygon([(x + 2, y), (x + r * 2, y + r), (x + r, y + r * 2)], fill=MAGENTA)
    if z >= 13:
        nom = tags.get("seamark:name") or tags.get("name") or ""
        if nom:
            texte(d, (x + r + 3, y - 2), nom, P10, anchor="lm")
        if feu:
            texte(d, (x + r + 3, y + 10), feu, P9, MAGENTA, anchor="lm")
        if tags.get("seamark:type") == "bridge":
            tirant = tags.get("seamark:bridge:clearance_height") or tags.get("maxheight")
            if tirant:
                texte(d, (x, y + r + 8), f"TA {tirant} m")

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
    db.execute("CREATE TABLE objets(id TEXT PRIMARY KEY, lat REAL, lon REAL, type TEXT, nom TEXT, tags TEXT)")
    for el in objets:
        p, t = position(el), el["tags"]
        if p:
            db.execute("INSERT OR REPLACE INTO objets VALUES(?,?,?,?,?,?)",
                       (f"{el['type']}/{el['id']}", p[1], p[0],
                        t.get("seamark:type") or ("lock_gate" if t.get("waterway") == "lock_gate" else t.get("leisure", "")),
                        t.get("seamark:name") or t.get("name", ""), json.dumps(t, ensure_ascii=False)))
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
            if style == "moderne":
                mb.ajoute(z, tx, ty, moderne.tuile(tx, ty, z, traits.get((tx, ty), []), points.get((tx, ty), [])), reduire=False)
                continue
            image = Image.new("RGBA", (256, 256))
            d = ImageDraw.Draw(image)
            for px, c in traits.get((tx, ty), []):
                d.line([(a - tx * 256, b - ty * 256) for a, b in px], fill=c, width=2)
            for x, y, tags in points.get((tx, ty), []):
                dessine_point(d, x - tx * 256, y - ty * 256, tags, z)
            mb.ajoute(z, tx, ty, image)
        print("zoom", z, "tuiles", mb.n, flush=True)
    fiches(mb.db, objets)
    mb.ferme()
