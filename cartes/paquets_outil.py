"""Ouvrir et refaire un paquet NOROHEPK (voir .github/scripts/paquets.py)."""
import json, os, shutil, struct

def ouvre(paquet_):
    with open(paquet_, "rb") as f:
        assert f.read(8) == b"NOROHEPK"
        n = struct.unpack("<I", f.read(4))[0]
        noms = []
        for e in json.loads(f.read(n)):
            f.seek(12 + n + e["o"])
            nom = os.path.basename(e["n"])
            with open(nom, "wb") as w:
                reste = e["s"]
                while reste:
                    b = f.read(min(1 << 20, reste))
                    assert b, "paquet tronqué"
                    w.write(b)
                    reste -= len(b)
            noms.append(nom)
    return noms

def paquet(fichiers, sortie):
    index, o = [], 0
    for f in fichiers:
        s = os.path.getsize(f)
        index.append({"n": f, "o": o, "s": s})
        o += s
    tete = json.dumps(index).encode()
    with open(sortie, "wb") as w:
        w.write(b"NOROHEPK" + struct.pack("<I", len(tete)) + tete)
        for f in fichiers:
            with open(f, "rb") as r:
                shutil.copyfileobj(r, w, 1 << 20)
