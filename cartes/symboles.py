"""Pictogrammes normalisés (IALA région A, symboles INT1), communs aux styles standard et moderne.
Le style moderne ne change que le rendu (dégradés, ombre, halo, pastilles), jamais les formes."""
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

K = 3  # dessin sur-échantillonné puis réduit (lissage)
F_NOM = ImageFont.truetype("DejaVuSans-Bold.ttf", 9 * K)
F_INFO = ImageFont.truetype("DejaVuSans.ttf", 8 * K)
TEINTES = {
    "standard": {"red": (220, 30, 40), "green": (0, 140, 60), "yellow": (250, 205, 0), "black": (10, 10, 10),
                 "white": (255, 255, 255), "orange": (240, 130, 20), "blue": (30, 80, 190), "grey": (130, 130, 130)},
    "moderne": {"red": (236, 52, 68), "green": (10, 168, 104), "yellow": (255, 199, 20), "black": (30, 34, 46),
                "white": (255, 255, 255), "orange": (255, 138, 30), "blue": (43, 108, 230), "grey": (140, 150, 165)}}
ENCRE, BLANC, MAGENTA = (18, 22, 32, 255), (255, 255, 255, 255), (197, 0, 140, 255)
CARDINALES = {  # couleurs de haut en bas, pointe des deux cônes (1 = vers le haut)
    "north": (("black", "yellow"), (1, 1)), "south": (("yellow", "black"), (-1, -1)),
    "east": (("black", "yellow", "black"), (1, -1)), "west": (("yellow", "black", "yellow"), (-1, 1))}

