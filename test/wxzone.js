'use strict';
/* Météo sur la carte : les appels à Windy ne partent que si la vue n'est plus couverte ou si les données ont plus de 3 h. Windy est simulé. */
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
const URL = 'file://' + path.join(__dirname, '..', 'www', 'index.html'); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const pause = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); let calls = 0;
  await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr', kPoint: 'cle-de-test' })); localStorage.setItem('ackResp', '1'); });
  await c.route('**/*', r => { const u = r.request().url(); if (u.startsWith('file:')) return r.continue();
    if (u.includes('api.windy.com/api/point-forecast')) { calls++; const t0 = Math.floor(Date.now() / 3600000) * 3600000, ts = Array.from({ length: 80 }, (_, i) => t0 + i * 3 * 3600000); return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ts, 'wind_u-surface': ts.map((_, i) => 3 + Math.sin(i / 5)), 'wind_v-surface': ts.map((_, i) => 4 + Math.cos(i / 7)) }) }); }
    return r.abort(); });
  const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(URL); await p.waitForTimeout(2500);
  // vue fixe (pas de suivi du bateau), modèle réel, couche vent, météo de la zone affichée
  await p.evaluate(() => go('map')); await pause(1500);
  await p.evaluate(() => { MV.auto = false; MV.lat = 47.5; MV.lon = -3.0; MV.z = 9; scheduleDraw(); });
  await pause(500);
  const st = await p.evaluate(async () => { const s = $('#rWx'); const o = [...s.options].find(x => x.value !== 'demo' && x.value !== 'auto') || s.options[0]; s.value = o.value; $('#rWave').value = 'none'; $('#rCur').checked = false;
    const sel = document.querySelector('#fxLayer') || [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === 'wind') && [...x.options].some(o => o.value === 'none')); if (sel) { sel.value = 'wind'; sel.dispatchEvent(new Event('change')); } else FX.layer = 'wind';
    const z = $('#fxZone'); z.checked = true; z.onchange({ target: z }); return { model: s.value, layer: FX.layer }; });
  for (let k = 0; k < 60 && !(await p.evaluate(() => !!(LAST_ZONE && LAST_ZONE.bb && !$('#fxReload').disabled))); k++) await pause(250);
  const first = calls; assert(first > 0 && first <= 36, 'appels au premier chargement : ' + first + ' ' + JSON.stringify(st)); ok('premier chargement de la zone : ' + first + ' appels (modèle ' + st.model + ')');
  await p.evaluate(async () => { for (let i = 0; i < 25; i++) { scheduleDraw(); await new Promise(r => setTimeout(r, 60)); } }); await pause(1800);
  assert.strictEqual(calls, first); ok('25 redessins de la carte : aucun appel');
  await p.evaluate(async () => { const t = $('#fxT'); for (const v of [6, 12, 24, 36]) { t.value = v; t.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 150)); } }); await pause(1800);
  assert.strictEqual(calls, first); ok('avancer dans le temps avec le curseur (jusqu’à +36 h) : aucun appel');
  await p.evaluate(() => { MV.auto = false; MV.lat += 0.03; MV.lon += 0.04; scheduleDraw(); }); await pause(2500);
  assert.strictEqual(calls, first); ok('petit déplacement à l’intérieur de la zone chargée : aucun appel');
  await p.evaluate(() => { MV.auto = false; MV.z = 12.5; scheduleDraw(); }); await pause(2500);
  const lab = await p.evaluate(() => $('#fxReload').textContent); assert.strictEqual(calls, first); ok('fort zoom avant dans la zone : aucun appel automatique (bouton : « ' + lab.slice(0, 30) + ' »)');
  await p.evaluate(() => { MV.auto = false; MV.z = 9; MV.lat = 47.5; MV.lon = -3.0; scheduleDraw(); }); await pause(1500);
  await p.evaluate(() => { MV.auto = false; MV.lon += 2.5; scheduleDraw(); }); await pause(1000);
  for (let k = 0; k < 60 && !(await p.evaluate(() => FXA.n >= 1 && !$('#fxReload').disabled)); k++) await pause(250);
  const second = calls - first; if (!second) console.log(JSON.stringify(await p.evaluate(() => ({ st: fxZoneState(), fxa: FXA, mv: [MV.lat, MV.lon, MV.z, MV.auto], zone: FX.zone, layer: FX.layer, dis: $('#fxReload').disabled, bb: LAST_ZONE.bb, msg: $('#fxZst').textContent })))); assert(second > 0, 'pas de rechargement hors zone'); ok('sortie de la zone chargée : un rechargement (' + second + ' appels)');
  await pause(2500); assert.strictEqual(calls, first + second); ok('ensuite, rien tant que la vue reste couverte');
  await p.evaluate(() => { LAST_ZONE.at -= 3 * 3600e3 + 60000; for (const k in gridCache) gridCache[k].at -= 3 * 3600e3 + 60000; FXA.last = 0; scheduleDraw(); }); await pause(1000);
  for (let k = 0; k < 60 && !(await p.evaluate(() => FXA.n >= 2 && !$('#fxReload').disabled)); k++) await pause(250);
  const third = calls - first - second; assert(third > 0, 'pas de rechargement des données périmées'); ok('données de plus de 3 h : un rechargement (' + third + ' appels)');
  await pause(2500); assert.strictEqual(calls, first + second + third); ok('puis plus aucun appel');
  assert.deepStrictEqual(errs, []); ok('aucune erreur JavaScript');
  await b.close(); console.log(n + ' vérifications réussies');
})().catch(e => { console.error('✗ ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | ')); process.exit(1); });
