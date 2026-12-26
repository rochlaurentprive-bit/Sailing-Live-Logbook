"""python fis.py <zones.mbtiles> <o> <s> <e> <n>
Ajoute aux fiches d'une carte le tirant d'eau autorisé des voies navigables néerlandaises et, quand
elle est publiée, la profondeur minimale (Fairway Information Services, Rijkswaterstaat, CC0)."""
import json, re, sqlite3, sys, time
import requests

API = "https://www.vaarweginformatie.nl/wfswms/dataservice/1.4"
UA = {"User-Agent": "NOROHE-cartes/1.0 (github.com/rochlaurentprive-bit/Sailing-Live-Logbook)"}
CREDIT = "Rijkswaterstaat FIS (CC0)"
REF = {"NAP": "NAP", "KP": "niveau du canal", "MP": "niveau du lac", "SP": "niveau de retenue"}

def get(url, **p):
    for essai in range(4):
        try:
            r = requests.get(url, params=p or None, headers=UA, timeout=300)
            r.raise_for_status()
            return r.json()
        except (requests.RequestException, ValueError) as e:
            if essai == 3:
                raise
            print("FIS", e, file=sys.stderr)
            time.sleep(15 * (essai + 1))

def tout(gen, genre):
    l = []
    while True:
        j = get(f"{API}/{gen}/{genre}", offset=len(l), count=500)
        l += j["Result"]
        if not j["Result"] or len(l) >= j["TotalCount"]:
            return l

def points(wkt):
    return [(float(a), float(b)) for a, b in re.findall(r"(-?[0-9.]+) (-?[0-9.]+)", wkt or "")]

def nb(v):
    return ("%.1f" % v).replace(".", ",")

def fiche(tirant, fonds):
    """Étiquette et texte (160 caractères au plus) d'un tronçon."""
    txt = []
    if tirant:
        txt.append(f"Tirant d'eau autorisé : {nb(tirant)} m.")
    valeurs = [(-v, f.get("ReferenceLevel")) for f in fonds
               for v in (f.get("MinimalDepthLowerLimit"), f.get("MinimalDepthUpperLimit")) if v is not None and v < 0]
    refs = {r for _, r in valeurs}
    if valeurs and len(refs) == 1 and next(iter(refs)) in REF:
        a, b = min(v for v, _ in valeurs), max(v for v, _ in valeurs)
        txt.append(f"Fond annoncé à {nb(a)}{'' if a == b else '–' + nb(b)} m sous le {REF[next(iter(refs))]}.")
    if not txt:
        return None
    txt.append("Vérifiez les avis en cours.")
    nom = f"TE max {nb(tirant)} m" if tirant else txt[0].rstrip(".").replace("Fond annoncé à", "Fond")
    return nom, " ".join(txt)[:160]

def recouvre(a, b):
    return (a.get("RouteId") == b.get("RouteId")
            and min(a["RouteKmEnd"], b["RouteKmEnd"]) - max(a["RouteKmBegin"], b["RouteKmBegin"]) > 0.05)

def main(chemin, bbox):
    o, s, e, n = bbox
    gen = get(API + "/geogeneration")["GeoGeneration"]
    dims = [d for d in tout(gen, "maximumdimensions") if d.get("GeneralDepth")]
    fonds = tout(gen, "fairwaydepth")
    db = sqlite3.connect(chemin)
    db.execute("DELETE FROM objets WHERE id LIKE 'fis/%'")
    ajoutes = 0
    for d in dims:
        p = [q for q in points(d.get("Geometry")) if o <= q[0] <= e and s <= q[1] <= n]
        if not p:
            continue
        f = fiche(d["GeneralDepth"], [x for x in fonds if recouvre(x, d)])
        milieu = p[len(p) // 2]
        tags = {"seamark:type": "voie_navigable", "seamark:name": f[0], "seamark:information": f[1]}
        db.execute("INSERT OR REPLACE INTO objets VALUES(?,?,?,?,?,?,?)",
                   (f"fis/{d['Id']}", milieu[1], milieu[0], "voie_navigable", f[0], json.dumps(tags, ensure_ascii=False),
                    json.dumps([[[round(x, 6), round(y, 6)] for x, y in points(d["Geometry"])]])))
        ajoutes += 1
        if 3.55 < milieu[0] < 3.72 and 51.44 < milieu[1] < 51.56:
            print("Walcheren :", f[1])
    a = db.execute("SELECT value FROM metadata WHERE name='attribution'").fetchone()
    if a and CREDIT not in a[0]:
        db.execute("UPDATE metadata SET value=? WHERE name='attribution'", (a[0] + " · " + CREDIT,))
    db.commit()
    db.close()
    print("voies navigables :", ajoutes, "tronçons avec fiche")

if __name__ == "__main__":
    main(sys.argv[1], [float(v) for v in sys.argv[2:6]])