def corps(image, pts, couleurs, vertical, style):
    """Remplit un polygone de bandes de couleur (+ volume en moderne) puis trace son contour."""
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    x0, y0 = int(min(xs)) - 2, int(min(ys)) - 2
    w, h = int(max(xs)) - x0 + 3, int(max(ys)) - y0 + 3
    local = [(x - x0, y - y0) for x, y in pts]
    masque = Image.new("L", (w, h))
    ImageDraw.Draw(masque).polygon(local, fill=255)
    fond = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(fond)
    n = len(couleurs)
    for i, c in enumerate(couleurs):
        ax, ay, bx, by = min(xs) - x0, min(ys) - y0, max(xs) - x0, max(ys) - y0
        if vertical:
            d.rectangle([ax + (bx - ax) * i / n - (2 if i == 0 else 0), 0,
                         ax + (bx - ax) * (i + 1) / n + 2, h], fill=c + (255,))
        else:
            d.rectangle([0, ay + (by - ay) * i / n - (2 if i == 0 else 0),
                         w, ay + (by - ay) * (i + 1) / n + 2], fill=c + (255,))
    if style == "moderne":  # éclairage venant de la gauche
        rampe = Image.linear_gradient("L").rotate(90).resize((w, h))
        clair = rampe.point(lambda v: max(0, 128 - v) * 3 // 4)
        sombre = rampe.point(lambda v: max(0, v - 128) * 3 // 5)
        for teinte, alpha in (((255, 255, 255), clair), ((0, 0, 20), sombre)):
            fond = Image.composite(Image.new("RGBA", (w, h), teinte + (255,)), fond, alpha)
    fond.putalpha(masque)
    image.alpha_composite(fond, (x0, y0)) if x0 >= 0 and y0 >= 0 else image.paste(fond, (x0, y0), fond)
    ImageDraw.Draw(image).line(list(pts) + [pts[0], pts[1]], fill=ENCRE, width=max(2, K - 1), joint="curve")

def cercle(x, y, r, n=20):
    import math
    return [(x + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n)) for i in range(n)]

def cone(x, y, h, sens):
    return [(x - h * .6, y + sens * h / 2), (x + h * .6, y + sens * h / 2), (x, y - sens * h / 2)]

def voyant(image, x, y, r, t, cat, tags, couleurs, style):
    """Voyant au-dessus de la marque."""
    pal = TEINTES[style]
    forme = tags.get("seamark:topmark:shape", "")
    noir = [pal["black"]]
    if "cardinal" in t and cat in CARDINALES:
        sens = CARDINALES[cat][1]
        for k, s in enumerate(sens):
            corps(image, cone(x, y - r * 1.5 + k * r * .95, r * .8, s), noir, False, style)
    elif "isolated_danger" in t:
        for k in (0, 1):
            corps(image, cercle(x, y - r * 1.25 + k * r * .8, r * .36), noir, False, style)
    elif "safe_water" in t:
        corps(image, cercle(x, y - r * .7, r * .42), [pal["red"]], False, style)
    elif "special" in t and (forme == "x-shape" or not forme):
        d = ImageDraw.Draw(image)
        for s in (1, -1):
            d.line([(x - r * .45, y - r * .7 - s * r * .45), (x + r * .45, y - r * .7 + s * r * .45)],
                   fill=pal["yellow"] + (255,), width=int(r * .28))
    elif "lateral" in t:
        c = couleurs[:1]
        if forme == "cylinder" or (not forme and couleurs[0] == pal["red"]):
            corps(image, [(x - r * .4, y - r * 1.05), (x + r * .4, y - r * 1.05),
                          (x + r * .4, y - r * .4), (x - r * .4, y - r * .4)], c, False, style)
        elif forme.startswith("cone") or (not forme and couleurs[0] == pal["green"]):
            corps(image, cone(x, y - r * .75, r * .75, 1), c, False, style)

def marque(image, x, y, r, tags, style):
    """Bouée (coque selon sa forme) ou balise (perche), posée sur son point de position."""
    pal = TEINTES[style]
    t = tags.get("seamark:type", "")
    cat = tags.get(f"seamark:{t}:category", "")
    motif = tags.get(f"seamark:{t}:colour_pattern", "")
    couleurs = [pal[c] for c in tags.get(f"seamark:{t}:colour", "").split(";") if c in pal]
    forme = tags.get(f"seamark:{t}:shape", "")
    if "cardinal" in t and cat in CARDINALES:
        couleurs = [pal[c] for c in CARDINALES[cat][0]]
    elif "isolated_danger" in t:
        couleurs = [pal["black"], pal["red"], pal["black"]]
    elif "safe_water" in t:
        couleurs, motif, forme = [pal["red"], pal["white"], pal["red"], pal["white"]], "vertical", forme or "spherical"
    elif "special" in t:
        couleurs = couleurs or [pal["yellow"]]
    couleurs = couleurs or [pal["grey"]]
    vertical = motif.startswith("vertical")
    d = ImageDraw.Draw(image)
    bas = y - r * .25  # la coque repose juste au-dessus du point de position
    if t.startswith("beacon_"):
        d.line([(x - r * .8, y), (x + r * .8, y)], fill=ENCRE, width=K)
        haut = bas - r * 1.9
        corps(image, [(x - r * .28, haut), (x + r * .28, haut), (x + r * .28, y), (x - r * .28, y)],
              couleurs, vertical, style)
    else:
        if forme == "conical" or (not forme and "starboard" in cat):
            pts, haut = [(x - r * .8, bas), (x, bas - r * 1.6), (x + r * .8, bas)], bas - r * 1.6
        elif forme == "can" or (not forme and "port" in cat):
            pts = [(x - r * .75, bas), (x - r * .65, bas - r * 1.3), (x + r * .65, bas - r * 1.3), (x + r * .75, bas)]
            haut = bas - r * 1.3
        elif forme == "spherical":
            pts, haut = cercle(x, bas - r * .75, r * .75), bas - r * 1.5
        elif forme == "spar":
            pts = [(x - r * .25, bas), (x - r * .2, bas - r * 2), (x + r * .2, bas - r * 2), (x + r * .25, bas)]
            haut = bas - r * 2
        elif forme == "barrel":
            pts, haut = cercle(x, bas - r * .5, r * .8), bas - r
            pts = [(px, bas - r * .5 + (py - (bas - r * .5)) * .65) for px, py in pts]
        else:  # pilier
            pts = [(x - r * .65, bas), (x - r * .3, bas - r * .6), (x - r * .3, bas - r * 1.8),
                   (x + r * .3, bas - r * 1.8), (x + r * .3, bas - r * .6), (x + r * .65, bas)]
            haut = bas - r * 1.8
        corps(image, pts, couleurs, vertical, style)
    d.ellipse([x - r * .22, y - r * .22, x + r * .22, y + r * .22], fill=BLANC, outline=ENCRE, width=max(2, K - 1))
    if "cardinal" in t or "isolated_danger" in t or "safe_water" in t or "special" in t or "lateral" in t:
        voyant(image, x, haut, r, t, cat, tags, couleurs, style)

def pointille(d, x, y, r, fond=(150, 205, 235, 170)):
    """Cercle pointillé d'un danger (INT1 K)."""
    d.ellipse([x - r, y - r, x + r, y + r], fill=fond)
    for px, py in cercle(x, y, r, 18):
        d.ellipse([px - K * .7, py - K * .7, px + K * .7, py + K * .7], fill=ENCRE)

def danger(d, x, y, r, tags):
    t = tags["seamark:type"]
    cat = tags.get(f"seamark:{t}:category", "")
    niveau = tags.get(f"seamark:{t}:water_level", "")
    trait = max(2, int(r * .18))
    if t == "wreck":
        if cat == "hull_showing":  # K24 : épave dont la coque découvre
            d.polygon([(x - r, y), (x + r * .9, y - r * .3), (x + r * .5, y + r * .35), (x - r * .7, y + r * .35)],
                      fill=ENCRE)
            return
        if cat != "non-dangerous":
            pointille(d, x, y, r * 1.15)
        d.line([(x - r * .9, y), (x + r * .9, y)], fill=ENCRE, width=trait)
        for dx, h in ((-r * .4, .4), (0, .65), (r * .4, .4)):
            d.line([(x + dx, y - r * h), (x + dx, y + r * h)], fill=ENCRE, width=trait)
    elif t == "rock":
        if niveau in ("covers", "dry"):  # K11 : roche qui couvre et découvre (étoile)
            for dx, dy in ((0, 1), (.87, .5), (.87, -.5)):
                d.line([(x - r * .7 * dx, y - r * .7 * dy), (x + r * .7 * dx, y + r * .7 * dy)], fill=ENCRE, width=trait)
            return
        pointille(d, x, y, r)
        d.line([(x - r * .6, y), (x + r * .6, y)], fill=ENCRE, width=trait)
        d.line([(x, y - r * .6), (x, y + r * .6)], fill=ENCRE, width=trait)
        if niveau == "awash":  # K12 : à fleur d'eau (croix pointée)
            for dx in (-.32, .32):
                for dy in (-.32, .32):
                    d.ellipse([x + dx * r - trait / 2, y + dy * r - trait / 2,
                               x + dx * r + trait / 2, y + dy * r + trait / 2], fill=ENCRE)
    else:  # obstruction : cercle pointillé
        pointille(d, x, y, r)

def ancre(d, x, y, r, encre=MAGENTA):
    w = max(2, int(r * .2))
    d.line([(x, y - r * .65), (x, y + r * .8)], fill=encre, width=w)
    d.line([(x - r * .45, y - r * .3), (x + r * .45, y - r * .3)], fill=encre, width=w)
    d.ellipse([x - r * .22, y - r, x + r * .22, y - r * .56], outline=encre, width=w)
    d.arc([x - r * .75, y - r * .5, x + r * .75, y + r * .8], 20, 160, fill=encre, width=w)

def service(d, image, x, y, r, tags, style):
    """Ports, mouillages, ponts, écluses (INT1 : magenta)."""
    t = tags.get("seamark:type", "")
    w = max(2, int(r * .18))
    if tags.get("leisure") == "marina" or (t == "harbour" and tags.get("seamark:harbour:category") in ("marina", "yacht")):
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, 235), outline=MAGENTA, width=w)
        d.polygon([(x - r * .05, y - r * .7), (x - r * .05, y + r * .25), (x - r * .55, y + r * .25)], fill=MAGENTA)
        d.polygon([(x + r * .1, y - r * .45), (x + r * .1, y + r * .25), (x + r * .5, y + r * .25)], fill=MAGENTA)
        d.polygon([(x - r * .65, y + r * .4), (x + r * .65, y + r * .4), (x + r * .35, y + r * .65),
                   (x - r * .35, y + r * .65)], fill=MAGENTA)
    elif t == "anchorage":
        ancre(d, x, y, r)
    elif t in ("harbour", "mooring", "small_craft_facility"):
        if t == "mooring":  # bouée ou corps-mort d'amarrage
            corps(image, cercle(x, y - r * .5, r * .55), [TEINTES[style]["white"]], False, style)
            d.ellipse([x - r * .22, y - r * .22, x + r * .22, y + r * .22], fill=BLANC, outline=ENCRE, width=w)
        else:
            d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, 235), outline=MAGENTA, width=w)
            ancre(d, x, y, r * .7)
    elif t == "gate" or tags.get("waterway") == "lock_gate" or tags.get("lock") == "yes" or t == "lock_basin":
        d.line([(x - r, y + r * .4), (x, y - r * .4), (x + r, y + r * .4)], fill=ENCRE, width=int(r * .3), joint="curve")
    elif t == "bridge":
        for s in (-1, 1):
            d.arc([x + s * r * 1.3 - r, y - r, x + s * r * 1.3 + r, y + r],
                  -60 if s < 0 else 120, 60 if s < 0 else 240, fill=ENCRE, width=w)
    else:
        d.ellipse([x - r * .55, y - r * .55, x + r * .55, y + r * .55], outline=ENCRE, width=w)
        d.ellipse([x - K, y - K, x + K, y + K], fill=ENCRE)

