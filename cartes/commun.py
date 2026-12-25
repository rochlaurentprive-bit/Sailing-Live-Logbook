"""Fonctions partagées : tuiles Web Mercator et écriture MBTiles."""
import io, math, sqlite3
from PIL import Image

def lon2x(lon, z):
    return (lon + 180.0) / 360.0 * (256 << z)

def lat2y(lat, z):
    s = math.sin(math.radians(max(-85.0, min(85.0, lat))))
    return (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * (256 << z)

class MBTiles:
    def __init__(self, chemin, nom, bbox, zmin, zmax, attribution, overlay=True):
        self.db = sqlite3.connect(chemin)
        self.db.executescript(
            "CREATE TABLE metadata(name TEXT PRIMARY KEY, value TEXT);"
            "CREATE TABLE tiles(zoom_level INTEGER, tile_column INTEGER, tile_row INTEGER, tile_data BLOB);"
            "CREATE UNIQUE INDEX tile_index ON tiles(zoom_level, tile_column, tile_row);")
        meta = dict(name=nom, format="png", type="overlay" if overlay else "baselayer", version="1.0",
                    description=nom + " - indicatif, ne remplace pas les cartes officielles",
                    attribution=attribution, bounds=",".join(str(v) for v in bbox),
                    minzoom=str(zmin), maxzoom=str(zmax))
        self.db.executemany("INSERT INTO metadata VALUES(?,?)", meta.items())
        self.n = 0

    def ajoute(self, z, x, y, image, reduire=True):
        if not image.getbbox():
            return
        tampon = io.BytesIO()
        (image.quantize(128, method=Image.Quantize.FASTOCTREE) if reduire else image).save(tampon, "PNG")
        self.db.execute("INSERT OR REPLACE INTO tiles VALUES(?,?,?,?)",
                        (z, x, (1 << z) - 1 - y, tampon.getvalue()))  # MBTiles = TMS
        self.n += 1
        if self.n % 2000 == 0:
            self.db.commit()

    def ferme(self):
        self.db.commit()
        self.db.close()
