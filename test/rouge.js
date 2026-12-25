'use strict';
/* Veille rouge : aucune surface claire. Le thème rouge sert à garder la vision de nuit ; une plage blanche, grise, bleue ou verte la détruit.
   Le contrôle se fait sur l'image réellement affichée (capture d'écran, pixel par pixel), pas sur les styles : il voit aussi les canvas, les dégradés et les images.
   Pixel « clair hors rouge » : vert ou bleu au-dessus de 90 sans que le rouge domine nettement (R < 1,6 × max(V, B)). Le texte rouge clair du thème (#FF7A6A) n'en fait donc pas partie.
   Surface : pavés de 8 × 8 px dont 60 % au moins des pixels sont clairs, regroupés par voisinage ; échec dès qu'un groupe dépasse 400 px².
   ROUGE_WWW : rejouer sur une autre version (comparaison avec la branche principale) ; ROUGE_LISTE=1 : lister sans échouer. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.ROUGE_WWW || path.join(__dirname, '..', 'www'), LISTE = !!process.env.ROUGE_LISTE; const pause = ms => new Promise(r => setTimeout(r, ms));
/* Surfaces claires déjà présentes avant ce contrôle (relevées sur la branche principale), tolérées ici pour que le test garde tout nouvel écart ; à corriger à part.
   Chaque entrée : [écran (expression régulière), zone en fractions de l'écran x0, y0, x1, y1, motif]. */
