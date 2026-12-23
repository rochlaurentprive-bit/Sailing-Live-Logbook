'use strict';
/* Veille au mouillage : pose, cercle, alarmes (sortie, vent, profondeur, GPS), persistance. Mode démo. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const WWW = path.join(__dirname, '..', 'www');
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/plain'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.addInitScript(() => { if (!sessionStorage.getItem('i')) { sessionStorage.setItem('i', '1'); localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); } });
  const P = await c.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message));
  await P.goto(U); await pause(2500);
  assert(await P.evaluate(() => typeof ANCHOR === 'object' && ANCHOR.on === false)); ok('window.ANCHOR exposé, veille inactive');
  // on fige le bateau de démo pour maîtriser la position
  await P.evaluate(() => { clearInterval(simT); set('hdg', 90); set('twa', 30); set('tws', 12); set('depth', 6); set('lat', 47.5); set('lon', -3.1); });
  await P.evaluate(() => go('map')); await pause(600);
  await P.click('#mAnc'); await pause(200);
  assert(await P.evaluate(() => !$('#ancCard').classList.contains('hide'))); ok('bouton ⚓ ouvre la fiche');
  await P.click('#ancRp'); await P.click('#ancRp'); await P.click('#ancRm');
  assert.strictEqual(await P.evaluate(() => cfg.ancR), 45); ok('rayon réglé par pas de 5 m (40 → 45)');
  await P.evaluate(() => { cfg.ancR = 40; });
  await P.click('#ancDrop'); await pause(1500);
  let r = await P.evaluate(() => ({ on: ANCHOR.on, d: ANCHOR.dist, r: ANCHOR.radius }));
  assert(r.on && r.r === 40 && r.d < 2); ok('ancre posée à la position du bateau, rayon 40 m');
  await P.evaluate(() => { document.querySelector('#ancCard').classList.add('hide'); MV.auto = false; MV.lat = 47.5; MV.lon = -3.1; MV.z = 17; scheduleDraw(); });
  await pause(600); await P.screenshot({ path: '/tmp/anchor-map-ok.png' });
  assert(await P.evaluate(() => !$('#ancStMap').hidden)); ok('panneau d’état visible sur la carte');
  // dérive : bateau à ~60 m au nord
  const drift = async (lat) => P.evaluate(l => { set('lat', l); set('lon', -3.1); }, lat);
  for (let i = 0; i < 2; i++) { await drift(47.5 + 60 / 111120); await pause(1000); }
  await P.evaluate(() => alCheck()); assert(await P.evaluate(() => $('#alBar').classList.contains('hide'))); ok('2 positions hors du cercle : pas encore d’alarme (anti-saut GPS)');
  for (let i = 0; i < 3; i++) { await drift(47.5 + 60 / 111120); await pause(1000); }
  await P.evaluate(() => alCheck()); assert(await P.evaluate(() => !$('#alBar').classList.contains('hide') && $('#alBar').textContent.includes('de l’ancre'))); ok('alarme de sortie du cercle affichée dans #alBar');
  await P.evaluate(() => go('map')); await pause(500); await P.screenshot({ path: '/tmp/anchor-map-drift.png' });
  await P.evaluate(() => go('live')); await pause(500); await P.screenshot({ path: '/tmp/anchor-live.png' });
  await drift(47.5 + 30 / 111120); await pause(1000); await drift(47.5 + 30 / 111120); await P.evaluate(() => alCheck());
  assert(await P.evaluate(() => $('#alBar').classList.contains('hide'))); ok('retour dans le cercle (hystérésis passée) : alarme levée');
  // vent
  await P.evaluate(() => { ANCHOR._s.wdS = (ANCHOR._s.wd0 + 60) % 360; alCheck(); });
  assert(await P.evaluate(() => $('#alBar').textContent.includes('vent a tourné'))); ok('alarme bascule du vent');
  await P.evaluate(() => { cfg.ancWindOn = false; alCheck(); });
  assert(await P.evaluate(() => !$('#alBar').textContent.includes('vent a tourné'))); ok('bascule du vent désactivable');
  // profondeur
  await P.evaluate(() => { cfg.ancDepthOn = true; set('depth', 2.0); alCheck(); });
  assert(await P.evaluate(() => $('#alBar').textContent.includes('profondeur 2.0'))); ok('alarme profondeur sous 2,5 m');
  await P.evaluate(() => { set('depth', 6); alCheck(); });
  assert(await P.evaluate(() => !$('#alBar').textContent.includes('profondeur'))); ok('alarme profondeur levée');
  // perte GPS
  await P.evaluate(() => { ANCHOR._s.lastFix = NOW() - 61000; T.lat = T.lon = 0; alCheck(); });
  assert(await P.evaluate(() => $('#alBar').textContent.includes('GPS perdue'))); ok('alarme perte GPS > 60 s');
  await P.evaluate(() => { set('lat', 47.5); set('lon', -3.1); }); await pause(1500); await P.evaluate(() => alCheck());
  assert(await P.evaluate(() => !$('#alBar').textContent.includes('GPS perdue'))); ok('perte GPS levée au retour du signal');
  // persistance
  await P.evaluate(() => ANCHOR._s.pts.length && 0); await P.reload(); await pause(2500);
  assert(await P.evaluate(() => ANCHOR.on && ANCHOR.radius === 40)); ok('la veille reprend après redémarrage');
  assert(await P.evaluate(() => { go('set'); /* ordre des seuls groupes : des titres de rubrique sont intercalés entre eux */ const g = [...document.querySelectorAll('#v-set>details.sg')].map(d => d.dataset.g); return g.includes('anchor') && g.indexOf('route') === g.indexOf('anchor') + 1; })); ok('groupe de réglages placé avant « route »');
  await P.evaluate(() => { go('map'); document.querySelector('#mAnc').click(); }); await pause(300);
  await P.click('#ancLift'); await pause(300);
  assert(await P.evaluate(() => !ANCHOR.on && $('#ancStMap').hidden && localStorage.getItem('ancS').includes('"on":0'))); ok('lever l’ancre arrête la veille et l’état persistant');
  // chaîne devant
  await P.evaluate(() => { clearInterval(simT); set('hdg', 90); set('lat', 47.5); set('lon', -3.1); cfg.ancAhead = true; cfg.ancChain = 30; ANCHOR.drop(); });
  r = await P.evaluate(() => ({ d: ANCHOR.dist, lon: ANCHOR.lon })); assert(Math.abs(r.d - 30) < 1 && r.lon > -3.1); ok('ancre posée 30 m devant selon le cap');
  await P.screenshot({ path: '/tmp/anchor-ahead.png' });
  assert.deepStrictEqual(errs, []); ok('aucune erreur JavaScript');
  srv.close(); await browser.close(); console.log('\n' + n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC :', e); process.exit(1); });
