'use strict';
/* Test Playwright (mode démo, 390 × 844) : masque de profondeur simulé, vérification de la route, bandeau de recalcul. EMODnet est remplacé par une grille simulée. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const WWW = path.join(__dirname, '..', 'www');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
  const P = await c.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message)); await P.goto(U); await pause(1500);
  // Grille simulée : eau 20 m, île (terre) à 47.42–47.58 / -3.2…-2.8, haut-fond 1,5 m au nord
  await P.evaluate(() => {
    window.__gridOn = true;
    window.loadDepthGrid = async (bb) => {
      if (!window.__gridOn) return null;
      const d = 0.01, rows = Math.ceil((bb.n - bb.s) / d) + 1, cols = Math.ceil((bb.e - bb.w) / d) + 1, v = new Float32Array(rows * cols).fill(-20);
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const la = bb.s + i * d, lo = bb.w + j * d; if (la >= 47.42 && la <= 47.58 && lo >= -3.2 && lo <= -2.8) v[i * cols + j] = 8; else if (la >= 47.58 && la <= 47.66 && lo >= -3.2 && lo <= -2.8) v[i * cols + j] = -1.5 }
      return { bb, rows, cols, dLa: (bb.n - bb.s) / (rows - 1), dLo: (bb.e - bb.w) / (cols - 1), v, cellNM: d * 60, fail: 0 };
    };
    go('route'); $('#rA').value = '47.5, -3.6'; $('#rB').value = '47.5, -2.4'; $('#rV').value = ''; $('#rT').value = toLocalInput(Date.UTC(2026, 11, 20));   // départ figé : la météo de démo dépend de la date, la distance aussi
    $('#rWx').value = 'demo'; $('#rWave').value = 'none'; $('#rMotor').value = 0;
  });
  console.log('Interface routage');
  assert(await P.evaluate(() => $('#rtAvoid').checked && cfg.rtAvoid !== false)); ok('case « Éviter la terre et les hauts-fonds » cochée par défaut');
  assert(await P.evaluate(() => $('#v-route .warn').textContent.includes('indicatives') && $('#v-route .warn').textContent.includes('marée non prise en compte') && $('#v-route .warn').textContent.includes('carte officielle'))); ok('avertissement adapté (indicatif, marée, carte officielle)');
  await P.evaluate(() => computePlan(true)); await pause(1500);
  let r = await P.evaluate(() => ({ st: $('#rtMaskSt').textContent, rs: plan.routes.map(x => ({ e: x.error, s: x.shoals && x.shoals.length, thr: x.thr, np: x.route && x.route.length })), wd: plan.routes[0].route && plan.routes[0].route[1].wd }));
  assert(r.st.includes('Profondeurs chargées pour la zone'), r.st); ok('état : « ' + r.st + ' »');
  assert(r.rs.every(x => !x.e && x.s === 0 && Math.abs(x.thr - 2.8) < 1e-9), JSON.stringify(r.rs)); ok('3 routes calculées avec évitement, seuil 2,8 m (1,8 + 1,0), aucun tronçon signalé');
  const dist = await P.evaluate(() => plan.routes[0].stats.dist); assert(dist > 49.5); ok('détour : ' + dist.toFixed(1) + ' NM (ligne droite 48,9)');
  await P.screenshot({ path: '/tmp/route1.png', fullPage: false }); await P.evaluate(() => window.scrollTo(0, 0));
  // sans évitement : la route traverse, les tronçons rouges sont listés
  await P.evaluate(() => { $('#rtAvoid').checked = false; $('#rtAvoid').onchange({ target: $('#rtAvoid') }); });
  assert(await P.evaluate(() => $('#rtMaskSt').textContent.includes('Évitement désactivé'))); ok('état « évitement désactivé »');
  await P.evaluate(() => { $('#rtAvoid').checked = true; $('#rtAvoid').onchange({ target: $('#rtAvoid') }); window.__gridOn = false; for (const k in gridCache) delete gridCache[k]; });
  await P.evaluate(() => computePlan(true)); await pause(1200);
  r = await P.evaluate(() => ({ st: $('#rtMaskSt').textContent, sh: plan.routes[0].shoals, dist: plan.routes[0].stats.dist, txt: $('#rRes').textContent }));
  assert(r.st.includes('indisponibles : routage sans évitement'), r.st); assert(r.sh === null); assert(r.dist < 49.2); assert(r.txt.includes('non vérifiées')); ok('grille indisponible : « ' + r.st + ' », route directe, profondeurs non vérifiées');
  // liste des tronçons : on injecte deux tronçons dans la route affichée (le calcul avec évitement n'en produit pas)
  await P.evaluate(() => { window.__gridOn = true; for (const k in gridCache) delete gridCache[k]; });
  await P.evaluate(() => { cfg.avoidLand = true; saveCfg(); const cr = plan.routes[0]; cr.shoals = [{ t0: cr.route[1].t, t1: cr.route[2].t, pts: [[47.5, -3.3], [47.5, -3.1], [47.5, -2.9]], minD: 1.5, land: false }, { t0: cr.route[3].t, t1: cr.route[4].t, pts: [[47.5, -2.9], [47.5, -2.7]], minD: 0, land: true }]; cr.thr = 2.8; plan.sel = 0; renderPlan(); });
  assert(await P.evaluate(() => $('#rRes').textContent.includes('Tronçons sous 2.8 m') && $('#rRes').textContent.includes('terre') && $('#rRes').textContent.includes('1.5 m'))); ok('liste des tronçons sous le seuil affichée');
  await P.evaluate(() => { document.querySelector('#rRes').scrollIntoView(); }); await P.screenshot({ path: '/tmp/route2.png' });
  await P.evaluate(() => { go('map'); fillMapSel().then(() => { $('#mapSel').value = 'plan'; drawMapSel(true) }) }); await pause(1500); await P.screenshot({ path: '/tmp/route3.png' }); ok('carte avec tronçons rouges (capture)');

  console.log('Recalcul en route');
  await P.evaluate(() => { window.__gridOn = true; for (const k in gridCache) delete gridCache[k]; cfg.rtRecalc = true; $('#rtRecalc').checked = true; go('route'); $('#rT').value = toLocalInput(NOW()); $('#rA').value = '47.5, -3.6'; return computePlan(true) }); await pause(1500);
  await P.evaluate(() => { if (!cur) startTrip(); });
  r = await P.evaluate(() => { D.lat = 47.9; D.lon = -3.6; T.lat = T.lon = NOW(); RTW.snooze = 0; RTW.last = NOW(); rtWatch(); const e = $('#rtBan'); return { shown: !!e && !e.classList.contains('hide'), txt: e && e.textContent } });
  assert(r.shown && r.txt.includes('NM de la route prévue') && r.txt.includes('Recalculer depuis ma position')); ok('à > 2 NM de la route : bandeau « ' + r.txt.slice(0, 60) + '… »');
  assert(await P.evaluate(async () => { const a = plan.at; for (let k = 0; k < 3; k++) { RTW.last = 0; rtWatch() } await new Promise(r => setTimeout(r, 1500)); return plan.at === a && $('#rGo').disabled === false })); ok('aucun recalcul automatique (plan inchangé tant que rien n\'est cliqué)');
  await P.screenshot({ path: '/tmp/route4.png' });
  const at0 = await P.evaluate(() => plan.at);
  await P.click('#rtBan [data-rtb="go"]'); await pause(300);
  await P.evaluate(() => { D.lat = 47.9; D.lon = -3.6 }); for (let k = 0; k < 30 && !(await P.evaluate(() => /Nouvelle arrivée|impossible/.test($('#rtBan').textContent))); k++) await pause(500);
  r = await P.evaluate(() => ({ txt: $('#rtBan').textContent, at: plan.at }));
  assert(r.txt.includes('Nouvelle arrivée estimée') || r.txt.includes('Recalcul impossible'), r.txt); ok('après clic : « ' + r.txt.slice(0, 90) + '… »');
  await P.screenshot({ path: '/tmp/route5.png' });
  // vent : 3 comparaisons consécutives hors seuil (8 nds)
  r = await P.evaluate(() => {
    rtBanAct('ok'); const rt = planRoute(); const here = rt[Math.floor(rt.length / 2)]; D.lat = here.la; D.lon = here.lo; RTW.snooze = 0; RTW.cnt = 0;
    const out = []; for (let k = 0; k < 3; k++) { T.lat = T.lon = T.tws = T.twd = NOW(); const f = rtFcst(rt, NOW()); D.tws = (f ? f.ws : 10) + 12; D.twd = ((f && f.wd != null ? f.wd : 0) + 10) % 360; RTW.last = NOW() - 600001; rtWatch(); out.push(!!$('#rtBan') && !$('#rtBan').classList.contains('hide')) }
    return { out, f: !!rtFcst(rt, NOW()), cnt: RTW.cnt, txt: $('#rtBan') && $('#rtBan').textContent };
  });
  assert(r.f, 'prévision à l\'instant'); assert.deepStrictEqual(r.out, [false, false, true], JSON.stringify(r)); ok('vent : bandeau seulement après 3 relevés (20 min) hors seuil : « ' + r.txt.slice(0, 70) + '… »');
  r = await P.evaluate(() => { rtBanAct('ok'); const rt = planRoute(); const here = rt[Math.floor(rt.length / 2)]; D.lat = here.la; D.lon = here.lo; RTW.snooze = 0; RTW.cnt = 0; cfg.rtRecalc = false; T.lat = T.lon = T.tws = NOW(); D.tws = 40; for (let k = 0; k < 3; k++) { RTW.last = NOW() - 600001; rtWatch() } return !!$('#rtBan') && !$('#rtBan').classList.contains('hide') });
  assert(!r); ok('réglage désactivé : aucun bandeau');
  assert.deepStrictEqual(errs, []); ok('aucune erreur JavaScript');
  await browser.close(); srv.close(); console.log('\n' + n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC :', e); process.exit(1) });
