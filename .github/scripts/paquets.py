"""Regroupe les cartes d'une zone en un seul fichier par style : <zone>_<style>.norohe.mbtiles.
Format : « NOROHEPK », longueur de l'index (4 octets, petit-boutiste), index JSON [{n,o,s}],
puis les fichiers MBTiles tels quels (o compté depuis la fin de l'index). NOROHE les lit sans rien extraire."""
import json, os, shutil, sqlite3, struct, subprocess, sys, tempfile

ZONES = ['1-bretagne', '2-manche', '3-belgique-zelande', '4-pays-bas', '5-allemagne-nord',
         '6-allemagne-baltique', '7-eaux-interieures-nl']
CALQUES = ['profondeurs', 'profondeurs-NAP', 'zones', 'dangers', 'balises']
RELEASE = 'cartes-marines-v2'


def a_des_tuiles(f):
    c = sqlite3.connect(f)
    try:
        return c.execute('select 1 from tiles limit 1').fetchone() is not None
    finally:
        c.close()


def paquet(fichiers, sortie):
    fichiers = [f for f in fichiers if a_des_tuiles(f)]  # un calque vide ferait refuser le paquet
    assert fichiers, 'aucune tuile à regrouper'
    index, o = [], 0
    for f in fichiers:
        s = os.path.getsize(f)
        index.append({'n': os.path.basename(f), 'o': o, 's': s})
        o += s
    tete = json.dumps(index).encode()
    with open(sortie, 'wb') as w:
        w.write(b'NOROHEPK' + struct.pack('<I', len(tete)) + tete)
        for f in fichiers:
            with open(f, 'rb') as r:
                shutil.copyfileobj(r, w, 1 << 20)


def gh(*a):
    return subprocess.run(['gh', *a], check=True, capture_output=True, text=True).stdout


def main():
    """Regroupe, zone par zone, les fichiers standard présents dans la release."""
    depot = os.environ['GITHUB_REPOSITORY']
    noms = {a['name'] for a in json.loads(gh('api', f'repos/{depot}/releases/tags/{RELEASE}'))['assets']}
    for zone in ZONES:
        parts = [n for c in CALQUES for n in [f'{zone}_{c}_standard.mbtiles'] if n in noms]
        if not any('_balises_' in n for n in parts):
            continue  # zone pas encore publiée
        with tempfile.TemporaryDirectory() as d:
            for n in parts:
                gh('release', 'download', RELEASE, '-R', depot, '-p', n, '-D', d)
            sortie = os.path.join(d, f'{zone}_standard.norohe.mbtiles')
            paquet([os.path.join(d, n) for n in parts], sortie)
            gh('release', 'upload', RELEASE, sortie, '-R', depot, '--clobber')
            gh('release', 'upload', 'cartes-monde', sortie, '-R', depot, '--clobber')  # page sans couches séparées
            print('paquet', os.path.basename(sortie), parts, flush=True)


if __name__ == '__main__':
    main()
