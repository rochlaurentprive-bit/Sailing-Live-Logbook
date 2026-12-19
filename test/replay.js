'use strict';
/* Relecture de trajet : trajet synthétique d'une heure, démo, sans Signal K ni Pi. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'); const pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const init = () => { localStorage.setItem('cfg', JSON.stringify(window.__CFG)); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/plain'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [w, h, name] of [[390, 844, 'replay-390'], [1440, 900, 'replay-1440']]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await c.addInitScript('window.__CFG=' + JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr' }) + ';(' + init.toString() + ')()');
    const P = await c.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message));
    await P.goto(U); await pause(2000);
    await P.evaluate(async () => {
      const t0 = Date.now() - 7200000, pts = [], log = [];
      for (let i = 0; i <= 60; i++) pts.push({ t: t0 + i * 60000, lat: 47.5 + i * 0.0008, lon: -3 + i * 0.0012 + Math.sin(i / 6) * 0.002, sog: 4 + Math.sin(i / 8) * 2, stw: 3.8, cog: 55 + Math.sin(i / 6) * 20, tws: 10 + i / 5 + Math.sin(i / 4) * 3, twa: 60 + i, depth: 12 + 8 * Math.sin(i / 10), soc: 95 - i * 0.4, bi: -5 });
      [10, 30, 50].forEach((m, k) => log.push({ id: 'l' + k, t: t0 + m * 60000, kind: k === 1 ? 'event' : 'auto', note: 'Remarque ' + k, sail: 'GV + génois', d: {} }));
      await db.put('trips', { id: 'synth1', name: 'Trajet synthétique', auto: false, open: false, start: t0, end: t0 + 3600000, crew: '', points: pts, log, demo: true });
    });
    await P.evaluate(() => go('trips')); await pause(500);
    await P.evaluate(() => showTrip('synth1')); await pause(500);
    assert(await P.evaluate(() => !!document.querySelector('#tRelire'))); ok(w + ' : bouton Relire dans le détail du trajet');
    await P.evaluate(() => document.querySelector('#tRelire').click()); await pause(1500);
    assert(await P.evaluate(() => RP.st.on && $('#v-map').classList.contains('on') && !$('#rpBar').classList.contains('hide') && !$('#rpBan').classList.contains('hide'))); ok('relecture ouverte, bandeau affiché');
    assert(await P.evaluate(() => $('#rpBan').textContent.includes('pas la position actuelle'))); ok('bandeau « pas la position actuelle »');
    const p0 = await P.evaluate(() => ({ lat: RP.st.pos.lat, t: RP.st.t }));
    await P.evaluate(() => { RP.setSpeed(300); RP.setPlay(true) }); await pause(1500);
    const p1 = await P.evaluate(() => ({ lat: RP.st.pos.lat, t: RP.st.t, raf: !!RP.st.raf }));
    assert(p1.t > p0.t && p1.lat > p0.lat && p1.raf); ok('le bateau avance pendant la lecture (rAF actif)');
    await P.evaluate(() => RP.setPlay(false)); const tp = await P.evaluate(() => RP.st.t); await pause(500);
    assert.strictEqual(await P.evaluate(() => RP.st.t), tp); assert(!(await P.evaluate(() => RP.st.raf))); ok('pause : plus d’animation');
    await P.evaluate(() => { const s = $('#rpSl'); s.value = 500; s.dispatchEvent(new Event('input')) });
    const mid = await P.evaluate(() => RP.st.t - RP.st.t0); assert(Math.abs(mid - 1800000) < 5000); ok('curseur : instant au milieu du trajet');
    const box = await P.evaluate(() => { window.scrollTo(0, document.body.scrollHeight); const r = $('#rpCv').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } });
    await pause(300); const box2 = await P.evaluate(() => { const r = $('#rpCv').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }); Object.assign(box, box2);
    await P.mouse.click(box.x + box.w * 0.9, box.y + box.h / 2);
    const late = await P.evaluate(() => (RP.st.t - RP.st.t0) / 3600000); assert(late > 0.8 && late < 0.95); ok('toucher sur la frise : déplace l’instant');
    assert(await P.evaluate(() => $('#rpLg').textContent.includes('Remarque') && $('#rpVals').textContent.includes('nds'))); ok('bandeau de valeurs et ligne de journal');
    await P.evaluate(() => { document.querySelector('#rpFol').click() }); await pause(300);
    assert.strictEqual(await P.evaluate(() => MV.auto), false); ok('suivre le bateau');
    await P.evaluate(() => window.scrollTo(0, 0)); await P.screenshot({ path: '/tmp/rp/' + name + '.png' }); await P.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await P.screenshot({ path: '/tmp/rp/' + name + 'b.png' });
    const live = await P.evaluate(() => ({ lat: D.lat, near: Math.abs(D.lat - RP.st.pos.lat) > 0.05 })); assert(live.near || D.lat == null); ok('D indépendant de la relecture (position live ≠ position rejouée)');
    await P.evaluate(() => RP.setPlay(true)); await P.evaluate(() => go('trips')); await pause(300);
    assert(await P.evaluate(() => !RP.st.on && $('#rpBar').classList.contains('hide') && $('#rpBan').classList.contains('hide') && !RP.st.raf && !document.body.classList.contains('rpOn'))); ok('changement d’onglet : sortie propre');
    await P.evaluate(() => go('map')); await pause(800);
    assert(await P.evaluate(() => !$('#rpOpen').classList.contains('hide') || $('#mapSel').value === 'live')); 
    await P.evaluate(async () => { $('#mapSel').value = 'synth1'; $('#mapSel').dispatchEvent(new Event('change')); await drawMapSel(true) }); await pause(300);
    await P.evaluate(() => document.querySelector('#rpOpen').click()); await pause(1000);
    assert(await P.evaluate(() => RP.st.on)); ok('bouton Relire sur la carte');
    await P.evaluate(() => document.querySelector('#rpX').click()); await pause(200);
    assert(await P.evaluate(() => !RP.st.on && $('#rpBar').classList.contains('hide'))); ok('fermer');
    assert.deepStrictEqual(errs, []); ok('aucune erreur JavaScript');
    await c.close();
  }
  console.log(n + ' vérifications réussies'); await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
