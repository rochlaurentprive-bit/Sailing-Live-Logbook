"""python fabrique.py <region> <dossier> [land_polygons.shp] : crée les MBTiles d'une région."""
import json, os, sys
import bathy, lacs, seamarks, terre

ici = os.path.dirname(os.path.abspath(__file__))
region, sortie = sys.argv[1], sys.argv[2]
zones = os.environ.get("ZONES", "regions.json")
cfg = json.load(open(os.path.join(ici, zones)))[region]
bbox = cfg["bbox"]
os.makedirs(sortie, exist_ok=True)
STYLES = os.environ.get("STYLES", "standard").split()  # « standard moderne » pour les deux

def chemin(calque, style):
    return os.path.join(sortie, f"{region}_{calque}_{style}.mbtiles")

if cfg.get("bathy", True):
    k = cfg.get("grossier", 1)
    prof = bathy.grille(bbox, k)
    masque = terre.masque(bbox, prof.shape, sys.argv[3], plans_d_eau=k == 1)
    if k == 1:
        prof = lacs.applique(bbox, prof)
    for style in STYLES:
        bathy.rendu(prof, bbox, chemin("profondeurs", style), f"Profondeurs {region} (LAT, {style})",
                    "EMODnet Bathymetry Consortium (CC BY 4.0) · © OpenStreetMap contributors",
                    style=style, terre=masque, zmin=cfg.get("zmin", 6), zmax=cfg.get("zmax", 12))
    del prof, masque
elements = seamarks.charge(bbox) if cfg.get("balisage", True) else None
for calque in ("balises", "dangers", "zones") if elements is not None else ():
    for style in STYLES:
        seamarks.rendu(elements, calque, bbox, chemin(calque, style),
                       f"{calque.capitalize()} {region} ({style})", style=style)
