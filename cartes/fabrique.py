"""python fabrique.py <region> <dossier> [land_polygons.shp] : crée les MBTiles d'une région."""
import json, os, sys
import bathy, seamarks, terre

ici = os.path.dirname(os.path.abspath(__file__))
region, sortie = sys.argv[1], sys.argv[2]
cfg = json.load(open(os.path.join(ici, "regions.json")))[region]
bbox = cfg["bbox"]
os.makedirs(sortie, exist_ok=True)
STYLES = ("standard", "moderne")

def chemin(calque, style):
    return os.path.join(sortie, f"{region}_{calque}_{style}.mbtiles")

if cfg.get("bathy", True):
    prof = bathy.grille(bbox)
    masque = terre.masque(bbox, prof.shape, sys.argv[3])
    for style in STYLES:
        bathy.rendu(prof, bbox, chemin("profondeurs", style), f"Profondeurs {region} (LAT, {style})",
                    "EMODnet Bathymetry Consortium (CC BY 4.0) · © OpenStreetMap contributors",
                    style=style, terre=masque)
    del prof, masque
elements = seamarks.charge(bbox)
for calque in ("balises", "dangers", "zones"):
    for style in STYLES:
        seamarks.rendu(elements, calque, bbox, chemin(calque, style),
                       f"{calque.capitalize()} {region} ({style})", style=style)
