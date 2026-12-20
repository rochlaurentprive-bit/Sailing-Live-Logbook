'use strict';
// Test « Polaires apprises » : unitaire (accumulation, centile, filtres) puis Playwright (affichage, actions, démo)
const assert = require('assert'), fs = require('fs'), path = require('path'), http = require('http');
const WWW = path.join(__dirname, '..', 'www'), html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const pause = ms => new Promise(r => setTimeout(r, ms));
const src = html.split('/*PLRN-CORE-BEGIN*/')[1].split('/*PLRN-CORE-END*/')[0];
const C = new Function(src + '\nreturn PLRN_CORE;')();
// points synthétiques : un point toutes les 10 s, route stable
const mk = (n, f) => Array.from({ length: n }, (_, i) => Object.assign({ t: 1e6 + i * 10000, cog: 90, tws: 10, twa: -90, stw: 6, sog: 5.5 }, f(i)));
let ok = 0; const t = (nom, fn) => { fn(); ok++; console.log('  ✓ ' + nom); };
t('accumulation dans la bonne case + centile 90', () => {
  const S = C.newState(), pts = mk(200, i => ({ stw: 5 + (i % 100) / 100 }));   // vitesses uniformes 5,00 .. 5,99
  const add = C.ingest(S, pts, 'a');
  assert.strictEqual(add, 199);   // le 1er point n'a pas de voisin dans sa fenêtre (« sparse »)
  const c = S.cells['3,6'];       // TWS 10 -> (10-4)/2 = 3 ; TWA 90 -> (90-30)/10 = 6
  assert(c && c.n === 199, 'case 3,6');
  const q = C.quant(c, .9); assert(Math.abs(q - 5.9) < .15, 'q90=' + q);
  assert.strictEqual(S.src.stw, 199); assert.strictEqual(S.src.sog, 0);
});
t('robuste à une valeur aberrante', () => {
  const S = C.newState(), pts = mk(101, i => ({ stw: i === 50 ? 30 : 5 + (i % 10) / 10 }));
  C.ingest(S, pts, 'a'); const q = C.quant(S.cells['3,6'], .9); assert(q < 6.2, 'q90=' + q);
});
t('TWA bâbord et tribord repliés', () => {
  const S = C.newState(); C.ingest(S, mk(20, () => ({ twa: -90 })), 'a'); C.ingest(S, mk(20, () => ({ twa: 90 })), 'b'); assert.strictEqual(S.cells['3,6'].n, 38);
});
t('filigrane : pas de double comptage', () => {
  const S = C.newState(), pts = mk(30, () => ({})); const a = C.ingest(S, pts, 'a'), b = C.ingest(S, pts, 'a'); assert(a > 0 && b === 0);
  const more = pts.concat(mk(10, () => ({})).map((p, i) => Object.assign(p, { t: pts[29].t + (i + 1) * 10000 }))); assert.strictEqual(C.ingest(S, more, 'a'), 10);
});
t('filtre moteur (régime, y compris dans la fenêtre)', () => {
  const S = C.newState(); assert.strictEqual(C.ingest(S, mk(40, () => ({ rpm: 1800 })), 'a'), 0); assert(S.rej.motor >= 39);
  const S2 = C.newState(), p = mk(40, () => ({})); p[10].rpm = 2000; C.ingest(S2, p, 'a'); assert(S2.rej.motor >= 3 && S2.ns > 20);
  const S3 = C.newState(); assert(C.ingest(S3, mk(40, () => ({ rpm: 0 })), 'a') > 30);   // moteur à l'arrêt : accepté
});
t('filtre vitesse < 1 nœud', () => { const S = C.newState(); assert.strictEqual(C.ingest(S, mk(30, () => ({ stw: .6 })), 'a'), 0); assert(S.rej.slow); });
t('filtre manœuvre (cap puis angle du vent)', () => {
  const S = C.newState(); C.ingest(S, mk(60, i => ({ cog: 90 + (i % 2 ? 40 : 0) })), 'a'); assert.strictEqual(S.ns, 0); assert(S.rej.maneuver);
  const S2 = C.newState(); C.ingest(S2, mk(60, i => ({ twa: i % 2 ? -60 : -95 })), 'a'); assert.strictEqual(S2.ns, 0);
  const S3 = C.newState(); C.ingest(S3, mk(60, i => ({ twa: -90 + (i % 2 ? 4 : 0), cog: 90 + (i % 2 ? 3 : 0) })), 'a'); assert(S3.ns > 50);   // petites variations : accepté
});
t('filtre vent instable', () => { const S = C.newState(); C.ingest(S, mk(60, i => ({ tws: i % 2 ? 6 : 16 })), 'a'); assert.strictEqual(S.ns, 0); assert(S.rej.wind); });
t('vitesse fond en secours quand pas de vitesse surface', () => {
  const S = C.newState(); C.ingest(S, mk(30, () => ({ stw: null, sog: 5.5 })), 'a'); assert(S.src.sog > 20 && S.src.stw === 0);
  const q = C.quant(S.cells['3,6'], .9); assert(Math.abs(q - 5.5) < .2);
});
t('données anciennes, hors plage, points trop espacés', () => {
  const S = C.newState(); C.ingest(S, mk(30, () => ({})), 'a', { now: 1e6 + 1e7, maxAge: 120000 }); assert.strictEqual(S.ns, 0); assert(S.rej.old);
  const S2 = C.newState(); C.ingest(S2, mk(30, () => ({ twa: 10 })), 'a'); assert.strictEqual(S2.ns, 0); assert(S2.rej.range);
  const S3 = C.newState(); C.ingest(S3, mk(30, (i) => ({ t: 1e6 + i * 60000 })), 'a'); assert.strictEqual(S3.ns, 0); assert(S3.rej.sparse);
});
console.log(ok + ' tests unitaires réussis');

