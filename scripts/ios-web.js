// Exécuté après « npx cap sync ios » : adapte à iOS la COPIE de l'appli placée dans le projet Xcode.
// www/index.html n'est jamais modifié ; l'APK Android et l'appli Mac ne sont pas concernés.
// - PLAY_BUILD=true : sans lien de soutien (paiement hors App Store) ni carte Windy (code chargé d'un autre site)
// - quelques textes qui nommaient Android (Apple refuse les noms d'autres plateformes mobiles, règle 2.3.10)
// - boutons « Imprimer » masqués : window.print() ne fait rien dans l'appli iOS (le PDF passe par la feuille de partage)
// - chiffrement : iOS fournit toujours crypto.subtle ; l'AES écrit en JavaScript (repli des pages servies en http, comme sur le
//   Raspberry Pi) est retiré, pour que l'appli iOS n'embarque aucun algorithme de chiffrement en plus de ceux du système Apple
//   (réponse à la question d'Apple sur l'exportation de chiffrement)
const fs = require('fs');
const path = require('path');

const file = process.argv[2] || path.join(__dirname, '..', 'ios', 'App', 'App', 'public', 'index.html');
let html = fs.readFileSync(file, 'utf8');
const fail = (m) => { console.error('ERREUR : ' + m); process.exit(1); };

if (!/\bconst PLAY_BUILD=false;/.test(html)) fail('PLAY_BUILD introuvable dans ' + file);
html = html.replace(/\bconst PLAY_BUILD=false;/, 'const PLAY_BUILD=true;');

// Chaque repère est un début de texte français, qui sert aussi de clé de traduction : on remplace « Android » sur les
// lignes qui le contiennent (code et dictionnaire), pour que la clé et ses traductions restent identiques.
const MARKS = [
  'Android : écoute passive des annonces',
  'Android : cette version de l',
  'Android : lecture directe possible',
  'Permission Bluetooth refusée',
  'ne sont disponibles que dans l',
  'autorise-la dans les réglages Android',
  'Garder l\'écran allumé (Android)',
  'ou Mac requise',
  'Test complet : appli Android requise',
  'YDWG-02 direct (appli Android)',
];
const found = new Set();
html = html.split('\n').map((line) => {
  const hit = MARKS.filter((m) => line.includes(m) || line.includes(m.replace(/'/g, '\\\'')));
  if (!hit.length) return line;
  hit.forEach((m) => found.add(m));
  // « Appareils à proximité » est le nom de la permission Android ; sur iPhone elle s'appelle Bluetooth
  if (hit.includes('Permission Bluetooth refusée')) line = line.replace(/« Appareils à proximité »|“Apparaten in de buurt”|“Nearby devices”|„Geräte in der Nähe“|«Dispositivos cercanos»/g, '« Bluetooth »');
  return line.replace(/Android/g, 'iOS');
}).join('\n');
// le diagnostic des réglages affiche la plateforme
html = html.replace("${NATIVE?'Android':MAC?'Mac':", "${NATIVE?'iOS':MAC?'Mac':");
for (const m of MARKS) if (!found.has(m)) console.log('avertissement : texte introuvable (changé dans le noyau ?) :', m);

// Chiffrement : retirer l'AES en JavaScript pur (FIPS-197) et tout ce qui s'en sert. Il reste crypto.subtle, fourni par iOS.
{
  const debut = html.indexOf('/* ---- AES-128 en JavaScript pur');
  const finTxt = 'const aesJs=(key,blk)=>encBlock(expandKey(key),blk);';
  const fin = html.indexOf(finTxt);
  if (debut < 0 || fin < debut) fail('bloc AES en JavaScript introuvable (changé dans le noyau ?)');
  html = html.slice(0, debut) + 'const aesJs=null;' + html.slice(fin + finTxt.length);
  const repli = "AES.used='js';return aesJs(key,blk)}";
  if (!html.includes(repli)) fail('repli AES de keystream introuvable');
  html = html.replace(repli, "throw new Error('crypto.subtle indisponible')}");
  const reJs = /function decryptJs\(key,nonce,data\)\{[\s\S]*?\n {2}return out\}/;
  if (!reJs.test(html)) fail('decryptJs introuvable');
  html = html.replace(reJs, 'const decryptJs=null;');
  for (const reste of ['expandKey', 'encBlock', 'FIPS-197', 'SubBytes', '0x11b'])
    if (html.includes(reste)) fail('il reste du code AES en JavaScript : ' + reste);
  console.log('AES en JavaScript retiré : le chiffrement passe uniquement par crypto.subtle (système iOS)');
}

if (!html.includes('</head>')) fail('</head> introuvable');
html = html.replace('</head>', '<style>/* iOS */#tPrint,#fmPrint{display:none!important}</style></head>');
fs.writeFileSync(file, html);
console.log('appli adaptée à iOS :', found.size, 'textes sur', MARKS.length);
