#!/usr/bin/env python3
"""Polices de marque NOROHE : Unbounded (nom et grands titres) et Manrope (tout le reste).

L'appli tient en un seul fichier et doit marcher sans Internet : les polices sont donc
embarquées en base64 dans www/index.html. Ce script est la seule source de ce bloc.

  python3 scripts/polices.py bloc      (re)génère le bloc entre <!--POLICES:DEBUT--> et <!--POLICES:FIN-->
  python3 scripts/polices.py codemod   remplace les « system-ui » écrits en dur par les variables de police
  python3 scripts/polices.py verif     couverture des caractères, restes de « system-ui », poids du bloc

À relancer après une fusion : « codemod » est sans effet sur ce qui est déjà converti, et il
convertit le code ajouté entre-temps par un autre chantier.

Fichiers source (dossier polices/, non modifiés, pris tels quels dans les paquets npm
@fontsource-variable/manrope 5.3.2 et @fontsource-variable/unbounded 5.3.1) :
  manrope-latin, manrope-latin-ext, manrope-greek, unbounded-latin (woff2 variables).
Licence SIL Open Font License 1.1 (polices/OFL-Manrope.txt, polices/OFL-Unbounded.txt).

Seul fichier dérivé : « Manrope Chiffres », dix glyphes extraits de manrope-latin (les chiffres
tabulaires zero.tf … nine.tf) placés sur les codes U+0030 à U+0039. Il sert aux valeurs dessinées
dans un canvas (constante FNUM), qui ne connaît pas font-variant-numeric ; dans les pages, les
chiffres à chasse fixe viennent de « font-variant-numeric:tabular-nums » sur les valeurs
d'instruments. Besoin de fontTools et brotli (pip install fonttools brotli) pour « bloc ».
"""
import base64, io, os, re, sys

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(RACINE, 'www', 'index.html')
SRC = os.path.join(RACINE, 'polices')
DEBUT, FIN = '<!--POLICES:DEBUT', '<!--POLICES:FIN-->'

# Sous-ensembles embarqués : (famille CSS, fichier, graisses, plage Unicode).
# Plages reprises de Fontsource, sauf deux retraits dans le latin de Manrope : U+2191 et U+2193
# (flèches haut et bas). Manrope n'a pas les autres flèches (gauche, droite, obliques) : en les
# laissant toutes au système, les flèches d'un même écran gardent le même dessin.
LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2212,U+2215,U+FEFF,U+FFFD'
LATIN_UNB = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF'
GREC = 'U+0370-0377,U+037A-037F,U+0384-038A,U+038C,U+038E-03A1,U+03A3-03FF'
# Charte de marque : le texte courant est en Manrope 450. La famille est déclarée de 450 à 800 : toute
# graisse demandée en dessous (le 400 par défaut, partout dans l'appli, canvas compris) est rendue en 450,
# sans retoucher les centaines de déclarations existantes. Manrope est plus maigre que les polices
# système à graisse nominale égale ; en 450 elle retrouve le gris du texte d'avant.
G_MANROPE = '450 800'
FACES = [
    ('Manrope', 'manrope-latin-wght-normal.woff2', G_MANROPE, LATIN),
    ('Manrope', 'manrope-latin-ext-wght-normal.woff2', G_MANROPE, LATIN_EXT),
    ('Manrope', 'manrope-greek-wght-normal.woff2', G_MANROPE, GREC),
    ('Unbounded', 'unbounded-latin-wght-normal.woff2', '200 900', LATIN_UNB),
]
# Unbounded est très large (un tiers de plus que Manrope à corps égal) : elle est rendue à 85 % du corps
# demandé. Un titre qui passe en Unbounded garde ainsi à peu près sa largeur, sans toucher aux corps
# écrits dans les feuilles de style ; en grec, où le titre reste en Manrope, rien ne change.
# Manrope remplace d'elle-même « -- » par un tiret long, « -> » et « <- » par des flèches, « (c) » par © : dans une appli
# de navigation, « -- » veut dire « pas de mesure » et doit rester tel quel. Ses ligatures sont donc coupées à la source
# (descripteur de la @font-face : vaut aussi pour les canvas) ; une règle CSS de secours le redit pour les pages.
AJUST = {'Unbounded': 'size-adjust:85%;', 'Manrope': 'font-feature-settings:"liga" 0;'}
# Métriques verticales imposées aux polices embarquées : celles de Roboto (0,927 + 0,244 = 1,17).
# « line-height:normal » donne ainsi la même hauteur qu'avec la police système d'Android, et aucun
# bouton ni aucune ligne ne grandit (les métriques propres de Manrope donneraient 1,37).
# Avec size-adjust, le navigateur applique ces pourcentages au corps ajusté : ils sont donc divisés par le facteur,
# pour que la hauteur de ligne reste 1,17 fois le corps demandé.
def metr(k=1.0): return 'ascent-override:%s%%;descent-override:%s%%;line-gap-override:0%%' % (('%.2f' % (92.7 / k)).rstrip('0').rstrip('.'), ('%.2f' % (24.4 / k)).rstrip('0').rstrip('.'))
METR = metr()
# Repli (le temps du chargement, ou pour un signe absent de Manrope) : Roboto agrandi de 4 %,
# largeur moyenne mesurée de Manrope sur celle de Roboto (1,029 en 400, 1,065 en 700).
REPLI = [
    ("200 500", "local('Roboto'),local('Roboto Regular'),local('Roboto-Regular')"),
    ("600 800", "local('Roboto Bold'),local('Roboto-Bold'),local('Roboto')"),
]
F_TXT = "'Manrope','Manrope Repli',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif"
F_NUM = "'Manrope Chiffres'," + F_TXT
F_TIT = "'Unbounded'," + F_TXT


