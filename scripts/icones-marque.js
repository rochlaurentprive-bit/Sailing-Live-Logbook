#!/usr/bin/env node
/* Icônes de la marque NOROHE, produites à partir des SVG de la charte (marque/logo/, copies non modifiées).
   node scripts/icones-marque.js            (besoin de Playwright et de Chrome : NODE_PATH=$(npm root -g))
   Écrit : www/icon-*.png (page et manifeste), icone-512.png (Mac, Windows, Raspberry Pi), pi/public/icon*.png,
   native/res/mipmap-* (Android : icône, icône ronde, premier plan de l'icône adaptative), native/res/drawable* (écran de démarrage Android),
   marque/ios/ (icône et écran de lancement pour le portage iOS).
   Le dessin n'est jamais retouché : seuls changent la taille, le masque imposé par la plateforme (coins arrondis, cercle) et,
   pour l'icône adaptative d'Android, l'échelle du signe, pour qu'il tienne dans la zone sûre (cercle de 66 dp sur 108). */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), L = path.join(R, 'marque', 'logo'); const lire = f => fs.readFileSync(path.join(L, f), 'utf8');
const MARINE = '#0A1D2E';
const svgAppli = lire('norohe-icone-appli.svg'), svgPetite = lire('norohe-icone-petite.svg'), svgSigne = lire('norohe-signe-sur-fond-sombre.svg'), svgLogo = lire('norohe-logo-sur-fond-sombre.svg');
const interieur = s => s.slice(s.indexOf('>') + 1, s.lastIndexOf('</svg>'));
/* Signe (viewBox 0 0 100 100) : point d'encre le plus éloigné du centre, pour le caler dans la zone sûre */
const rects = [...svgSigne.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map(m => m.slice(1).map(Number));
const rMax = Math.max(...rects.flatMap(([x, y, w, h]) => [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([a, b]) => Math.hypot(a - 50, b - 50))));
const signe = (px, rayonUtile) => { const k = rayonUtile * px / rMax; return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${px} ${px}"><g transform="translate(${px / 2} ${px / 2}) scale(${k}) translate(-50 -50)">${interieur(svgSigne)}</g></svg>`; };
const taille = (svg, px) => svg.replace(/width="\d+" height="\d+"/, `width="${px}" height="${px}"`);
const J = [];   // [fichier, largeur, hauteur, html, fond transparent]
const img = (svg, style) => `<div style="width:100%;height:100%;overflow:hidden;${style || ''}">${svg}</div>`;
/* Page et manifeste */
for (const n of [512, 192, 180]) J.push([`www/icon-${n}.png`, n, n, img(taille(svgAppli, n)), false]);
for (const n of [48, 32, 16]) J.push([`www/icon-${n}.png`, n, n, img(taille(svgPetite, n)), false]);
/* Mac, Windows, Raspberry Pi : coins arrondis comme l'icône précédente (20 % du côté) */
J.push(['icone-512.png', 512, 512, img(taille(svgAppli, 512), 'border-radius:20%'), true]);
J.push(['pi/public/icon.png', 512, 512, img(taille(svgAppli, 512), 'border-radius:20%'), true]);
J.push(['pi/public/icon-512.png', 512, 512, img(taille(svgAppli, 512)), false]);
/* Android */
for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  const a = Math.round(48 * k), f = Math.round(108 * k);
  /* 48 px et moins : l'icône réduite de la charte (le N seul), le signe complet n'y est plus lisible */
  if (a <= 48) { J.push([`native/res/mipmap-${d}/ic_launcher.png`, a, a, img(taille(svgPetite, a), 'border-radius:18%'), true]); J.push([`native/res/mipmap-${d}/ic_launcher_round.png`, a, a, img(taille(svgPetite, a), 'border-radius:50%'), true]); }
  else { J.push([`native/res/mipmap-${d}/ic_launcher.png`, a, a, img(taille(svgAppli, a), 'border-radius:18%'), true]);
  J.push([`native/res/mipmap-${d}/ic_launcher_round.png`, a, a, img(`<svg xmlns="http://www.w3.org/2000/svg" width="${a}" height="${a}" viewBox="0 0 100 100"><defs><radialGradient id="g" cx="30%" cy="15%" r="120%"><stop offset="0" stop-color="#17456b"/><stop offset=".62" stop-color="${MARINE}"/></radialGradient></defs><rect width="100" height="100" fill="url(#g)"/><g transform="translate(50 50) scale(${(37 / rMax).toFixed(4)}) translate(-50 -50)">${interieur(svgSigne)}</g></svg>`, 'border-radius:50%'), true]); }
  /* premier plan de l'icône adaptative : fond transparent (le fond Marine est une couleur, voir scripts/patch-android.js) ; encre à moins de 29,5 % du côté du centre (zone sûre : 30,5 %) */
  J.push([`native/res/mipmap-${d}/ic_launcher_foreground.png`, f, f, img(signe(f, 0.295)), true]);
}
/* Écran de démarrage Android (noms du modèle Capacitor) : fond Marine uni, logo centré sur 46 % du petit côté (au moins 140 px), rien d'autre */
const demarrage = (w, h) => { const lw = Math.max(140, Math.round(Math.min(w, h) * 0.46)); return `<div style="width:100%;height:100%;background:${MARINE};display:grid;place-items:center">${svgLogo.replace(/width="\d+" height="\d+"/, `width="${lw}"`)}</div>`; };
J.push(['native/res/drawable/splash.png', 480, 320, demarrage(480, 320), false]);
for (const [d, w, h] of [['mdpi', 480, 320], ['hdpi', 800, 480], ['xhdpi', 1280, 720], ['xxhdpi', 1600, 960], ['xxxhdpi', 1920, 1280]]) { J.push([`native/res/drawable-land-${d}/splash.png`, w, h, demarrage(w, h), false]); J.push([`native/res/drawable-port-${d}/splash.png`, h, w, demarrage(h, w), false]); }
/* iOS (branche du portage iOS, pas encore dans next) : scripts/patch-ios.js y prend native/ios/assets/AppIcon-1024.png et splash-2732.png.
   Les deux images de marque sont déposées ici, dans marque/ios/, à copier là-bas sous les mêmes noms. AppIcon sans transparence, bord à bord (iOS arrondit lui-même). */
J.push(['marque/ios/AppIcon-1024.png', 1024, 1024, img(taille(svgAppli, 1024)), false]);
J.push(['marque/ios/splash-2732.png', 2732, 2732, demarrage(2732 * 0.42, 2732 * 0.42).replace('width:100%;height:100%', 'width:2732px;height:2732px'), false]);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await b.newPage();
  for (const [f, w, h, html, transp] of J) {
    await p.setViewportSize({ width: w, height: h }); await p.setContent(`<body style="margin:0;width:${w}px;height:${h}px;background:transparent">${html}</body>`);
    const out = path.join(R, f); fs.mkdirSync(path.dirname(out), { recursive: true }); await p.screenshot({ path: out, omitBackground: transp, clip: { x: 0, y: 0, width: w, height: h } });
  }
  await b.close(); console.log(J.length + ' fichiers écrits · rayon d’encre du signe ' + rMax.toFixed(1) + ' / 50');
})().catch(e => { console.error(e); process.exit(1); });
