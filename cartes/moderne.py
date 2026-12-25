"""Style moderne : pictogrammes lissés (dessin 3×), ombres, halos de feux, étiquettes en pastilles."""
from PIL import Image, ImageDraw, ImageFilter, ImageFont

K = 3
F_NOM = ImageFont.truetype("DejaVuSans-Bold.ttf", 9 * K)
F_INFO = ImageFont.truetype("DejaVuSans.ttf", 8 * K)
F_ICONE = ImageFont.truetype("DejaVuSans-Bold.ttf", 8 * K)
COUL = {"red": (235, 59, 74), "green": (16, 172, 110), "yellow": (255, 196, 25), "black": (33, 37, 48),
        "white": (255, 255, 255), "orange": (255, 138, 30), "blue": (43, 108, 230)}
NUIT, BLANC, FEU, DANGER = (24, 34, 52, 255), (255, 255, 255, 255), (228, 30, 168, 255), (232, 80, 40, 255)

def pastille(d, x, y, texte, police, encre, ancre="lm"):
    b = d.textbbox((x, y), texte, font=police, anchor=ancre)
    d.rounded_rectangle([b[0] - 2 * K, b[1] - K, b[2] + 2 * K, b[3] + K], 3 * K, fill=(255, 255, 255, 225))
    d.text((x, y), texte, font=police, fill=encre, anchor=ancre)