def chiffres_tabulaires():
    """Construit « Manrope Chiffres » (woff2) : les dix chiffres tabulaires de Manrope, toutes graisses."""
    from fontTools.ttLib import TTFont
    from fontTools import subset
    from fontTools.ttLib.tables._c_m_a_p import CmapSubtable
    f = TTFont(os.path.join(SRC, 'manrope-latin-wght-normal.woff2'), recalcTimestamp=False)
    cm = f.getBestCmap()
    tn = {}
    for fr in f['GSUB'].table.FeatureList.FeatureRecord:
        if fr.FeatureTag == 'tnum':
            for li in fr.Feature.LookupListIndex:
                for st in f['GSUB'].table.LookupList.Lookup[li].SubTable:
                    tn.update(getattr(st, 'mapping', {}))
    noms = [tn[cm[0x30 + i]] for i in range(10)]
    o = subset.Options()
    o.layout_features = []; o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 14]; o.notdef_outline = True
    o.glyph_names = False; o.hinting = False; o.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'STAT']
    s = subset.Subsetter(o); s.populate(glyphs=noms); s.subset(f)
    t = CmapSubtable.newSubtable(4); t.platformID, t.platEncID, t.language = 3, 1, 0
    t.cmap = {0x30 + i: noms[i] for i in range(10)}
    f['cmap'].tableVersion = 0; f['cmap'].tables = [t]
    larg = {f['hmtx'][n][0] for n in noms}
    assert len(larg) == 1, 'les chiffres tabulaires doivent avoir la même chasse : %r' % larg
    for n in f['name'].names:
        if n.nameID in (1, 4): n.string = 'Manrope Chiffres'
        elif n.nameID == 6: n.string = 'Manrope-Chiffres'
        elif n.nameID == 3: n.string = 'NOROHE;Manrope-Chiffres;d-apres-Manrope-4.505'
    f.flavor = 'woff2'
    b = io.BytesIO(); f.save(b)
    return b.getvalue()