(async () => {
  const { chromium } = require('playwright');
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
  await c.addInitScript(() => { localStorage.setItem('ackResp', '1'); if (!localStorage.getItem('cfg')) localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 5, lang: 'fr' })); });
  const P = await c.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message)); P.on('dialog', d => d.accept());
  await P.goto(U); await pause(2500);
  // apprentissage injecté : 3 vents × angles, ~80 échantillons par case
  await P.evaluate(() => {
    const core = POLAR_LEARN._.core, S = core.newState();
    [[8, 0.8], [10, 0.95], [14, 1.05]].forEach(([w, k]) => [40, 52, 60, 75, 90, 110, 135, 150, 170].forEach((a, ai) => {
      const base = k * 6 * [.62, .8, .88, .95, 1, 1.03, 1.02, .93, .86][ai];
      const pts = Array.from({ length: 90 }, (_, i) => ({ t: 1.7e12 + (ai * 1000 + w * 90 + i) * 10000, cog: 90, tws: w, twa: a, stw: base + ((i * 37) % 100) / 100 - .5, sog: base }));
      core.ingest(S, pts, 'syn-' + w + '-' + a);
    }));
    POLAR_LEARN._.setState(S);
  });
  const st = await P.evaluate(() => POLAR_LEARN._.stats()); console.log('couverture', st); assert(st.filled >= 25 && st.ok >= 25);
  await P.evaluate(() => { go('set'); const d = document.querySelector('#polCard'); d.open = true; d.dispatchEvent(new Event('toggle')); document.querySelector('#plrn').scrollIntoView(); });
  await pause(500);
  assert(await P.evaluate(() => !!document.querySelector('#plrChart')), 'graphique');
  assert(await P.evaluate(() => document.querySelectorAll('#plrTbl tbody tr').length) === 16, 'tableau');
  assert(/cases remplies/.test(await P.evaluate(() => document.querySelector('#plrn').textContent)), 'couverture');
  assert(await P.evaluate(() => !/aucun apprentissage|nothing is learned/i.test(document.querySelector('#plrn').textContent)), 'pas de mention « aucun apprentissage » à côté d\'une polaire apprise');
  await P.screenshot({ path: '/tmp/polar-set.png' });
  await P.evaluate(() => document.querySelector('#plrChart').scrollIntoView()); await pause(200); await P.screenshot({ path: '/tmp/polar-chart.png' });
  // changement de vent et de seuil
  await P.selectOption('#plrWs', '3'); await pause(200); assert.strictEqual(await P.evaluate(() => document.querySelectorAll('#plrChart circle[fill="var(--acc)"]').length), 10);   // 9 cases + pastille de légende
  await P.fill('#plrThr', '200'); await P.dispatchEvent('#plrThr', 'change'); await pause(200);
  assert.strictEqual(await P.evaluate(() => document.querySelectorAll('#plrChart circle[fill="var(--acc)"]').length), 1); assert.strictEqual(await P.evaluate(() => cfg.plThr), 200);
  await P.fill('#plrThr', '30'); await P.dispatchEvent('#plrThr', 'change'); await pause(200);
  // export CSV : relisible par l'import de polaire existant
  const csv = await P.evaluate(() => POLAR_LEARN._.csv()); const rt = await P.evaluate(t => { const p = parsePolar(t, 'x'); return [p.tws.length, p.twa.length, polarSpeed(p, 10, 90)]; }, csv);
  console.log('CSV relu', rt); assert(rt[0] === 14 && rt[1] >= 16 && rt[2] > 4 && rt[2] < 8);
  const dl = P.waitForEvent('download'); await P.click('#plrExp'); const d = await dl; assert(/polaire-apprise\.csv/.test(d.suggestedFilename()));
  // utiliser la polaire apprise + retour arrière
  const before = await P.evaluate(() => JSON.stringify(USER_POLAR));
  await P.click('#plrUse'); await pause(300);
  assert(await P.evaluate(() => USER_POLAR && /apprise/.test(USER_POLAR.name) && cfg.polarPerf === 100 && !!localStorage.getItem('polarPrev')));
  assert(!(await P.evaluate(() => document.querySelector('#plrRev').classList.contains('hide'))));
  await P.click('#plrRev'); await pause(300); assert.strictEqual(await P.evaluate(() => JSON.stringify(USER_POLAR)), before); assert(await P.evaluate(() => !localStorage.getItem('polarPrev')));
  // rendement en direct (démo : rien n'est appris, mais la carte et la valeur s'affichent)
  const ns0 = await P.evaluate(() => POLAR_LEARN._.S().ns);
  await P.evaluate(() => { go('live'); startTrip(); }); await pause(4500);
  const live = await P.evaluate(() => ({ show: !document.querySelector('#plLive').classList.contains('hide'), txt: document.querySelector('#plLive').textContent, pct: POLAR_LEARN.pct(), tgt: POLAR_LEARN.target(), keys: Object.keys(DASH.KEYS).filter(k => /^pl/.test(k)) }));
  console.log('direct', JSON.stringify(live)); assert(live.show && live.keys.join() === 'plPct,plTgt');
  assert(live.pct === null || typeof live.pct === 'number'); assert(live.tgt === null || live.tgt > 0);
  assert.strictEqual(await P.evaluate(() => POLAR_LEARN._.S().ns), ns0, 'aucun apprentissage en démo');
  await P.screenshot({ path: '/tmp/polar-live.png' });
  const pc = await P.evaluate(() => { const o = POLAR_LEARN; D.rpm = 0; D.tws = 12; D.twa = -90; D.stw = 5; ['rpm', 'tws', 'twa', 'stw'].forEach(k => T[k] = NOW()); return [o.pct(), o.target(), polarSpeed(USER_POLAR || { tws: [0], twa: [0], bs: [[0]] }, 12, 90)]; });
  console.log('pct injecté', pc); assert(pc[0] > 30 && pc[0] < 200 && Math.abs(pc[0] - Math.round(500 / pc[1])) <= 1);
  await P.click('#plLx'); assert(await P.evaluate(() => document.querySelector('#plLive').classList.contains('hide'))); assert.strictEqual(await P.evaluate(() => cfg.plLive), false);
  // effacer
  await P.evaluate(() => { go('set'); }); await P.click('#plrClr'); await pause(200); assert.strictEqual(await P.evaluate(() => POLAR_LEARN._.S().ns), 0);
  // appli hors démo : le trajet réel alimente l'apprentissage
  await P.evaluate(() => { cfg.src = 'ydwg'; cur.demo = false; cur.points = []; for (let i = 0; i < 40; i++) cur.points.push({ t: 1.8e12 + i * 10000, cog: 100, tws: 12, twa: 70, stw: 6.2, sog: 6, rpm: null }); });
  await pause(3500); const ns = await P.evaluate(() => POLAR_LEARN._.S().ns); console.log('apprentissage direct (hors démo)', ns); assert(ns > 30);
  console.log('erreurs JS :', errs); assert.strictEqual(errs.length, 0);
  await b.close(); srv.close(); console.log('Playwright : tous les contrôles réussis');
})().catch(e => { console.error('ÉCHEC', e); process.exit(1); });
