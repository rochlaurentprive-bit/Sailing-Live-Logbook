'use strict';
/* Polaire « étendue » (lignes d'angle optimal de près / de portant remplies pour un seul vent, zéros ailleurs, valeurs en VMG) :
   les zéros sont des cases vides, jamais « 0 nœud » ; les optimums du fichier sont respectés ; aucune courbe ne plonge vers le centre. */
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs'), path = require('path');
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const c = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.join(__dirname, '..', 'www', 'index.html')); await p.waitForTimeout(2500);
  const txt = fs.readFileSync(path.join(__dirname, 'fixtures', 'polaire-etendue.csv'), 'utf8');
  const r = await p.evaluate(txt => {
    const P = parsePolar(txt, 't'), f = (w, a) => polarSpeed(P, w, a), o = { tws: P.tws, dup: P.twa.some((a, i) => i && a === P.twa[i - 1]), holes: [], grid: {}, vmg: {}, cur: polarCurves(P).map(c => [c.w, c.au, c.ad]) };
    for (const w of P.tws) for (let a = 50; a <= 150; a += 1) if (!(f(w, a) > 1)) o.holes.push([w, a]);
    for (const [w, a] of [[10, 52], [10, 90], [20, 135], [4, 150], [24, 120]]) o.grid[w + '@' + a] = +f(w, a).toFixed(2);
    for (const [w, a] of [[10, 41.6], [20, 39.7], [10, 148.1], [4, 140.3], [16, 175.8], [24, 178.2]]) o.vmg[w + '@' + a] = +(f(w, a) * Math.abs(Math.cos(a * Math.PI / 180))).toFixed(2);
    o.over = []; for (let j = 0; j < P.tws.length; j++) { const w = P.tws[j]; let mu = 0, md = 0; for (let a = 1; a < 90; a += .25) mu = Math.max(mu, f(w, a) * Math.cos(a * Math.PI / 180)); for (let a = 90.25; a <= 180; a += .25) md = Math.max(md, -f(w, a) * Math.cos(a * Math.PI / 180)); o.over.push([w, +mu.toFixed(2), +md.toFixed(2)]); }
    return o; }, txt);
  assert(!r.dup); ok('aucun angle en double');
  assert.strictEqual(r.holes.length, 0, JSON.stringify(r.holes.slice(0, 5))); ok('aucune vitesse nulle ou effondrée entre 50° et 150°, pour les 9 vents');
  assert.deepStrictEqual(r.grid, { '10@52': 6.11, '10@90': 6.95, '20@135': 8.66, '4@150': 2.6, '24@120': 9.45 }); ok('les valeurs du tableau régulier sont restituées exactement');
  assert.deepStrictEqual(r.vmg, { '10@41.6': 4.1, '20@39.7': 4.88, '10@148.1': 5.05, '4@140.3': 2.25, '16@175.8': 6.88, '24@178.2': 8.24 }); ok('lignes d\'angle optimal lues comme des VMG (vitesse = VMG / |cos angle|)');
  const fileUp = [1.98, 2.91, 3.59, 4.1, 4.49, 4.75, 4.87, 4.88, 4.74], fileDn = [2.25, 3.34, 4.27, 5.05, 5.76, 6.36, 6.88, 7.59, 8.24];
  r.over.forEach((x, j) => { assert(Math.abs(x[1] - fileUp[j]) <= 0.05 && Math.abs(x[2] - fileDn[j]) <= 0.05, JSON.stringify(x)); }); ok('meilleur VMG calculé = celui du fichier, au près et au portant (à 0,05 nd), pour les 9 vents');
  assert.deepStrictEqual(r.cur.map(x => x[1]), [47.1, 44.9, 42.9, 41.6, 40.6, 39.7, 39.4, 39.7, 41.2]); assert.deepStrictEqual(r.cur.map(x => x[2]), [140.3, 144.2, 147.3, 148.1, 155.9, 165.8, 175.8, 178.6, 178.2]); ok('repères de meilleur VMG placés aux angles du fichier');
  const plain = await p.evaluate(() => { const P = parsePolar('twa/tws;6;10;14\n0;0;0;0\n45;4;5;5.5\n90;5;6.5;7\n135;4.5;6;7\n180;3.5;5;6.2\n', 'x'); return [polarSpeed(P, 10, 90), polarSpeed(P, 10, 0), polarSpeed(P, 14, 180)]; });
  assert.deepStrictEqual(plain, [6.5, 0, 6.2]); ok('polaire classique inchangée (dont 0 nœud face au vent)');
  assert.strictEqual(errs.length, 0, errs[0]); ok('aucune erreur JS');
  await b.close(); console.log(n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC :', e.message); process.exit(1); });