def bloc():
    """Texte complet du bloc à placer dans <head>, avant le style principal."""
    def b64(d): return base64.b64encode(d).decode('ascii')
    L = [DEBUT + ' bloc généré par scripts/polices.py (python3 scripts/polices.py bloc) : ne pas le retoucher à la main -->',
         '<style id="nrhPolices">',
         '/* ===== Polices de marque NOROHE (module « polices ») =====',
         '   Unbounded : nom NOROHE et grands titres. Manrope : texte, boutons, libellés, chiffres.',
         '   Manrope : Copyright 2019 The Manrope Project Authors (https://github.com/googlefonts/manrope).',
         '   Unbounded : Copyright 2022 The Unbounded Project Authors (https://github.com/googlefonts/unbounded).',
         '   Les deux sont sous licence SIL Open Font License, version 1.1 (https://openfontlicense.org) ; le texte complet',
         '   est dans l’appli (Réglages, « Polices et licences ») et dans le dossier polices/ du dépôt.',
         '   « Manrope Chiffres » est un extrait de Manrope (ses dix chiffres tabulaires), sous la même licence. */']
    poids = {}
    for fam, fic, wg, ur in FACES:
        d = open(os.path.join(SRC, fic), 'rb').read(); poids[fic] = len(d)
        L.append("@font-face{font-family:'%s';font-style:normal;font-weight:%s;font-display:swap;%s%s;unicode-range:%s;src:url(data:font/woff2;base64,%s) format('woff2')}" % (fam, wg, AJUST.get(fam, ''), metr(0.85) if fam == 'Unbounded' else METR, ur, b64(d)))
    ch = chiffres_tabulaires(); poids['manrope-chiffres (dérivé)'] = len(ch)
    L.append("@font-face{font-family:'Manrope Chiffres';font-style:normal;font-weight:%s;font-display:swap;%s;unicode-range:U+0030-0039;src:url(data:font/woff2;base64,%s) format('woff2')}" % (G_MANROPE, METR, b64(ch)))
    for wg, src in REPLI:
        L.append("@font-face{font-family:'Manrope Repli';font-style:normal;font-weight:%s;size-adjust:104%%;%s;src:%s}" % (wg, metr(1.04), src))
    L += ['/* Trois variables, et seulement elles, désignent les polices dans toute l’appli :',
          '   --f-txt texte courant, boutons, libellés ; --f-tit nom NOROHE et titres d’écran ; --num valeurs chiffrées',
          '   (même famille que le texte ; la chasse fixe des chiffres est demandée par « font-variant-numeric:tabular-nums » sur les valeurs d’instruments).',
          '   En grec, Unbounded n’a pas les lettres : les titres passent en Manrope, sans mélange dans un même mot. */',
          ':root{--f-txt:%s;--f-tit:%s;--num:%s}' % (F_TXT, "'Unbounded',var(--f-txt)", "var(--f-txt)"),
          ':root:lang(el){--f-tit:var(--f-txt)}',
          '</style>',
          '<script>/* Polices pour les textes dessinés dans les canvas (une chaîne « font » de canvas n’accepte pas var()) : mêmes piles que --f-txt, --num et --f-tit. Chargement lancé tout de suite, pour que les polices soient prêtes avant le premier dessin. */',
          'var FTXT="%s",FNUM="%s",FTIT="%s";' % (F_TXT.replace('"', "'"), F_NUM, F_TIT),
          "(function(){try{var F=document.fonts;if(!F||!F.load)return;F.load('450 16px Manrope','a');F.load('700 16px \"Manrope Chiffres\"','0');F.load('500 16px Unbounded','N');",
          "var lg='';try{lg=JSON.parse(localStorage.getItem('cfg')||'{}').lang||''}catch(e){}",
          "var reste=function(){try{F.load('450 16px Manrope','\\u0142');F.load('450 16px Manrope','\\u03b1')}catch(e){}};/* latin étendu et grec : tout de suite en grec, sinon au premier temps mort */",
          "if(/^el/i.test(lg))reste();else if(window.requestIdleCallback)requestIdleCallback(reste,{timeout:4000});else setTimeout(reste,1500)}catch(e){}})();",
          '</script>', FIN]
    return '\n'.join(L), poids


def ecrire_bloc():
    s = open(HTML, encoding='utf8').read(); b, poids = bloc()
    if DEBUT in s:
        a, z = s.index(DEBUT), s.index(FIN) + len(FIN); s = s[:a] + b + s[z:]
    else:
        rep = '<title>NOROHE</title>\n'; assert rep in s; s = s.replace(rep, rep + b + '\n', 1)
    open(HTML, 'w', encoding='utf8').write(s)
    for k, v in poids.items(): print('%7d o  %s' % (v, k))
    print('bloc : %d octets dans www/index.html' % len(b.encode('utf8')))


# ---------------------------------------------------------------------------------------------
# Codemod : « system-ui » écrit en dur -> variables. Sans effet sur ce qui est déjà converti.
HORS = ("b.id='bootErr'",)   # message d'erreur de démarrage : doit rester lisible même si rien d'autre ne marche


