"""Essai du rendu avec des données fictives (sans réseau)."""
import sqlite3, tempfile, os
import numpy as np
import bathy, seamarks

bbox = [3.9, 51.65, 4.15, 51.75]
h, w = round(0.1 / bathy.PAS), round(0.25 / bathy.PAS)
yy, xx = np.mgrid[0:h, 0:w]
prof = (12 * np.sin(xx / 30) * np.cos(yy / 25) + 8).astype("float32")
prof[:10] = np.nan

def n(i, lon, lat, **t):
    return {"type": "node", "id": i, "lon": lon, "lat": lat,
            "tags": {k.replace("__", ":"): v for k, v in t.items()}}

def bouee(i, lon, lat, t, nom="", **t2):
    return n(i, lon, lat, seamark__type=t, seamark__name=nom, **{f"seamark__{t}__{k}": v for k, v in t2.items()})

objets = [
    bouee(1, 3.996, 51.701, "buoy_lateral", "GH 2", colour="red", shape="can", category="port"),
    bouee(2, 4.003, 51.701, "buoy_lateral", "GH 1", colour="green", shape="conical", category="starboard"),
    bouee(3, 4.010, 51.701, "buoy_cardinal", "N", category="north"),
    bouee(4, 4.015, 51.701, "buoy_cardinal", "E", category="east"),
    bouee(5, 4.020, 51.701, "buoy_cardinal", "W", category="west"),
    bouee(6, 4.025, 51.701, "buoy_cardinal", "S", category="south"),
    bouee(7, 4.030, 51.701, "buoy_isolated_danger", "Isol."),
    bouee(8, 4.035, 51.701, "buoy_safe_water", "SW"),
    bouee(9, 3.996, 51.697, "buoy_special_purpose", "Y", colour="yellow", shape="pillar"),
    bouee(10, 4.003, 51.697, "beacon_lateral", "B", colour="red", category="port"),
    n(11, 4.010, 51.697, seamark__type="wreck", depth="4.2"),
    n(12, 4.015, 51.697, seamark__type="rock", seamark__rock__water_level="covers"),
    n(13, 4.020, 51.697, seamark__type="rock"),
    n(14, 4.025, 51.697, seamark__type="obstruction"),
    n(15, 4.030, 51.697, leisure="marina", name="Jachthaven"),
    n(16, 4.035, 51.697, seamark__type="anchorage"),
    n(17, 3.996, 51.694, seamark__type="light_minor", seamark__light__character="Fl",
      seamark__light__colour="green", seamark__light__period="4"),
    n(18, 4.010, 51.694, waterway="lock_gate"),
    {"type": "way", "id": 19, "tags": {"seamark:type": "cable_submarine"},
     "geometry": [{"lon": 3.95, "lat": 51.69}, {"lon": 4.05, "lat": 51.71}]},
]
for o_ in objets[:2]:
    o_["tags"].update({"seamark:light:character": "Fl", "seamark:light:period": "5",
                       "seamark:light:colour": "red" if o_["id"] == 1 else "green"})

import io
from PIL import Image
from commun import lon2x, lat2y

h4, w4 = prof.shape[0] * 4, prof.shape[1] * 4
terre = np.zeros((h4, w4), "uint8")
terre[int(h4 * .5):] = 255

def tuile(f, z, x, y):
    r = sqlite3.connect(f).execute("select tile_data from tiles where zoom_level=? and tile_column=? and tile_row=?",
                                   (z, x, (1 << z) - 1 - y)).fetchone()
    return Image.open(io.BytesIO(r[0])).convert("RGBA") if r else None

with tempfile.TemporaryDirectory() as d:
    vues = []
    for style in ("standard", "moderne"):
        bathy.rendu(prof, bbox, f"{d}/b{style}", "essai", "essai", 12, 13, style=style, terre=terre)
        for c in ("balises", "dangers", "zones"):
            seamarks.rendu(objets, c, bbox, f"{d}/{c}{style}", c, 14, 14, style=style)
        x0, y0 = int(lon2x(3.992, 14) // 256), int(lat2y(51.704, 14) // 256)
        vue = Image.new("RGBA", (1024, 768), (240, 236, 220, 255))
        for i in range(4):
            for j in range(3):
                x, y = x0 + i, y0 + j
                b = tuile(f"{d}/b{style}", 13, x // 2, y // 2)
                if b:
                    q = b.crop(((x % 2) * 128, (y % 2) * 128, (x % 2) * 128 + 128, (y % 2) * 128 + 128))
                    vue.alpha_composite(q.resize((256, 256)), (i * 256, j * 256))
                for c in ("zones", "dangers", "balises"):
                    t = tuile(f"{d}/{c}{style}", 14, x, y)
                    if t:
                        vue.alpha_composite(t, (i * 256, j * 256))
        vues.append(vue)
    n_obj = sqlite3.connect(f"{d}/balisesmoderne").execute("select count(*) from objets").fetchone()[0]
    assert n_obj > 0 and sqlite3.connect(f"{d}/zonesmoderne").execute("select count(geometrie) from objets").fetchone()[0] == 1
    double = Image.new("RGBA", (1024, 1552), "white")
    for k, v in enumerate(vues):
        double.paste(v.crop((0, 0, 1024, 768)), (0, k * 784))
    double.save(os.environ.get("APERCU", "apercu.png"))
