"""python fabrique.py <region> <dossier> : crée les MBTiles d'une région."""
import json, os, sys
import bathy, seamarks

ici = os.path.dirname(os.path.abspath(__file__))
region, sortie = sys.argv[1], sys.argv[2]
cfg = json.load(open(os.path.join(ici, "regions.json")))[region]
bbox = cfg["bbox"]
os.makedirs(sortie, exist_ok=True)

def chemin(calque):
    return os.path.join(sortie, f"{region}_{calque}.mbtiles")

if cfg.get("bathy", True):
    bathy.rendu(bathy.grille(bbox), bbox, chemin("profondeurs"), f"Profondeurs {region} (LAT)",
                "EMODnet Bathymetry Consortium")
elements = seamarks.charge(bbox)
for calque in ("balises", "dangers", "zones"):
    seamarks.rendu(elements, calque, bbox, chemin(calque), f"{calque.capitalize()} {region}")