def codemod(s):
    a = s.index(DEBUT) if DEBUT in s else 0; z = s.index(FIN) + len(FIN) if FIN in s else 0
    tete, moi, corps = s[:a], s[a:z], s[z:]
    n = {'css': 0, 'canvas': 0, 'num': 0}

    def un(src):
        # 1. canvas : la pile invalide « var(--num),system-ui » (une chaîne de canvas refuse var()) devient FNUM
        def r_num(m): n['num'] += 1; return m.group(1) + ('${FNUM}`' if m.group(2) == '`' else "'+FNUM")
        src = re.sub(r"(px )var\(--num\),system-ui(['`])", r_num, src)
        # 2. canvas : « …px system-ui[,…]' » ou « …px system-ui` » en fin de chaîne
        def r_cv(m):
            av = src[max(0, m.start() - 160):m.start()]
            if re.search(r"font\s*:[^;{}\"'`]*$", av) or re.search(r'font(-family)?:[^;"]*$', av.split('\n')[-1]) and not re.search(r"(\.font\s*=|txt\(|FONT=)[^;]*$", av): return m.group(0)
            n['canvas'] += 1; return m.group(1) + ('${FTXT}`' if m.group(3) == '`' else "'+FTXT")
        src = re.sub(r"(px )system-ui((?:,-apple-system)?(?:,sans-serif)?)(['`])", r_cv, src)
        # 3. CSS (feuilles, attributs style, gabarits) : system-ui -> var(--f-txt,system-ui)
        def r_css(m):
            av = src[max(0, m.start() - 400):m.start()]; lig = av.split('\n')[-1]
            if any(h in lig for h in HORS): return m.group(0)
            if lig.endswith('var(--f-txt,'): return m.group(0)
            if re.search(r'font(-family)?\s*:[^;]*$', re.sub(r'\$\{[^}]*\}', 'X', lig)):
                n['css'] += 1; return 'var(--f-txt,system-ui)'
            return m.group(0)
        src = re.sub(r'system-ui', r_css, src)
        return src
    tete, corps = un(tete), un(corps)
    return tete + moi + corps, n


def restes(s):
    """« system-ui » encore écrits en dur hors du bloc généré (attendu : le message d'erreur de démarrage)."""
    a = s.index(DEBUT) if DEBUT in s else 0; z = s.index(FIN) + len(FIN) if FIN in s else 0
    out = []
    for part, off in ((s[:a], 0), (s[z:], z)):
        for m in re.finditer(r'system-ui', part):
            if part[max(0, m.start() - 12):m.start()].endswith('var(--f-txt,'): continue
            out.append((s.count('\n', 0, off + m.start()) + 1, part[max(0, m.start() - 50):m.end() + 20].replace('\n', ' ')))
    return out


def verif():
    from fontTools.ttLib import TTFont
    s = open(HTML, encoding='utf8').read()
    man = set(); unb = set()
    for fam, fic, _, _ in FACES:
        (man if fam == 'Manrope' else unb).update(TTFont(os.path.join(SRC, fic)).getBestCmap())
    langues = {'da': 'æøåÆØÅé', 'sv': 'åäöÅÄÖé', 'nb': 'æøåÆØÅéèêóòô', 'fi': 'äöåÄÖÅšžŠŽ', 'it': 'àèéìíîòóùúÀÈÉÌÒÙ',
               'pt': 'áâãàçéêíóôõúüÁÂÃÀÇÉÊÍÓÔÕÚ', 'de': 'äöüßÄÖÜẞ', 'es': 'áéíñóúü¿¡ÁÉÍÑÓÚÜ', 'nl': 'éëïóöüáèÉĳĲ',
               'fr': 'àâæçéèêëîïôœùûüÿÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸ«»’…',
               'el': 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρσςτυφχψωάέήίόύώϊϋΐΰΆΈΉΊΌΎΏ'}
    for l, cs in langues.items():
        print('%s  Manrope : %s   Unbounded (titres) : %s' % (l, ''.join(c for c in cs if ord(c) not in man) or 'complet', ''.join(c for c in cs if ord(c) not in unb)[:12] or 'complet'))
    r = restes(s)
    print('« system-ui » restant en dur : %d' % len(r))
    for ln, x in r: print('  ligne %d : %s' % (ln, x))
    if DEBUT in s: print('bloc : %d octets' % len(s[s.index(DEBUT):s.index(FIN) + len(FIN)].encode('utf8')))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'bloc': ecrire_bloc()
    elif cmd == 'codemod':
        s = open(HTML, encoding='utf8').read(); t, n = codemod(s)
        if t != s: open(HTML, 'w', encoding='utf8').write(t)
        print('remplacements :', n)
    elif cmd == 'verif': verif()
    else: print(__doc__)
