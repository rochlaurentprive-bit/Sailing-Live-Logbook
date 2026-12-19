'use strict';
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'); const pause = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.addInitScript(() => { if (!localStorage.getItem('cfg')) localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 20, lang: 'fr' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
  const P = await c.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message)); await P.goto(U); await pause(2500);
  const ids = () => P.evaluate(() => DS.ids.join());
  const std = await ids(); assert(await P.evaluate(() => $('#dashKeys').classList.contains('hide'))); console.log('std ok', std);
  await P.click('#dashBar button[data-id=pres]'); await pause(800);
  assert.strictEqual(await ids(), 'wind,meteo3d,speed,compass,depth,attitude');
  const keys = await P.evaluate(() => [...document.querySelectorAll('#dashKeys .dkc')].map(e => e.dataset.k + '=' + e.querySelector('b').textContent));
  console.log(keys); assert.strictEqual(keys.length, 6); assert(keys.some(k => /^sog=\d/.test(k)));
  const h = await P.evaluate(() => document.querySelector('#dashBar button').getBoundingClientRect().height); assert(h >= 44);
  await P.screenshot({ path: '/tmp/dash-live.png' });
  await P.click('#dashBar button[data-id=moteur]'); await pause(500); assert.strictEqual(await ids(), 'engine,speed,depth,energy,meteo3d');
  // éditeur
  await P.evaluate(() => { go('set'); document.querySelector('[data-g=dials]').open = true; }); await pause(400);
  await P.fill('#dashName', 'Régate'); await P.click('#dashDup'); await pause(500);
  assert(await P.evaluate(() => DASH.all().some(p => p.name === 'Régate')));
  await P.click('#dashRk label:has(input[data-id=bat]) span'); await pause(200);
  await P.click('#dashRk label:has(input[data-id=baro]) span'); await pause(200);
  await P.click('#dashRk .dkm[data-id=baro][data-d="-1"]'); await pause(200);
  const k = await P.evaluate(() => DASH.get(cfg.dashProf).keys.join()); console.log(k); assert.strictEqual(k, 'sog,rpm,engT,fuel,baro,depth');
  await P.click('#dashRk label:has(input[data-id=fuel]) span'); await P.click('#dashRk label:has(input[data-id=engT]) span'); await pause(200);
  assert.strictEqual(await P.evaluate(() => DASH.get(cfg.dashProf).keys.length), 4);
  await P.click('#dashRk label:has(input[data-id=rpm]) span'); await pause(200);
  assert.strictEqual(await P.evaluate(() => DASH.get(cfg.dashProf).keys.length), 4);
  await P.screenshot({ path: '/tmp/dash-set.png' });
  await P.evaluate(() => go('live')); await pause(500);
  assert(await P.evaluate(() => document.querySelector('#dashBar .on').textContent === 'Régate'));
  // reload : profil mémorisé
  await P.reload(); await pause(2000); assert(await P.evaluate(() => document.querySelector('#dashBar .on').textContent === 'Régate')); 
  // bascule auto
  await P.evaluate(() => { cfg.dashAuto = true; DASH.select('nuit'); DASH.setManual(-1e9); D.rpm = 1500; T.rpm = NOW(); });
  const r = await P.evaluate(async () => { const o = []; for (let i = 0; i < 3; i++) { T.rpm = NOW(); T.sog = NOW(); D.sog = 3; DASH.tick(); o.push(cfg.dashProf); await new Promise(r => setTimeout(r, 10)); } return o; });
  console.log('auto avant 60 s', r); assert(r.every(x => x === 'nuit'));
  const r2 = await P.evaluate(() => { const s = DASH.state(); s.cand.since -= 61000; T.rpm = NOW(); T.sog = NOW(); DASH.tick(); return cfg.dashProf; }); assert.strictEqual(r2, 'moteur');
  const r3 = await P.evaluate(() => { DASH.select('nuit'); DASH.setManual(NOW()); T.rpm = NOW(); T.sog = NOW(); DASH.tick(); DASH.state().cand.since -= 61000; DASH.tick(); return cfg.dashProf; }); assert.strictEqual(r3, 'nuit');
  assert.deepStrictEqual(errs, []); console.log('OK dash'); srv.close(); await b.close();
})().catch(e => { console.error('ECHEC', e); process.exit(1); });
