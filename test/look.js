'use strict';
/* Apparence relief / classique : barre à 5 entrées, feuille « Plus », bascules, retour au classique. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'); const pause = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.addInitScript(() => { if (!localStorage.getItem('cfg')) localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 20, lang: 'fr' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); });
  const P = await c.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message)); await P.goto(U); await pause(2000);
  const vis = () => P.evaluate(() => [...document.querySelectorAll('nav button')].filter(b => b.offsetParent).sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x).map(b => b.textContent.trim()));
  assert(await P.evaluate(() => document.documentElement.classList.contains('lk-relief'))); console.log('relief par défaut ok');
  assert.deepStrictEqual(await vis(), ['Direct', 'Carte', 'Logbook', 'Énergie', 'Plus']); console.log('5 entrées', await vis());
  await P.click('#navMore'); await pause(400);
  assert(await P.evaluate(() => document.documentElement.classList.contains('lk-more')));
  assert.strictEqual(await P.evaluate(() => document.querySelectorAll('#moreSheet button').length), 12);
  const h = await P.evaluate(() => Math.min(...[...document.querySelectorAll('#moreSheet button,nav button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect().height))); assert(h >= 44, 'cible ' + h);
  await P.click('#moreSheet [data-go=wx]'); await pause(400);
  assert(await P.evaluate(() => document.getElementById('v-wx').classList.contains('on') && document.getElementById('navMore').classList.contains('on') && !document.documentElement.classList.contains('lk-more')));
  await P.click('#moreSheet >> text=Réglages', { force: true }).catch(() => {}); // feuille fermée : ignoré
  await P.evaluate(() => { go('map'); }); await pause(200);
  assert(!await P.evaluate(() => document.getElementById('navMore').classList.contains('on')));
  assert.strictEqual(await P.evaluate(() => localStorage.getItem('map3d')), null); // 3D désactivée par défaut
  // bascule : un clic change l'état
  await P.evaluate(() => { go('set'); document.querySelector('[data-g=map]').open = true; }); await pause(300);
  const st = await P.evaluate(() => { const e = document.getElementById('mapIso'); const w = e.getBoundingClientRect().width; return { w, a: getComputedStyle(e).appearance }; }); assert(st.a === 'none' && st.w >= 44, JSON.stringify(st));
  await P.click('#mapIso'); assert.strictEqual(await P.evaluate(() => document.getElementById('mapIso').checked), true);
  // retour au classique
  await P.evaluate(() => { document.querySelector('[data-g=lang]').open = true; }); await P.selectOption('#sLook', 'classic'); await pause(300);
  assert(!await P.evaluate(() => document.documentElement.classList.contains('lk-relief')));
  assert.strictEqual(await P.evaluate(() => JSON.parse(localStorage.cfg).look), 'classic');
  assert.strictEqual((await vis()).length, 10); console.log('classique : 10 entrées');
  assert.strictEqual(errs.length, 0, errs.join('|'));
  await b.close(); srv.close(); console.log('OK look');
})().catch(e => { console.error(e); process.exit(1); });