def etiquette(d, x, y, texte, police, encre, style, ancre_="lm"):
    if style == "moderne":
        b = d.textbbox((x, y), texte, font=police, anchor=ancre_)
        d.rounded_rectangle([b[0] - 2 * K, b[1] - K, b[2] + 2 * K, b[3] + K], 3 * K, fill=(255, 255, 255, 222))
        d.text((x, y), texte, font=police, fill=encre, anchor=ancre_)
    else:
        d.text((x, y), texte, font=police, fill=encre, anchor=ancre_, stroke_width=2 * K, stroke_fill=(255, 255, 255, 225))

def tuile(tx, ty, z, traits, points, style):
    from seamarks import car_feu, calque, DANGERS
    taille = 256 * K
    image = Image.new("RGBA", (taille, taille))
    lueur = Image.new("RGBA", (taille, taille))
    d, halo = ImageDraw.Draw(image), ImageDraw.Draw(lueur)
    for px, c in traits:
        pts = [((a - tx * 256) * K, (b - ty * 256) * K) for a, b in px]
        if style == "moderne":
            d.line(pts, fill=c[:3] + (55,), width=7 * K, joint="curve")
        d.line(pts, fill=c, width=int(1.5 * K), joint="curve")
    r = {9: 3, 10: 4, 11: 4, 12: 5, 13: 7}.get(z, 8) * K
    for x, y, tags in points:
        x, y = (x - tx * 256) * K, (y - ty * 256) * K
        t = tags.get("seamark:type", "")
        feu = car_feu(tags)
        if t in DANGERS:
            danger(d, x, y, r, tags)
            prof = tags.get(f"seamark:{t}:depth") or tags.get("depth")
            if z >= 13 and (prof or t == "obstruction"):
                etiquette(d, x, y + r * 1.2 + 7 * K, prof or "Obstn", F_INFO, ENCRE, style, "mm")
            continue
        feu_present = bool(feu) or t.startswith("light") or any(k.startswith("seamark:light:") for k in tags)
        if feu_present and z >= 11:  # INT1 : goutte magenta, + halo coloré en moderne
            if style == "moderne":
                lc = tags.get("seamark:light:colour") or tags.get("seamark:light:1:colour", "")
                teinte = {"red": (255, 45, 60), "green": (20, 225, 120)}.get(lc, (255, 200, 40))
                halo.ellipse([x - 1.8 * r, y - 1.8 * r, x + 1.8 * r, y + 1.8 * r], fill=teinte + (150,))
            d.polygon([(x, y), (x + r * 1.75, y + r * .65), (x + r * 1.7, y + r * 1.25), (x + r * 1.25, y + r * 1.7),
                       (x + r * .65, y + r * 1.75)], fill=MAGENTA)
        if t.startswith(("buoy_", "beacon_")):
            marque(image, x, y, r, tags, style)
        elif t.startswith("light"):
            d.regular_polygon((x, y, r * .55), 5, fill=ENCRE)
        else:
            service(d, image, x, y, r, tags, style)
        if z >= 13 and calque(tags) == "balises":
            nom = tags.get("seamark:name") or tags.get("name") or ""
            if nom:
                etiquette(d, x + r * 1.1, y - r, nom, F_NOM, ENCRE, style)
            if feu:
                etiquette(d, x + r * 1.9, y + r * .9, feu, F_INFO, MAGENTA, style)
            tirant = tags.get("seamark:bridge:clearance_height") or tags.get("maxheight")
            if tirant and t == "bridge":
                etiquette(d, x, y + r + 8 * K, f"TA {tirant} m", F_INFO, ENCRE, style, "mm")
    if style == "moderne" and image.getbbox():
        ombre = Image.new("RGBA", (taille, taille), (10, 20, 40, 0))
        decalee = ImageChops.offset(image.getchannel("A"), K, 2 * K)
        decalee.paste(0, (0, 0, taille, 2 * K))
        decalee.paste(0, (0, 0, K, taille))
        ombre.putalpha(decalee.filter(ImageFilter.BoxBlur(2 * K)).point(lambda a: a * 2 // 5))
        fond = lueur.filter(ImageFilter.BoxBlur(3 * K)) if lueur.getbbox() else lueur
        fond.alpha_composite(ombre)
        fond.alpha_composite(image)
        image = fond
    return image.resize((256, 256), Image.Resampling.LANCZOS)
