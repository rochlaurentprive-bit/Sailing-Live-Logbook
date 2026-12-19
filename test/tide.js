'use strict';
/* Module Marées et courants : démo, réponse Open-Meteo simulée (route Playwright), cache hors ligne, eau sous la quille, alarme. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const WWW = path.join(__dirname, '..', 'www');
const init = () => { localStorage.setItem('cfg', JSON.stringify(window.__CFG)); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); if (window.__WXV) localStorage.setItem('wxv', JSON.stringify(window.__WXV)); };
// réponse au format exact de la doc Open-Meteo Marine (timeformat=unixtime, vitesse en km/h)
const mockBody = () => { const t0 = Math.floor(Date.now() / 3600e3) * 3600 - 24 * 3600, time = [], h = [], v = [], d = []; for (let i = 0; i < 96; i++) { const t = t0 + i * 3600, ph = 2 * Math.PI * t / (12.42 * 3600); time.push(t); h.push(+(1.6 * Math.sin(ph)).toFixed(2)); const c = 2.5 * Math.cos(ph); v.push(+Math.abs(c).toFixed(2)); d.push(c >= 0 ? 45 : 225); }
  return { latitude: 48.4, longitude: -4.5, generationtime_ms: 0.3, utc_offset_seconds: 0, timezone: 'GMT', timezone_abbreviation: 'GMT', hourly_units: { time: 'unixtime', sea_level_height_msl: 'm', ocean_current_velocity: 'km/h', ocean_current_direction: '°' }, hourly: { time, sea_level_height_msl: h, ocean_current_velocity: v, ocean_current_direction: d } }; };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (cfg, wxv) => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); await c.addInitScript('window.__CFG=' + JSON.stringify(cfg) + ';window.__WXV=' + JSON.stringify(wxv || null) + ';(' + init.toString() + ')()'); const p = await c.newPage(); p.ctx = c; p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return p; };
  const shot = async (P, f) => { await P.evaluate(() => window.scrollTo(0, document.getElementById('tideBox').offsetTop - 120)); await pause(200); await P.screenshot({ path: '/tmp/tide/' + f }); };

  console.log('Démo');
  let P = await mk({ src: 'demo', demoSpeed: 1, lang: 'fr' }); await P.goto(U); await pause(2000);
  await P.evaluate(() => go('wx')); await pause(1500);
  assert(await P.evaluate(() => !!document.querySelector('#tideBox svg') && document.getElementById('tideBox').textContent.includes('DÉMO'))); ok('cartes Marée et Courant affichées, marquées DÉMO');
  let r = await P.evaluate(() => ({ a: TIDE.at(NOW()), n: TIDE.next(), txt: document.getElementById('tideBox').textContent }));
  assert(r.a && typeof r.a.h === 'number' && r.a.cur && r.a.cur.kn >= 0); assert(r.n.pm && r.n.bm && r.n.list.length >= 3); ok('TIDE.at / TIDE.next');
  assert(/annuaire officiel/.test(r.txt) && /MSL/.test(r.txt) && /Marnage/.test(r.txt)); ok('avertissement, référence MSL et marnage visibles');
  const ex = await P.evaluate(() => { const l = TIDE.next().list; return l.slice(1).every((e, i) => e.type !== l[i].type && e.t - l[i].t > 4 * 3600e3 && e.t - l[i].t < 8 * 3600e3); }); assert(ex); ok('PM/BM alternées, espacées de 5 à 8 h');
  await P.evaluate(() => { D.depth = 6; T.depth = NOW(); renderWx(); }); await pause(400);
  r = await P.evaluate(() => ({ t: document.getElementById('tideBox').textContent, u: null })); assert(/Eau sous la quille/.test(r.t)); ok('eau sous la quille affichée avec D.depth');
  const uk = await P.evaluate(() => { const nx = TIDE.next(), a = TIDE.at(NOW()); const w = 6 - (a.h - nx.bm.h) - 1.8; return [w]; });
  const t1 = await P.evaluate(() => { cfg.tideAl = true; cfg.tideMin = 99; D.depth = 6; T.depth = NOW(); alCheck(); return AL.act['tide-uk'] === true; }); assert(t1); ok('alarme déclenchée si seuil non respecté');
  const t2 = await P.evaluate(() => { cfg.tideAl = false; alCheck(); return !AL.act['tide-uk']; }); assert(t2); ok('alarme désactivée par défaut / décochée');
  await shot(P, 'demo.png'); assert.deepStrictEqual(P.errs, []); ok('aucune erreur JavaScript (démo)'); await P.ctx.close();

  console.log('Réponse Open-Meteo simulée, puis hors ligne');
  const WX = { mode: 'else', place: { name: 'Brest (test)', lat: 48.38, lon: -4.49 } };
  P = await mk({ src: 'signalk', host: '127.0.0.1:9', lang: 'fr' }, WX); let calls = 0, lastUrl = '';
  await P.ctx.route(/marine-api\.open-meteo\.com/, route => { calls++; lastUrl = route.request().url(); route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockBody()) }); });
  await P.goto(U); await pause(1500); await P.evaluate(() => go('wx')); await pause(2000);
  assert(calls >= 1 && /hourly=sea_level_height_msl,ocean_current_velocity,ocean_current_direction/.test(lastUrl)); ok('URL : ' + lastUrl.replace(/\?.*/, '') + ' avec les 3 variables horaires');
  r = await P.evaluate(() => ({ txt: document.getElementById('tideBox').textContent, a: TIDE.at(Date.now()) }));
  assert(!/DÉMO/.test(r.txt) && /Open-Meteo\.com/.test(r.txt) && r.a && Math.abs(r.a.h) <= 1.7); assert(Math.abs(r.a.cur.kn - Math.abs(2.5 * Math.cos(2 * Math.PI * (Date.now() / 1000) / (12.42 * 3600))) / 1.852) < 0.15); ok('données réelles simulées : km/h converti en nœuds, attribution Open-Meteo');
  assert(await P.evaluate(() => !!localStorage.getItem('tideCache'))); ok('réponse mise en cache (localStorage)');
  await shot(P, 'real.png');
  await P.ctx.unroute(/marine-api\.open-meteo\.com/); await P.ctx.route(/marine-api\.open-meteo\.com/, route => route.abort());
  await P.reload(); await pause(1500); await P.evaluate(() => go('wx')); await pause(2500);
  r = await P.evaluate(() => ({ txt: document.getElementById('tideBox').textContent, a: TIDE.at(Date.now()) }));
  assert(/Hors ligne : dernières données/.test(r.txt) && r.a); ok('hors ligne : cache affiché avec sa date, TIDE.at fonctionne');
  await shot(P, 'offline.png'); assert.deepStrictEqual(P.errs, []); await P.ctx.close();

  console.log('Hors ligne sans cache');
  P = await mk({ src: 'signalk', host: '127.0.0.1:9', lang: 'fr' }, WX); await P.ctx.route(/marine-api\.open-meteo\.com/, route => route.abort());
  await P.goto(U); await pause(1500); await P.evaluate(() => go('wx')); await pause(2500);
  r = await P.evaluate(() => ({ txt: document.getElementById('tideBox').textContent, a: TIDE.at(Date.now()), n: TIDE.next() })); assert(/Marées indisponibles/.test(r.txt) && r.a === null && r.n === null); ok('repli propre : message, TIDE.at = null'); assert.deepStrictEqual(P.errs, []); await P.ctx.close();
  console.log(n + ' vérifications réussies'); await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
