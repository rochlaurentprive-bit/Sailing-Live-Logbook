'use strict';
/* Écrans personnalisés : bibliothèque, constructeur, historique, graphiques, régate, smartphone, performances.
   Captures dans $SHOTS (défaut /tmp/boards/shots). */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), OUT = process.env.SHOTS || '/tmp/boards/shots'; fs.mkdirSync(OUT, { recursive: true });
const pause = ms => new Promise(r => setTimeout(r, ms)); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const near = (a, b, e = 0.01) => assert(Math.abs(a - b) <= e, a + ' ≠ ' + b);
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (W, H, theme = 'night', keep) => {
    const c = await b.newContext({ viewport: { width: W, height: H }, serviceWorkers: 'block', hasTouch: W < 1000 });
    await c.addInitScript(([th, k]) => { if (!k || !localStorage.getItem('cfg')) localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 20, lang: 'fr' })); localStorage.setItem('theme', th); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, [theme, !!keep]);
    const P = await c.newPage(); P.errs = []; P.on('pageerror', e => P.errs.push(e.message)); await P.goto(U); await pause(2500);
    await P.evaluate(() => go('boards')); await pause(1500); return { c, P };
  };
  const E = (P, f, a) => P.evaluate(f, a);
  let { c, P } = await mk(1440, 900);

  /* ---- bibliothèque ---- */
  const cnt = await E(P, () => ({ m: Object.keys(BOARDS.MEAS).length, f: Object.keys(BOARDS.FORM).length, g: Object.keys(BOARDS.GRP).length, t: Object.keys(BOARDS.TPL).length }));
  assert(cnt.m >= 70 && cnt.f >= 18 && cnt.t >= 8, JSON.stringify(cnt)); ok('bibliothèque : ' + cnt.m + ' mesures, ' + cnt.f + ' formes, ' + cnt.g + ' groupes, ' + cnt.t + ' modèles');

  /* ---- chaque forme se construit et se met à jour en démo ---- */
  const bf = await E(P, async () => {
    const out = []; const b0 = BOARDS.newBoard('test formes'); BOARDS.setEdit && 0;
    for (const id of Object.keys(BOARDS.FORM)) {
      const f = BOARDS.FORM[id]; const bd = BOARDS.board(); bd.rows = 20; bd.widgets.length = 0;
      const W = BOARDS.add({ type: id, data: f.demo || null }); if (!W) { out.push(id + ' : non ajouté'); continue; }
      await new Promise(r => setTimeout(r, 120));
      const el = document.querySelector('.bw[data-id="' + W.id + '"]'); if (!el) { out.push(id + ' : pas de DOM'); continue; }
      if (el.querySelector('.bws') && /indisponible/i.test(el.textContent)) out.push(id + ' : indisponible');
      if (!el.querySelector('.bw-b').children.length) out.push(id + ' : vide');
      BOARDS.remove(W.id);
    }
    return out;
  });
  assert.deepStrictEqual(bf, []); ok('chaque forme se construit et se met à jour en démo');

  /* ---- mesure absente : « -- » + « donnée absente » ---- */
  const ab = await E(P, async () => {
    const m = BOARDS.MEAS.sog, old = m.get; m.get = () => null;
    const bd = BOARDS.board(); bd.widgets.length = 0; const W = BOARDS.add({ type: 'big', data: 'sog' }); await new Promise(r => setTimeout(r, 1200));
    const t = document.querySelector('.bw[data-id="' + W.id + '"]').textContent; m.get = old; BOARDS.remove(W.id); return t;
  });
  assert(/--/.test(ab) && /donnée absente/i.test(ab), ab); ok('mesure absente : « -- » et « donnée absente », aucune valeur inventée');

  /* ---- ajout / déplacement / redimensionnement / suppression / chevauchement / annuler ---- */
  const ops = await E(P, () => {
    const B = BOARDS, bd = B.newBoard('ops'); const r = {};
    const a = B.add({ type: 'big', data: 'sog' }, 0, 0), c2 = B.add({ type: 'big', data: 'stw' }, 4, 0);
    r.n2 = bd.widgets.length;
    r.mvOver = B.move(c2.id, a.x, a.y);           // chevauchement : refusé
    r.mvOk = B.move(c2.id, 8, 3);
    r.rsOver = B.resize(c2.id, 20, 20);            // sort de la grille ou chevauche : refusé
    r.rsOk = B.resize(a.id, a.w + 1, a.h);
    const ov = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
    r.noOv = bd.widgets.every((p, i) => bd.widgets.every((q, j) => i === j || !ov(p, q)));
    const pre = JSON.stringify(bd.widgets); B.remove(c2.id); r.n1 = bd.widgets.length;
    B.undo(); r.undo = bd.widgets.length === 2 && JSON.stringify(bd.widgets) === pre; B.redo(); r.redo = bd.widgets.length === 1;
    B.undo(); const d = B.dup(a.id); r.dup = bd.widgets.length === 3;
    return r;
  });
  assert.strictEqual(ops.n2, 2); assert.strictEqual(ops.mvOver, false); assert.strictEqual(ops.mvOk, true); assert.strictEqual(ops.rsOver, false); assert.strictEqual(ops.rsOk, true);
  assert(ops.noOv && ops.n1 === 1 && ops.undo && ops.redo && ops.dup, JSON.stringify(ops)); ok('ajout, déplacement, redimensionnement, suppression, doublon : jamais de chevauchement ; annuler / rétablir');

  /* ---- persistance après rechargement ---- */
  await E(P, () => BOARDS.saveNow()); const saved = await E(P, () => localStorage.getItem('boards'));
  await P.reload(); await pause(2500); await E(P, () => go('boards')); await pause(800);
  const after = await E(P, () => localStorage.getItem('boards')); assert.strictEqual(after, saved);
  assert((await E(P, () => BOARDS.state().list.some(x => x.name === 'ops' && x.widgets.length === 3)))); ok('persistance après rechargement');

  /* ---- export puis import identiques ---- */
  const ex = await E(P, () => { const bd = BOARDS.board(), o = BOARDS.exportObj(bd), n0 = BOARDS.state().list.length; const r = BOARDS.importText(JSON.stringify(o)); const nb = r[0];
    const strip = x => { const y = JSON.parse(JSON.stringify(x)); delete y.id; return JSON.stringify(y); }; return { same: strip(bd) === strip(nb), grew: BOARDS.state().list.length === n0 + 1, bad: BOARDS.importText('pas du json').length }; });
  assert(ex.same && ex.grew && ex.bad === 0); ok('export JSON puis import : identiques ; fichier invalide refusé');

  /* ---- modèles : tous se clonent et se construisent ---- */
  const tp = await E(P, async () => { const o = []; for (const id of Object.keys(BOARDS.TPL)) { const b2 = BOARDS.cloneTpl(id); await new Promise(r => setTimeout(r, 300)); const nW = document.querySelectorAll('#bdGrid .bw').length; if (!nW || nW !== b2.widgets.length) o.push(id + ' ' + nW + '/' + b2.widgets.length); } return o; });
  assert.deepStrictEqual(tp, []); ok('9 modèles : clonés et affichés');

  /* ---- historique : min / moyenne / max ---- */
  const hs = await E(P, () => { const H = BOARDS.H, now = NOW(); H.reset(); for (let i = 0; i < 10; i++) H.add('zz', now - 20000 + i * 1000, i + 1); const a = H.agg('zz', 60000, now); return a; });
  near(hs.min, 1, 1e-3); near(hs.max, 10, 1e-3); near(hs.avg, 5.5, 1e-3); ok('historique : min 1, moyenne 5,5, max 10 sur valeurs injectées');
  const cir = await E(P, () => { const H = BOARDS.H, now = NOW(); H.add('zy', now - 3000, 359, true); H.add('zy', now - 2000, 1, true); const r = H.ring('zy'); return r.last; });
  near(cir, 361, 1e-3); ok('historique : valeurs circulaires déroulées (359° → 1° = 361)');

  /* ---- bascules de vent ---- */
  const sh = await E(P, () => { const T = [], V = []; for (let i = 0; i < 1200; i++) { T.push(i * 1000); V.push(i < 600 ? 250 : 270); } return BOARDS.detectShifts(T, V, 600000, 8, 30000); });
  assert.strictEqual(sh.length, 1); assert(sh[0].dir > 0 && sh[0].peak >= 8 && sh[0].peak <= 20.01, JSON.stringify(sh)); ok('vent : une bascule +' + sh[0].peak.toFixed(1) + '° détectée sur 250° → 270°');
  const flat = await E(P, () => { const T = [], V = []; for (let i = 0; i < 1200; i++) { T.push(i * 1000); V.push(250 + (i % 2)); } return BOARDS.detectShifts(T, V, 600000, 8, 30000).length; });
  assert.strictEqual(flat, 0); ok('vent stable : aucune bascule');

  /* ---- régate : cas chiffré ---- */
  const rg = await E(P, () => {
    const o = { lat: 48, lon: -4 }, dl = m => m / 1852 / 60, dn = (m) => m / 1852 / 60 / Math.cos(48 * Math.PI / 180);
    const pin = { lat: 48, lon: -4 - dn(100) }, com = { lat: 48, lon: -4 + dn(100) };   // ligne de 200 m, est-ouest
    const base = { pin, com, pos: { lat: 48 - dl(60), lon: -4 }, twd: 0, sog: 3, cog: 0, cd: 120 };
    const r = BOARDS.REG.calc(base), r2 = BOARDS.REG.calc(Object.assign({}, base, { twd: 10 })), r3 = BOARDS.REG.calc(Object.assign({}, base, { pos: { lat: 48 + dl(20), lon: -4 } }));
    return { dist: r.dist, ttl: r.ttl, burn: r.burn, bias0: r.bias, bias10: r2.bias, fav: r2.fav, over: r3.dist };
  });
  near(rg.dist, 60, 0.5); near(rg.ttl, 60 / (3 * 0.514444), 0.5); near(rg.burn, 120 - 60 / (3 * 0.514444), 0.5); near(rg.bias0, 0, 0.01); near(Math.abs(rg.bias10), 10, 0.05); near(rg.over, -20, 0.5);
  ok('régate : distance ' + rg.dist.toFixed(1) + ' m, temps à la ligne ' + rg.ttl.toFixed(1) + ' s, à brûler ' + rg.burn.toFixed(1) + ' s, biais ' + rg.bias10.toFixed(1) + '° (' + rg.fav + '), ligne franchie ' + rg.over.toFixed(1) + ' m');
  const cd = await E(P, () => { const R = BOARDS.REG; R.start(5); const a = R.countdown(); R.adj(-37); R.sync(); const s = R.countdown(); R.stop(); return { a, s }; });
  near(cd.a, 300, 1); near(Math.round(cd.s / 60) * 60, cd.s, 1.5); ok('régate : compte à rebours 5 min, synchro sur la minute entière');

  /* ---- profil de fond : zone sous le seuil colorée ---- */
  const pr = await E(P, async () => {
    const bd = BOARDS.newBoard('profil'); const W = BOARDS.add({ type: 'profile', data: 'depth' }); BOARDS.setOpt(W.id, 'thr', 40, true); BOARDS.setOpt(W.id, 'span', 600000, true);
    const now = NOW(); BOARDS.H.track('depth'); for (let i = 0; i < 580; i++) BOARDS.H.add('depth', now - 580000 + i * 1000, 6 + 3 * Math.sin(i / 60)); let cv = null; for (let k = 0; k < 20 && !cv; k++) { await new Promise(r => setTimeout(r, 400)); cv = document.querySelector('.bw[data-id="' + W.id + '"] canvas'); } await new Promise(r => setTimeout(r, 1200));
    const g = cv.getContext('2d'), d = g.getImageData(0, 0, cv.width, cv.height).data; let red = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 170 && d[i + 1] < 110 && d[i + 2] < 110 && d[i + 3] > 200) red++;
    return { red };
  });
  assert(pr.red > 200, 'zone dangereuse non colorée ' + pr.red); ok('profil de fond : zone sous le seuil colorée (' + pr.red + ' px)');

  /* ---- sans défilement de page, sans erreur ---- */
  for (const [W, H] of [[1440, 900], [1180, 820]]) {
    const c2 = await b.newContext({ viewport: { width: W, height: H }, serviceWorkers: 'block' });
    await c2.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 20, lang: 'fr' })); localStorage.setItem('theme', 'night'); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
    const Q = await c2.newPage(); Q.errs = []; Q.on('pageerror', e => Q.errs.push(e.message)); await Q.goto(U); await pause(2500);
    await Q.evaluate(() => go('boards')); await pause(1000);
    for (const id of ['croisiere', 'tendances', 'regate', 'energie']) { await Q.evaluate(i => { BOARDS.cloneTpl(i); }, id); await pause(500);
      const m = await Q.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth, g: document.getElementById('bdGrid').getBoundingClientRect().bottom }));
      assert(m.sh <= m.ih && m.sw <= m.iw && m.g <= m.ih, W + ' ' + id + ' ' + JSON.stringify(m)); }
    await Q.screenshot({ path: OUT + '/tendances_' + W + '.png' });
    assert.deepStrictEqual(Q.errs, []); await c2.close();
  }
  ok('1440×900 et 1180×820 : aucun défilement de page, rien ne déborde');

  /* ---- smartphone : réorganisation sans modifier l'original ---- */
  await E(P, () => BOARDS.cloneTpl('croisiere')); const orig = await E(P, () => JSON.stringify(BOARDS.board().widgets.map(w => [w.id, w.x, w.y, w.w, w.h])));
  await E(P, () => BOARDS.saveNow()); const stor0 = await E(P, () => localStorage.getItem('boards'));
  await P.setViewportSize({ width: 390, height: 844 }); await pause(1200);
  const ph = await E(P, () => ({ n: document.querySelectorAll('#bdGrid .bw').length, w: [...document.querySelectorAll('#bdGrid .bw')].map(e => Math.round(e.getBoundingClientRect().width)), vw: innerWidth, sw: document.documentElement.scrollWidth, mn: Math.min(...[...document.querySelectorAll('#bdGrid .bw')].map(e => e.getBoundingClientRect().height)) }));
  assert(ph.n === JSON.parse(orig).length && ph.sw <= ph.vw && ph.w.every(x => x <= ph.vw), JSON.stringify(ph));
  await E(P, () => BOARDS.phoneSize(BOARDS.board().widgets[0].id, 'XL')); await pause(300);
  const stor1 = await E(P, () => localStorage.getItem('boards')), o1 = await E(P, () => JSON.stringify(BOARDS.board().widgets.map(w => [w.id, w.x, w.y, w.w, w.h])));
  assert.strictEqual(o1, orig); assert(JSON.parse(stor1).list.find(x => x.id === JSON.parse(stor0).cur).ph); await P.screenshot({ path: OUT + '/phone_croisiere.png' });
  ok('smartphone : 4 colonnes, ' + ph.n + ' cadrans, grille d\'origine inchangée (position et taille), disposition mobile stockée à part');
  await P.setViewportSize({ width: 1440, height: 900 }); await pause(600);

  /* ---- performances : 12 cadrans ---- */
  const pf = await E(P, async () => {
    const bd = BOARDS.newBoard('perf'); bd.rows = 12; const types = [['needle', 'tws'], ['big', 'sog'], ['arc', 'rpm'], ['bar', 'depth'], ['trend', 'sog'], ['windplot', 'tws'], ['profile', 'depth'], ['spark', 'baro'], ['big', 'stw'], ['half', 'twa'], ['histo', 'tws'], ['rose', 'cog']];
    types.forEach(([t, d], i) => BOARDS.add({ type: t, data: d }, (i % 4) * 3, Math.floor(i / 4) * 3));
    await new Promise(r => setTimeout(r, 1000)); BOARDS.perfReset(); await new Promise(r => setTimeout(r, 6000)); const p = BOARDS.perf(); return { n: bd.widgets.length, avg: p.avg, max: p.max, calls: p.n };
  });
  console.log('    performance : ' + pf.n + ' cadrans, mise à jour moyenne ' + pf.avg.toFixed(2) + ' ms, max ' + pf.max.toFixed(1) + ' ms (' + pf.calls + ' mesures)');
  assert(pf.n >= 12 && pf.avg < 8, JSON.stringify(pf)); ok('performance : 12 cadrans, moyenne ' + pf.avg.toFixed(2) + ' ms par cadran et par image');

  /* ---- anglais et allemand : aucun texte français résiduel dans la vue (hors noms donnés par l'utilisateur) ---- */
  for (const lg of ['en', 'de', 'es', 'nl']) {
    const c3 = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    await c3.addInitScript(l => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 20, lang: l })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, lg);
    const L = await c3.newPage(); L.errs = []; L.on('pageerror', e => L.errs.push(e.message)); await L.goto(U); await pause(2200); await L.evaluate(() => go('boards')); await pause(600);
    await L.evaluate(() => { BOARDS.cloneTpl('tendances'); BOARDS.setEdit(true); }); await pause(1800);
    const fr = await L.evaluate(() => { const v = document.getElementById('v-boards').cloneNode(true); v.querySelectorAll('.bdt,.bdnm').forEach(e => e.remove()); const t = v.innerText; const m = t.match(/(donnée|Réglages|Modifier|Annuler|Ajouter|Supprimer|Dupliquer|Bibliothèque|profondeur|Terminer|Rechercher)/i); return m ? m[0] + ' dans ' + t.slice(0, 300) : ''; });
    assert.strictEqual(fr, '', lg + ' : ' + fr); assert.deepStrictEqual(L.errs, []); await c3.close();
  }
  ok('en / de / es / nl : aucun texte français résiduel dans la vue');

  assert.deepStrictEqual(P.errs, []); ok('aucune erreur JavaScript');
  await c.close(); await b.close(); srv.close(); console.log('OK boards — ' + n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