def symbole(d, halo, x, y, tags, z, r):
    from seamarks import car_feu, DANGERS
    t = tags.get("seamark:type", "")
    cols = [COUL[c] for c in tags.get(f"seamark:{t}:colour", "").split(";") if c in COUL] or [(130, 140, 155)]
    c = cols[0] + (255,)
    forme = tags.get(f"seamark:{t}:shape", "")
    cat = tags.get(f"seamark:{t}:category", "")
    feu = car_feu(tags)
    bord = max(K, r // 4)
    if (feu or t.startswith("light")) and z >= 11:  # halo de la couleur du feu
        lc = tags.get("seamark:light:colour") or tags.get("seamark:light:1:colour", "")
        teinte = {"red": (255, 50, 60), "green": (30, 220, 120)}.get(lc, (255, 190, 40))
        halo.ellipse([x - 2 * r, y - 2 * r, x + 2 * r, y + 2 * r], fill=teinte + (150,))
    if t in DANGERS:
        d.polygon([(x, y - r), (x + r, y), (x, y + r), (x - r, y)], fill=DANGER, outline=BLANC, width=bord)
        a = r * .38
        if t == "wreck":
            d.line([(x - a * 1.3, y), (x + a * 1.3, y)], fill=BLANC, width=bord)
            for dx in (-a * .6, a * .6):
                d.line([(x + dx, y - a * .8), (x + dx, y + a * .8)], fill=BLANC, width=bord)
        else:
            d.line([(x - a, y), (x + a, y)], fill=BLANC, width=bord)
            d.line([(x, y - a), (x, y + a)], fill=BLANC, width=bord)
    elif "cardinal" in t:
        noir, jaune = COUL["black"] + (255,), COUL["yellow"] + (255,)
        bandes = {"north": (noir, noir, jaune), "south": (jaune, noir, noir),
                  "east": (noir, jaune, noir), "west": (jaune, noir, jaune)}.get(cat, (jaune, noir, jaune))
        d.rounded_rectangle([x - r * .7, y - r, x + r * .7, y + r], r * .35, fill=BLANC)
        for k, col in enumerate(bandes):
            d.rectangle([x - r * .5, y - r * .8 + k * r * .54, x + r * .5, y - r * .8 + (k + 1) * r * .54], fill=col)
        sens = {"north": (1, 1), "south": (-1, -1), "east": (1, -1), "west": (-1, 1)}.get(cat)
        for k, s in enumerate(sens or ()):
            by = y - r * 2.35 + k * r * .8
            d.polygon([(x - r * .45, by + s * r * .3), (x + r * .45, by + s * r * .3), (x, by - s * r * .3)],
                      fill=noir, outline=BLANC)
    elif t.startswith(("buoy_", "beacon_")):
        if forme == "conical":
            d.polygon([(x, y - r), (x + r, y + r * .75), (x - r, y + r * .75)], fill=c, outline=BLANC, width=bord)
        elif forme == "can" or t.startswith("beacon_"):
            d.rounded_rectangle([x - r * .8, y - r * .8, x + r * .8, y + r * .8], r * .25,
                                fill=c, outline=BLANC, width=bord)
        else:
            d.ellipse([x - r * .85, y - r * .85, x + r * .85, y + r * .85], fill=c, outline=BLANC, width=bord)
        if len(cols) > 1:
            d.rectangle([x - r * .18, y - r * .45, x + r * .18, y + r * .5], fill=cols[1] + (255,))
        if t.startswith("beacon_"):
            d.line([(x, y + r * .8), (x, y + r * 1.5)], fill=NUIT, width=2 * K)
    elif t.startswith("light"):
        d.ellipse([x - r * .6, y - r * .6, x + r * .6, y + r * .6], fill=FEU, outline=BLANC, width=bord)
    else:
        lettre = {"harbour": "P", "mooring": "M", "anchorage": "A", "bridge": "Π", "gate": "E",
                  "lock_basin": "E", "small_craft_facility": "S", "landmark": "▲"}.get(t, "•")
        if tags.get("leisure") == "marina":
            lettre = "P"
        if tags.get("waterway") == "lock_gate" or tags.get("lock") == "yes":
            lettre = "E"
        fond = (43, 108, 230, 255) if lettre in "PMAS" else NUIT
        d.ellipse([x - r, y - r, x + r, y + r], fill=fond, outline=BLANC, width=bord)
        d.text((x, y), lettre, font=F_ICONE, fill=BLANC, anchor="mm")

def tuile(tx, ty, z, traits, points):
    from seamarks import car_feu, calque
    taille = 256 * K
    image = Image.new("RGBA", (taille, taille))
    lueur = Image.new("RGBA", (taille, taille))
    d, halo = ImageDraw.Draw(image), ImageDraw.Draw(lueur)
    for px, c in traits:
        pts = [((a - tx * 256) * K, (b - ty * 256) * K) for a, b in px]
        d.line(pts, fill=c[:3] + (60,), width=7 * K, joint="curve")
        d.line(pts, fill=c, width=int(1.5 * K), joint="curve")
    r = {9: 3, 10: 4, 11: 5, 12: 6, 13: 8}.get(z, 9) * K
    for x, y, tags in points:
        x, y = (x - tx * 256) * K, (y - ty * 256) * K
        symbole(d, halo, x, y, tags, z, r)
        if calque(tags) == "dangers":
            prof = tags.get(f"seamark:{tags.get('seamark:type')}:depth") or tags.get("depth")
            if z >= 14 and prof:
                pastille(d, x, y + r + 7 * K, f"{prof} m", F_INFO, NUIT, "mm")
            continue
        if z >= 13:
            nom = tags.get("seamark:name") or tags.get("name") or ""
            if nom:
                pastille(d, x + r + 4 * K, y - 3 * K, nom, F_NOM, NUIT)
            feu = car_feu(tags)
            if feu:
                pastille(d, x + r + 4 * K, y + 9 * K, feu, F_INFO, FEU)
            tirant = tags.get("seamark:bridge:clearance_height") or tags.get("maxheight")
            if tirant and tags.get("seamark:type") == "bridge":
                pastille(d, x, y + r + 8 * K, f"TA {tirant} m", F_INFO, NUIT, "mm")
    if not image.getbbox():
        return image.resize((256, 256))
    ombre = Image.new("RGBA", (taille, taille), (10, 20, 40, 0))
    decalee = Image.new("L", (taille, taille))
    decalee.paste(image.getchannel("A"), (0, 2 * K))
    ombre.putalpha(decalee.filter(ImageFilter.BoxBlur(2 * K)).point(lambda a: a * 2 // 5))
    fond = lueur.filter(ImageFilter.BoxBlur(3 * K)) if lueur.getbbox() else lueur
    fond.alpha_composite(ombre)
    fond.alpha_composite(image)
    return fond.resize((256, 256), Image.Resampling.LANCZOS)
