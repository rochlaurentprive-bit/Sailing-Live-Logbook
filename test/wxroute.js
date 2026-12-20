'use strict';
/* Routage : le MÊME champ de vent analytique, fourni par trois sources (GRIB importé, Open-Meteo au format documenté, Windy), doit donner la même route.
   Open-Meteo : grille multi-points (≤ 50 points par requête) interpolée en espace (U/V) et en temps par les fonctions déjà auditées des GRIB. Vérifie aussi :
   la source, le modèle et l'heure du run affichés avec le résultat ; le coût annoncé avant de lancer ; le plafond d'appels ; GRIB prioritaire ; le repli hors ligne. */
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
const M = require('./fixtures/om-mock.js');
const URL = 'file://' + path.join(__dirname, '..', 'www', 'index.html'); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const W = { calls: 0 };
function windyBody(b) {
  const t0 = Math.floor(Date.now() / 86400e3) * 86400e3, ts = Array.from({ length: 80 }, (_, i) => t0 + i * 3 * 3600e3), o = { ts }, par = b.parameters || [];
  const w = ts.map((_, i) => M.wind(b.lat, b.lon, i * 3));
  if (par.includes('wind')) { o['wind_u-surface'] = w.map(x => -x.ws / 1.943844 * Math.sin(x.wd * Math.PI / 180)); o['wind_v-surface'] = w.map(x => -x.ws / 1.943844 * Math.cos(x.wd * Math.PI / 180)); }
  return o;
}
async function mk(b, cfg, o = {}) {
  const c = await b.newContext({ viewport: { width: 1100, height: 800 }, serviceWorkers: 'block' });
  await c.addInitScript(cf => { if (!localStorage.getItem('__init')) { localStorage.setItem('__init', '1'); localStorage.setItem('cfg', JSON.stringify(cf)); localStorage.setItem('ackResp', '1'); localStorage.setItem('lastPos', JSON.stringify({ lat: 47.5, lon: -3.0 })); } }, Object.assign({ src: 'signalk', lang: 'fr' }, cfg));
  await c.addInitScript(a => { const wf = new Function('FIELD', 'return (' + a.w + ')'); window.__wf = (fld, lat, lon, h) => wf(fld)(lat, lon, h) }, { w: M.wind.toString() });
  await c.route('**/*', async r => {
    const u = r.request().url(); if (u.startsWith('file:')) return r.continue();
    if (u.includes('api.windy.com/api/point-forecast')) { W.calls++; return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(windyBody(JSON.parse(r.request().postData()))) }); }
    const x = M.respond(u, M.dayShift()); if (x) return r.fulfill({ status: x.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(x.body) });
    return r.abort();
  });
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(URL); await p.waitForTimeout(1500); p.ctx = c; return p;
}
async function route(p, o) {
  await p.evaluate(() => { window.loadDepthGrid = async () => null; go('route') }); await pause(300);
  await p.evaluate(o => { $('#rA').value = o.A; $('#rB').value = o.B; $('#rV').value = ''; $('#rT').value = toLocalInput(NOW() + 3600e3); $('#rWx').value = o.wx; $('#rWave').value = 'none'; $('#rMotor').value = 0; $('#rCur').checked = false; $('#rWx').dispatchEvent(new Event('change')) }, o);
  const info = await p.evaluate(() => $('#rWxInfo').textContent);
  await p.evaluate(() => computePlan(true)); for (let k = 0; k < 120 && await p.evaluate(() => $('#rGo').disabled); k++) await pause(250);
  return Object.assign({ info }, await p.evaluate(() => ({ err: plan && plan.routes.map(r => r.error).filter(Boolean)[0] || '', st: $('#rSt') ? $('#rSt').textContent : '', src: plan && plan.src, warns: plan && plan.warns, r: plan && plan.routes.map(r => r.stats && { dist: r.stats.dist, hours: r.stats.hours }), n: plan && plan.routes.length })));
}
const GRIB = `(() => { GRIBS.on = () => true; GRIBS.point = (lat, lon) => { const t0 = Math.floor(Date.now() / 86400e3) * 86400e3, ts = Array.from({ length: 80 }, (_, i) => t0 + i * 3 * 3600e3), w = ts.map((_, i) => __wf(window.__fld, lat, lon, i * 3));
  return { ts, 'wind_u-surface': w.map(x => -x.ws / 1.943844 * Math.sin(x.wd * Math.PI / 180)), 'wind_v-surface': w.map(x => -x.ws / 1.943844 * Math.cos(x.wd * Math.PI / 180)) } } })()`;
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const T = { A: '47.2, -3.8', B: '47.9, -2.4' };   // 54 NM environ
  const res = {};
  for (const fld of ['uniform', 'linear']) {
    M.setField(fld); M.setCover({});
    for (const src of ['grib', 'openmeteo', 'windy']) {
      M.reset(); W.calls = 0;
      const p = await mk(b, src === 'windy' ? { kPoint: 'cle-test', wxProv: 'windy' } : {});
      await p.evaluate(f => { window.__fld = f }, fld); if (src === 'grib') await p.evaluate(GRIB);
      const r = await route(p, Object.assign({ wx: src === 'windy' ? 'gfs' : src === 'grib' ? 'auto' : 'auto' }, T));
      assert(!r.err && r.n === 3 && r.r.every(x => x && x.hours > 3), src + ' ' + fld + ' ' + JSON.stringify(r).slice(0, 400));
      res[src + ':' + fld] = Object.assign(r, { omLocs: M.calls.locs, omReq: M.calls.atm, windy: W.calls, errs: p.errs.length });
      assert.strictEqual(p.errs.length, 0, p.errs.join('|'));
      await p.ctx.close();
    }
    const g = res['grib:' + fld], o = res['openmeteo:' + fld], w = res['windy:' + fld];
    const rel = (a, bb) => Math.abs(a - bb) / bb;
    for (let k = 0; k < 3; k++) { const tol = fld === 'uniform' ? 0.01 : 0.04;
      assert(rel(o.r[k].hours, g.r[k].hours) < tol && rel(w.r[k].hours, g.r[k].hours) < tol && rel(o.r[k].dist, g.r[k].dist) < tol, fld + ' route ' + k + ' ' + JSON.stringify([g.r[k], o.r[k], w.r[k]])) }
    ok('champ « ' + fld + ' » : 3 routes ; durée GRIB / Open-Meteo / Windy = ' + [g, o, w].map(x => x.r[0].hours.toFixed(2) + ' h').join(' / ') + ', distance ' + [g, o, w].map(x => x.r[0].dist.toFixed(1) + ' NM').join(' / ') + ' (tolérance ' + (fld === 'uniform' ? '1 %' : '4 % : le champ n’est pas bilinéaire en vitesse / direction, mais l’interpolation se fait sur U et V') + ')');
  }
  const o = res['openmeteo:uniform'], g = res['grib:uniform'], w = res['windy:uniform'];
  assert(o.omLocs > 0 && o.windy === 0 && g.omLocs === 0 && g.windy === 0 && w.windy > 0); ok('chaque source interroge son propre service : Open-Meteo ' + o.omLocs + ' points en ' + o.omReq + ' requêtes atmosphère, GRIB 0 appel, Windy ' + w.windy + ' appels');
  assert(/Open-Meteo/.test(o.src) && /modèle Automatique/.test(o.src) && /heure du run/.test(o.src) && /pas horaire/.test(o.src) && /points/.test(o.src)); ok('résultat OM : « ' + o.src + ' »');
  assert(/GRIB/.test(g.src) || /GRIB/.test((g.warns || []).join(' '))); ok('résultat GRIB : « ' + g.src + ' » (GRIB prioritaire : aucun appel Open-Meteo)');
  assert(/Windy/.test(w.src)); ok('résultat Windy : « ' + w.src + ' »');
  assert(/Appels Open-Meteo pour ce calcul : \d+/.test(o.info) && /10 000 par jour/.test(o.info) && (g.info === '' || !/Appels Open-Meteo/.test(g.info)) && !/Appels Open-Meteo/.test(w.info)); ok('coût affiché AVANT de lancer : « ' + o.info + ' » (rien pour GRIB ni Windy)');
  const mx = +o.info.match(/calcul : (\d+)/)[1]; assert(mx <= 128); ok('plafond : grille limitée à 8 × 8 points, donc au plus 128 appels comptés (64 vent + 64 mer) par calcul ; ici ' + mx);
  const p = await mk(b, {});
  const cost = await p.evaluate(() => [[{ s: 47, n: 47.5, w: -3, e: -2.5 }], [{ s: 47, n: 49, w: -5, e: -2 }], [{ s: 40, n: 50, w: -10, e: 5 }]].map(([bb]) => { const a = WXSRC.cost(bb, 'none', false), c = WXSRC.cost(bb, 'om', true); return [a.pts, a.calls, a.req, c.calls, c.req, a.step] }));
  cost.forEach(c => { assert(c[0] <= 64 && c[1] === c[0] && c[3] === 2 * c[0] && c[2] === 1); }); ok('coût selon la taille de la zone (points, appels vent seul, vent + mer) : ' + cost.map(c => c[0] + ' pts → ' + c[1] + ' / ' + c[3] + ' appels (pas ' + c[5] + '°)').join(' ; '));
  /* hors ligne : dernier champ conservé (zone) */
  M.setField('uniform'); M.reset();
  await route(p, Object.assign({ wx: 'auto' }, T)); await p.ctx.setOffline(true); await p.evaluate(() => { gridCache = {}; WXSRC.state.GC.clear() });
  const off = await route(p, Object.assign({ wx: 'auto' }, T)); assert(!off.err && /HORS LIGNE|Hors ligne/i.test(off.src + ' ' + (off.warns || []).join(' ')), JSON.stringify(off).slice(0, 300)); ok('hors ligne : le routage utilise le dernier champ téléchargé et le dit (« ' + (off.warns || []).filter(x => /ligne/i.test(x))[0] + ' »)');
  await p.ctx.close();
  await b.close(); console.log(n + ' vérifications réussies');
})().catch(e => { console.error('✗ ' + (e.stack || e.message).split('\n').slice(0, 6).join(' | ')); process.exit(1); });