const CONNUES = [   // relevé du 25/12/2026 sur origin/next 40.3-t ; aucune ne vient des polices ni du logo
  [/direct cadran 4$/, .2, .4, .8, .8, 'roulis et tangage : coque du voilier 3D, gris clair'],
  [/direct cadran 5$/, .2, .4, .8, .8, 'bateau 3D et météo : coque du voilier 3D, claire'],
  [/énergie$/, 0, .2, 1, 1, 'schéma d’énergie : barre de production rose clair, batterie verte, pictogrammes gris-bleu et violets'],
  [/direct cadran 6$/, .2, .4, .8, .9, 'profondeur : tracé blanc de la sonde et son point'],
  [/classic 390 plus$/, .6, .4, .9, .56, 'feuille « Plus » : pictogramme clair'],
  [/1280 réglages/, .6, .6, .75, .8, 'bouton d’une bascule, presque blanc'],
  [/1280 météo$/, .8, .75, .95, .9, 'pastille bleue de la prévision'],
];
const SEUIL = 400;
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const outil = await (await b.newContext()).newPage(); await outil.setContent('<canvas id="c"></canvas>');
  /* Analyse d'une capture dans une page à part : renvoie les groupes de pavés clairs */
  const analyse = async png => outil.evaluate(async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.getElementById('c'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height).data, P = 8, gw = Math.floor(im.width / P), gh = Math.floor(im.height / P), cl = new Uint8Array(gw * gh), col = [];
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let n = 0, sr = 0, sg = 0, sb = 0; for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) { const o = ((y * P + j) * im.width + x * P + i) * 4, r = d[o], v = d[o + 1], bl = d[o + 2], m = Math.max(v, bl); if (m > 90 && r < 1.6 * m) { n++; sr += r; sg += v; sb += bl; } } if (n >= P * P * .6) { cl[y * gw + x] = 1; col[y * gw + x] = [Math.round(sr / n), Math.round(sg / n), Math.round(sb / n)]; } }
    const vu = new Uint8Array(gw * gh), out = [];
    for (let s = 0; s < gw * gh; s++) { if (!cl[s] || vu[s]) continue; const pile = [s]; vu[s] = 1; let n = 0, x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0, c0 = col[s]; while (pile.length) { const k = pile.pop(), x = k % gw, y = (k - x) / gw; n++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue; const q = Y * gw + X; if (cl[q] && !vu[q]) { vu[q] = 1; pile.push(q); } } } out.push({ aire: n * P * P, x: x0 * P, y: y0 * P, w: (x1 - x0 + 1) * P, h: (y1 - y0 + 1) * P, rgb: c0.join(','), W: im.width, H: im.height }); }
    return out.sort((a, b) => b.aire - a.aire); }, png.toString('base64'));
  const cadran = n => [() => { go('live'); const s = document.querySelector('#dashBar button[data-id=std]'); if (s) s.click(); }, n => { const d = document.querySelectorAll('#dialDots button')[n]; if (d) d.click(); window.scrollTo(0, 0); }, n];
  const ECRANS = [
    ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(n => ['direct cadran ' + (n + 1), ...cadran(n)]),
    ['direct tuiles', () => { go('live'); const s = document.querySelector('#dashBar button[data-id=std]'); if (s) s.click(); }, () => { const d = document.querySelectorAll('#dialDots button')[0]; if (d) d.click(); const b = document.getElementById('lvDown'); if (b && b.offsetParent) b.click(); const t = document.querySelector('#v-live .tile'); if (t) t.scrollIntoView({ block: 'start' }); }],
    ['direct moteur', () => { const u = document.getElementById('lvUp'); if (u && u.offsetParent) u.click(); go('live'); const s = document.querySelector('#dashBar button[data-id=moteur]'); if (s) s.click(); window.scrollTo(0, 0); }],
    ['carte', () => { const s = document.querySelector('#dashBar button[data-id=std]'); if (s) s.click(); go('map'); }],
    ['logbook', () => go('trips')], ['énergie', () => go('energy')],
    ['plus', () => { go('live'); const m = document.getElementById('navMore'); if (m && m.offsetParent) m.click(); }, null, null, () => { if (document.documentElement.classList.contains('lk-more')) document.getElementById('navMore').click(); }],
    ['réglages', () => go('set')], ['réglages (bas)', () => { go('set'); document.getElementById('appVer').scrollIntoView({ block: 'end' }); }],
    ['aide', () => openHelp('help')], ['pense-bête vent', () => openHelp('ref', 'wind')],
    ['fiche du pense-bête', () => { openHelp('ref', 'light'); }, () => { const o = document.querySelector('#helpBody [data-pbo]'); if (o) o.click(); }, null, () => { const x = document.querySelector('.pbf.on .pbx'); if (x) x.click(); }],
    ['pilote', () => go('pilot')], ['climat', () => go('climat')], ['météo', () => go('wx')],
  ];
  let total = 0; const trouves = [];
  for (const [look, width, height] of [['relief', 390, 844], ['classic', 390, 844], ['relief', 1280, 800]]) {
    const c = await b.newContext({ viewport: { width, height }, serviceWorkers: 'block' }); await c.route('**/*', r => r.request().url().startsWith(U) ? r.continue() : r.abort());
    await c.addInitScript(look => { if (!localStorage.getItem('cfg')) { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 20, lang: 'fr', look })); localStorage.setItem('theme', 'red'); } localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, look);
    const P = await c.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message)); await P.goto(U); await pause(2600);
    assert.strictEqual(await P.evaluate(() => document.documentElement.dataset.theme), 'red');
    for (const [nom, f, f2, a, apres] of ECRANS) {
      await P.evaluate(f); await pause(350); if (f2) { await P.evaluate(f2, a); } await pause(1500);   // le ruban de cap ne relit les couleurs du thème qu'une fois par seconde
      const gr = (await analyse(await P.screenshot())).filter(g => g.aire >= SEUIL); total++;
      for (const g of gr) { const cx = (g.x + g.w / 2) / g.W, cy = (g.y + g.h / 2) / g.H; const connu = CONNUES.find(k => k[0].test(look + ' ' + width + ' ' + nom) && cx >= k[1] && cy >= k[2] && cx <= k[3] && cy <= k[4]); trouves.push({ ou: look + ' ' + width + ' px · ' + nom, g, connu: connu ? connu[5] : null }); }
      if (apres) { await P.evaluate(apres); await pause(250); }
    }
    assert.strictEqual(errs.length, 0, errs.join('|')); await c.close();
  }
  const neufs = trouves.filter(t => !t.connu);
  for (const t of trouves) console.log((t.connu ? '  (connue) ' : '  CLAIRE   ') + t.ou + ' : ' + t.g.aire + ' px², zone ' + t.g.x + ',' + t.g.y + ' ' + t.g.w + '×' + t.g.h + ', couleur moyenne rgb(' + t.g.rgb + ')' + (t.connu ? ' · ' + t.connu : ''));
  console.log(total + ' écrans contrôlés en veille rouge (relief et classique à 390 px, relief à 1280 px) · ' + neufs.length + ' surface(s) claire(s) nouvelle(s), ' + (trouves.length - neufs.length) + ' connue(s)');
  await b.close(); srv.close();
  if (!LISTE) assert.strictEqual(neufs.length, 0, 'surface claire en veille rouge : ' + neufs.slice(0, 5).map(t => t.ou + ' (' + t.g.aire + ' px²)').join(' ; '));
  console.log('OK rouge');
})().catch(e => { console.error(e); process.exit(1); });
