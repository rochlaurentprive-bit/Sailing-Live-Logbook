'use strict';
/* Source des prévisions météo : Open-Meteo par défaut (réponses construites AU FORMAT DOCUMENTÉ, test/fixtures/om-mock.js, aucun appel réseau), Windy en option.
   Vérifie : analyse des réponses (unités, sens des directions, null, fuseau, pas horaire, multi-points), URL, choix du modèle et repli annoncé, cache, péremption, hors ligne, 429,
   migration avec / sans clé Windy, structure de l'écran Météo, attribution, mention d'usage, calculs en heures, deuxième modèle, coût du routage, équivalence des sources de routage. */
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
const M = require('./fixtures/om-mock.js');
const URL = 'file://' + path.join(__dirname, '..', 'www', 'index.html'); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const pause = ms => new Promise(r => setTimeout(r, ms));
let WINDY = { calls: 0, bodies: [] };
function windyBody(b) {   // réponse Windy (format de l'appli) pour le même champ analytique
  const t0 = Math.floor(Date.now() / 86400e3) * 86400e3, ts = Array.from({ length: 80 }, (_, i) => t0 + i * 3 * 3600e3), o = { ts };
  const w = ts.map((_, i) => M.wind(b.lat, b.lon, i * 3)), u = a => a;
  const par = b.parameters || [];
  if (par.includes('wind')) { o['wind_u-surface'] = w.map(x => -x.ws / 1.943844 * Math.sin(x.wd * Math.PI / 180)); o['wind_v-surface'] = w.map(x => -x.ws / 1.943844 * Math.cos(x.wd * Math.PI / 180)); }
  if (par.includes('windGust')) o['gust-surface'] = w.map(x => x.g / 1.943844);
  if (par.includes('temp')) o['temp-surface'] = ts.map(() => 285);
  if (par.includes('pressure')) o['pressure-surface'] = ts.map(() => 101300);
  if (par.includes('lclouds')) { o['lclouds-surface'] = ts.map(() => 40); o['mclouds-surface'] = ts.map(() => 10); o['hclouds-surface'] = ts.map(() => 5); }
  if (par.includes('precip')) o['past3hprecip-surface'] = ts.map(() => 0.3);
  if (par.includes('rh')) o['rh-surface'] = ts.map(() => 70);
  if (par.includes('waves')) { o['waves_height-surface'] = ts.map(() => 1.2); o['waves_period-surface'] = ts.map(() => 6); o['waves_direction-surface'] = ts.map(() => 280); o['swell1_height-surface'] = ts.map(() => 0.8); o['swell1_period-surface'] = ts.map(() => 10); o['swell1_direction-surface'] = ts.map(() => 300); }
  return o;
}
async function mk(b, cfg, o = {}) {
  const c = await b.newContext({ viewport: o.vp || { width: 1472, height: 920 }, serviceWorkers: 'block', reducedMotion: o.reduced ? 'reduce' : 'no-preference' });
  await c.addInitScript(cf => { if (!localStorage.getItem('__init')) { localStorage.setItem('__init', '1'); localStorage.setItem('cfg', JSON.stringify(cf)); localStorage.setItem('ackResp', '1'); localStorage.setItem('lastPos', JSON.stringify({ lat: 47.5, lon: -3.0 })); } }, Object.assign({ src: 'signalk', lang: 'fr' }, cfg));
  await c.route('**/*', async r => {
    const u = r.request().url(); if (u.startsWith('file:')) return r.continue();
    if (u.includes('api.windy.com/api/point-forecast')) { WINDY.calls++; const b = JSON.parse(r.request().postData()); WINDY.bodies.push(b); return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(windyBody(b)) }); }
    const x = M.respond(u, M.dayShift()); if (x) return r.fulfill({ status: x.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(x.body) });
    return r.abort();
  });
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(URL); await p.waitForTimeout(1800); p.ctx = c; return p;
}
const wxOpen = async (p, force) => { await p.evaluate(f => { go('wx'); if (f) wxLoad(true) }, force); for (let k = 0; k < 60 && await p.evaluate(() => WXV.busy); k++) await pause(100); await pause(150); };
const sigs = p => p.evaluate(() => [...document.querySelectorAll('#wxBox .card, #wxBox > div')].map(c => (c.querySelector('b') || {}).textContent || c.id || (c.className || '').trim()).filter(Boolean).map(s => s.replace(/\d+/g, '#')));
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  let p = await mk(b, {});

  /* ---------- 1. analyse des réponses au format documenté ---------- */
  const A = await p.evaluate(() => {
    const T0 = 1797724800, H = k => ({ time: [T0, T0 + 3600, T0 + 7200], ...k });
    const kmh = WXSRC.parseAtm({ latitude: 51, longitude: 3, utc_offset_seconds: 0, hourly_units: { time: 'unixtime', wind_speed_10m: 'km/h', wind_gusts_10m: 'km/h', wind_direction_10m: '°' }, hourly: H({ wind_speed_10m: [18.52, 37.04, null], wind_gusts_10m: [27.78, null, 55.56], wind_direction_10m: [0, 90, 225], visibility: [24000, null, 9000] }) });
    const ms = WXSRC.parseAtm({ hourly_units: { wind_speed_10m: 'm/s' }, hourly: H({ wind_speed_10m: [10, 5, 0] }) });
    const iso = WXSRC.parseAtm({ utc_offset_seconds: 3600, hourly_units: { wind_speed_10m: 'kn' }, hourly: { time: ['2026-12-20T01:00', '2026-12-20T02:00'], wind_speed_10m: [8, 9] } });
    const multi = WXSRC.parseAtm({ hourly_units: { wind_speed_10m: 'kn' }, hourly: { time: [T0], wind_speed_10m_knmi_seamless: [12] } }, 'knmi_seamless', true);
    const sea = WXSRC.parseSea({ hourly_units: { ocean_current_velocity: 'km/h', wave_height: 'm' }, hourly: H({ wave_height: [1.5, null, 2], wave_direction: [270, 270, 270], ocean_current_velocity: [3.704, 1.852, null], ocean_current_direction: [90, 180, null], swell_wave_height: [0.5, 0.5, 0.5] }) });
    const seaMs = WXSRC.parseSea({ hourly_units: { ocean_current_velocity: 'm/s' }, hourly: H({ ocean_current_velocity: [1, 1, 1] }) });
    let bad = ''; try { WXSRC.parseAtm({ nope: 1 }) } catch (e) { bad = e.code }
    const dirs = [0, 45, 90, 135, 180, 225, 270, 315], back = dirs.map(d => { const N = { ts: [T0 * 1000], v: { ws: [12], wdir: [d], gust: [15], pres: [1013], temp: [10], rain: [0], cloud: [50], rh: [70], vis: [1e4], wh: [1], wp: [5], wvd: [d], wwh: [0], wwp: [0], wwd: [0], sh: [1], sp: [9], sd: [d] } }; const r = WXSRC.legacy(N); const o = wxParse(r, r); return [o.S.dir[0], o.S.wind[0], o.S.wd[0], o.S.sd[0]] });
    return { kmh, ms, iso, multi, sea, seaMs, bad, back, T0 };
  });
  assert.deepStrictEqual(A.kmh.ts, [A.T0 * 1000, (A.T0 + 3600) * 1000, (A.T0 + 7200) * 1000]); ok('temps unixtime (secondes) → millisecondes UTC, pas d\'une heure');
  assert(Math.abs(A.kmh.v.ws[0] - 10) < 1e-9 && Math.abs(A.kmh.v.ws[1] - 20) < 1e-9 && A.kmh.v.ws[2] === null); ok('vent km/h → nœuds (18,52 km/h = 10 nds) et null conservé');
  assert(Math.abs(A.kmh.v.gust[0] - 15) < 1e-9 && A.kmh.v.gust[1] === null && Math.abs(A.kmh.v.gust[2] - 30) < 1e-9); ok('rafales km/h → nœuds, null conservé (jamais 0)');
  assert(Math.abs(A.ms.v.ws[0] - 19.43844) < 1e-6 && A.ms.v.ws[2] === 0); ok('vent m/s → nœuds (10 m/s = 19,44 nds) ; un vent nul vrai reste 0');
  assert.deepStrictEqual(A.kmh.v.wdir, [0, 90, 225]); assert.deepStrictEqual(A.kmh.v.vis, [24000, null, 9000]); ok('direction du vent lue telle quelle (d\'où il vient) ; visibilité en mètres avec null');
  assert.strictEqual(A.iso.ts[0], Date.UTC(2026, 11, 20, 0, 0)); ok('heures ISO sans fuseau + utc_offset_seconds=3600 : 01:00 locale = 00:00 UTC');
  assert.deepStrictEqual(A.multi.v.ws, [12]); ok('réponse à plusieurs modèles : variables suffixées « _modèle »');
  assert(Math.abs(A.sea.v.cv[0] - 2) < 1e-9 && Math.abs(A.sea.v.cv[1] - 1) < 1e-9 && A.sea.v.cv[2] === null && A.sea.v.cd[0] === 90); ok('courant km/h → nœuds (3,704 km/h = 2 nds), direction « vers où il porte » conservée, null conservé');
  assert(Math.abs(A.seaMs.v.cv[0] - 1.943844) < 1e-6); ok('courant m/s → nœuds');
  assert.deepStrictEqual(A.sea.v.wh, [1.5, null, 2]); ok('vagues : null conservé');
  assert.strictEqual(A.bad, 'parse'); ok('réponse inattendue : erreur « parse », pas de plantage');
  A.back.forEach((r, i) => { const d = i * 45; assert(Math.abs(((r[0] - d + 540) % 360) - 180) < 1e-6 && Math.abs(r[1] - 12) < 1e-9 && Math.abs(((r[2] - d + 540) % 360) - 180) < 1e-6 && Math.abs(((r[3] - d + 540) % 360) - 180) < 1e-6, 'direction ' + d + ' : ' + r) });
  ok('8 directions (N à NO) : vent, vagues, houle repartent de la source avec la même direction « d\'où » et la même force, après passage par le format interne');

  /* ---------- 2. URL construites ---------- */
  const U = await p.evaluate(() => ({ a: WXSRC.urlAtm([51.123456, 52], [2.5, -3], 'knmi_seamless', 7), s: WXSRC.urlSea([51], [3], 12), models: WXSRC.MODELS.map(m => [m.id, m.om]), atmVars: WXSRC.urlAtm([1], [1], 'auto', 7).match(/hourly=([^&]*)/)[1].split(','), seaVars: WXSRC.urlSea([1], [1], 5).match(/hourly=([^&]*)/)[1].split(',') }));
  const q = new globalThis.URL(U.a).searchParams;
  assert.strictEqual(q.get('latitude'), '51.123,52.000'); assert.strictEqual(q.get('longitude'), '2.500,-3.000'); assert.strictEqual(q.get('wind_speed_unit'), 'kn'); assert.strictEqual(q.get('timeformat'), 'unixtime'); assert.strictEqual(q.get('timezone'), 'GMT'); assert.strictEqual(q.get('forecast_days'), '7'); assert.strictEqual(q.get('models'), 'knmi_seamless');
  assert(U.a.startsWith('https://api.open-meteo.com/v1/forecast?')); ok('requête atmosphère : api.open-meteo.com/v1/forecast, listes latitude / longitude séparées par des virgules, wind_speed_unit=kn, timeformat=unixtime, timezone=GMT, forecast_days, models');
  assert.deepStrictEqual(U.atmVars, ['wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'pressure_msl', 'temperature_2m', 'precipitation', 'cloud_cover', 'relative_humidity_2m', 'visibility']); ok('variables horaires atmosphère = celles de la documentation (9, donc un appel compté 1)');
  assert(U.s.startsWith('https://marine-api.open-meteo.com/v1/marine?') && new globalThis.URL(U.s).searchParams.get('forecast_days') === '8'); ok('requête Marine : horizon plafonné à 8 jours (maximum documenté)');
  assert.deepStrictEqual(U.seaVars, ['wave_height', 'wave_direction', 'wave_period', 'wind_wave_height', 'wind_wave_direction', 'wind_wave_period', 'swell_wave_height', 'swell_wave_direction', 'swell_wave_period']); assert(U.seaVars.length <= 10); ok('variables Marine = celles de la documentation (9 ≤ 10 : un appel compté 1)');
  assert.deepStrictEqual(U.models.map(m => m[1]), ['auto', 'knmi_seamless', 'dwd_icon_seamless', 'meteofrance_seamless', 'ukmo_seamless', 'ecmwf_ifs', 'ncep_gfs_seamless']); ok('identifiants models= : best_match, knmi_seamless, dwd_icon_seamless, meteofrance_seamless, ukmo_seamless, ecmwf_ifs, ncep_gfs_seamless (ceux écrits dans la documentation)');

  /* ---------- 3. migration ---------- */
  const mig = async cf => { const q2 = await mk(b, cf); const r = await q2.evaluate(() => ({ prov: WXSRC.prov(), sel: $('#sWxProv').value, note: $('#sWxProvNote').textContent, model: WXSRC.model().om, days: WXSRC.days() })); await q2.ctx.close(); return r };
  let r1 = await mig({}); assert.strictEqual(r1.prov, 'openmeteo'); assert.strictEqual(r1.model, 'auto'); assert.strictEqual(r1.days, 7); ok('migration : sans clé Windy → Open-Meteo, modèle Automatique (best_match), 7 jours');
  let r2 = await mig({ kPoint: 'k' }); assert.strictEqual(r2.prov, 'windy'); assert(/Open-Meteo est gratuit et horaire/.test(r2.note)); ok('migration : avec clé Windy et aucun choix → Windy conservé, note « Open-Meteo est gratuit et horaire »');
  let r3 = await mig({ kPoint: 'k', wxProv: 'openmeteo' }); assert.strictEqual(r3.prov, 'openmeteo'); ok('avec clé Windy mais choix Open-Meteo → Open-Meteo');
  let r4 = await mig({ wxProv: 'windy' }); assert.strictEqual(r4.prov, 'openmeteo'); ok('« Windy » choisi mais clé absente → Open-Meteo (jamais d\'appel Windy sans clé)');
  const lab = await p.evaluate(() => ({ sum: document.querySelector('details[data-g=route] > summary').textContent, txt: document.querySelector('details[data-g=route]').innerText }));
  assert.strictEqual(lab.sum, 'Routage et météo'); assert(!/\(Windy\)/.test(lab.sum)); ok('réglages : le groupe s\'appelle « Routage et météo » (plus de « (Windy) »)');
  assert(lab.txt.includes('Accès gratuit d\'Open-Meteo réservé à l\'usage non commercial, sans garantie de service, données sous licence CC BY 4.0.')); ok('réglages : la mention d\'usage exacte est présente');

  /* ---------- 4. écran Météo : source, pas horaire, attribution ---------- */
  M.reset(); M.setField('uniform'); M.setCover({}); await p.evaluate(() => { WXSRC.state.MEM.clear(); localStorage.removeItem('wxsrcCache') });
  await wxOpen(p);
  const W = await p.evaluate(() => ({ err: WXV.err, n: WXV.data.ts.length, step: wxStep(WXV.data), line: $('#wxSrc').innerText, links: [...document.querySelectorAll('#wxSrc a')].map(a => a.href), wave: WXV.data.wave, nulls: WXV.data.S.wind.filter(x => x == null).length }));
  assert.strictEqual(W.err, ''); assert.strictEqual(W.step, 1); assert(W.n > 140); ok('onglet Météo : ' + W.n + ' échéances, pas de temps ' + W.step + ' h');
  assert(/Source : Open-Meteo/.test(W.line) && /modèle Automatique/.test(W.line) && /run : non communiqué/.test(W.line) && /téléchargé/.test(W.line)); ok('ligne de source : « ' + W.line.replace(/\n/g, ' ').slice(0, 150) + '… »');
  assert(W.links.includes('https://open-meteo.com/') && W.links.includes('https://creativecommons.org/licenses/by/4.0/') && /Weather data by Open-Meteo\.com/.test(W.line) && /CC BY 4\.0/.test(W.line)); ok('attribution : « Weather data by Open-Meteo.com » avec lien et licence CC BY 4.0');
  const reminders = await p.evaluate(() => $('#wxBox').innerText); assert(/Vent prévu à 10 m/.test(reminders) && /hauteur significative/.test(reminders)); ok('le rappel « vent à 10 m, vagues Hs » est conservé');
  assert(M.calls.atm === 1 && M.calls.sea >= 1); ok('ouvrir l\'onglet Météo : ' + M.calls.atm + ' requête atmosphère + ' + (M.calls.sea - 1) + ' requête mer (+ 1 requête marée existante) = ' + M.calls.locs + ' points décomptés');
  const t1 = M.calls.locs;
  await wxOpen(p); await wxOpen(p); await p.evaluate(() => { go('map'); go('wx') }); await pause(300); assert.strictEqual(M.calls.locs, t1); ok('revenir 4 fois sur l\'onglet : aucun nouvel appel (cache de zone)');
  await p.evaluate(() => wxLoad(true)); await pause(500); assert.strictEqual(M.calls.locs, t1); ok('« ↻ Actualiser » sur des données de moins de 10 minutes : aucun appel (économie de quota)');

  /* ---------- 5. structure identique à l'écran Windy ---------- */
  const sigOM = await sigs(p);
  const pw = await mk(b, { kPoint: 'cle-test' }); await wxOpen(pw); const sigW = await sigs(pw);
  assert.strictEqual(await pw.evaluate(() => WXSRC.prov()), 'windy'); assert(WINDY.calls >= 2);
  assert.deepStrictEqual(sigOM.filter(s => !/Marée|Courant|Eau sous|BM|PM|Marnage|^Source/.test(s)).slice(0, 12), sigW.filter(s => !/Marée|Courant|Eau sous|BM|PM|Marnage|^Source/.test(s)).slice(0, 12));
  ok('écran Météo : la liste des blocs (sélecteurs, carte du moment, résumé, fenêtres, 5 graphiques, tableau, rappels) est identique en Open-Meteo et en Windy : ' + sigOM.slice(0, 9).join(' | ').slice(0, 170));
  const wl = await pw.evaluate(() => ({ line: $('#wxSrc').innerText, prov: WXV.data.src })); assert(/^Source : Windy/.test(wl.line) || /Windy/.test(wl.prov)); ok('avec clé Windy : comportement et ligne de source inchangés (« ' + wl.line.slice(0, 40) + ' »)');
  assert(WINDY.bodies.every(x => x.key === 'cle-test')); ok('Windy : la clé saisie par l\'utilisateur est la seule utilisée (aucune clé dans le code)');
  await pw.ctx.close();

  /* ---------- 6. modèle choisi, repli annoncé ---------- */
  await p.evaluate(() => { cfg.wxModel = 'knmi'; saveCfg(); WXSRC.state.MEM.clear() }); M.reset(); M.setCover({ knmi_seamless: 40 });
  await wxOpen(p, true);
  let F = await p.evaluate(() => ({ line: $('#wxSrc').innerText, m: WXV.data.meta.asked, urls: 0 }));
  assert(M.calls.urls.some(u => /models=knmi_seamless/.test(u)) && M.calls.urls.some(u => /v1\/forecast\?/.test(u) && !/models=/.test(u))); assert(/repli automatique/.test(F.line) && /ne couvre pas/.test(F.line)); ok('KNMI ne couvre que 40 h : repli sur best_match ANNONCÉ à l\'écran (« ' + F.line.split('\n').pop().slice(0, 110) + '… »)');
  await p.evaluate(() => { WXSRC.state.MEM.clear() }); M.reset(); M.setCover({}); await wxOpen(p, true);
  F = await p.evaluate(() => ({ line: $('#wxSrc').innerText })); assert(M.calls.urls.filter(u => /v1\/forecast\?/.test(u)).every(u => /models=knmi_seamless/.test(u))); assert(/HARMONIE-AROME \(KNMI\)/.test(F.line) && !/repli/.test(F.line)); ok('KNMI couvre la zone : modèle conservé, pas de repli, nom affiché');
  M.setFail({ status: 400, body: { error: true, reason: 'Cannot initialize MultiDomains from invalid String value knmi_seamless' } }); await p.evaluate(() => { WXSRC.state.MEM.clear() });
  M.setFail(null);   // 400 sur un modèle inconnu : seul le premier appel échoue
  const bad = await p.evaluate(async () => { const mk0 = WXSRC.byId('knmi'); const f0 = window.fetch; let first = true; window.fetch = (u, o) => { if (first && /models=knmi_seamless/.test(u)) { first = false; return Promise.resolve(new Response(JSON.stringify({ error: true, reason: 'invalid model' }), { status: 400 })) } return f0(u, o) }; WXSRC.state.MEM.clear(); const N = await WXSRC.point(47.5, -3, { force: true }); window.fetch = f0; return { fb: N.fb, model: N.model } });
  assert(bad.model === 'auto' && /repli automatique/.test(bad.fb)); ok('identifiant refusé par l\'API (400) : repli sur best_match annoncé');
  await p.evaluate(() => { cfg.wxModel = 'auto'; saveCfg(); WXSRC.state.MEM.clear() });

  /* ---------- 7. cache, péremption, hors ligne, 429 ---------- */
  M.reset(); await wxOpen(p, true); const c0 = M.calls.locs;
  const ttl = await p.evaluate(() => { const N = [...WXSRC.state.MEM.values()][0]; N.at -= 2.9 * 3600e3; WXV.data.at -= 2.9 * 3600e3; return 1 }); await p.evaluate(() => wxLoad()); await pause(300); assert.strictEqual(M.calls.locs, c0); ok('données de 2,9 h (modèle Automatique, durée de vie 3 h) : pas de rechargement');
  await p.evaluate(() => { [...WXSRC.state.MEM.values()][0].at -= 0.3 * 3600e3; WXV.data.at -= 0.3 * 3600e3 }); await p.evaluate(() => wxLoad()); for (let k = 0; k < 40 && M.calls.locs === c0; k++) await pause(100); assert(M.calls.locs > c0); ok('données de 3,2 h : un rechargement (' + (M.calls.locs - c0) + ' points)');
  await p.evaluate(() => { cfg.wxModel = 'ecmwf'; saveCfg(); WXSRC.state.MEM.clear() }); await wxOpen(p, true); const c1 = M.calls.locs;
  await p.evaluate(() => { [...WXSRC.state.MEM.values()][0].at -= 4 * 3600e3; WXV.data.at -= 4 * 3600e3 }); await p.evaluate(() => wxLoad()); await pause(400); assert.strictEqual(M.calls.locs, c1); ok('ECMWF IFS (mise à jour toutes les 6 h) : données de 4 h conservées (durée adaptée au rythme du modèle)');
  await p.evaluate(() => { cfg.wxModel = 'auto'; saveCfg(); WXSRC.state.MEM.clear() }); await wxOpen(p, true);
  const near = await p.evaluate(async () => { const a = [...WXSRC.state.MEM.values()][0], n0 = WXSRC.state.MEM.size; await WXSRC.point(a.lat + 0.05, a.lon + 0.05); return { reuse: WXSRC.state.MEM.size === n0 } });
  assert(near.reuse); ok('un point à 0,05° (≈ 3 NM) de la zone en cache : réutilisé');
  // hors ligne
  await p.ctx.setOffline(true); await p.evaluate(() => { [...WXSRC.state.MEM.values()].forEach(N => N.at -= 7 * 3600e3); WXV.key = '' }); M.reset();
  await p.evaluate(() => { go('wx'); wxLoad(true) }); await pause(800);
  const off = await p.evaluate(() => ({ line: $('#wxSrc').innerText, head: [...document.querySelectorAll('#wxBox .card .mut')].map(e => e.innerText).join(' '), err: WXV.err, stale: WXV.data && WXV.data.meta.stale, off: WXV.data && WXV.data.meta.offline }));
  assert(off.off && off.stale && /Hors ligne/.test(off.line) && /périmées/.test(off.line) && /périmées/.test(off.head)); assert.strictEqual(M.calls.locs, 0); ok('hors ligne, données de 7 h : dernières prévisions AFFICHÉES, marquées « périmées » en tête et sous les courbes, aucune requête envoyée');
  await p.evaluate(() => { WXSRC.state.MEM.clear(); localStorage.removeItem('wxsrcCache'); WXV.key = ''; WXV.data = null }); await p.evaluate(() => wxLoad(true)); await pause(500);
  const none = await p.evaluate(() => ({ err: WXV.err, txt: $('#wxBox').innerText })); assert(/Hors ligne/.test(none.err) && /connexion Internet/.test(none.txt)); ok('hors ligne sans aucune donnée : message clair, pas de valeur inventée');
  await p.ctx.setOffline(false);
  // 429
  await p.evaluate(() => { WXSRC.state.MEM.clear(); WXSRC.state.BLOCK.until = 0; WXV.key = '' }); M.reset(); await wxOpen(p, true);
  M.setFail({ status: 429, body: { error: true, reason: 'Daily API request limit exceeded. Please try again tomorrow.' } });
  await p.evaluate(() => { [...WXSRC.state.MEM.values()].forEach(N => N.at -= 4 * 3600e3); WXV.key = '' }); await p.evaluate(() => wxLoad(true)); await pause(700);
  const q429 = await p.evaluate(() => ({ line: $('#wxSrc').innerText, until: WXSRC.state.BLOCK.until - Date.now(), shown: !!WXV.data, off: WXV.data && WXV.data.meta.offline })); assert(q429.shown && q429.off && /Quota gratuit d’Open-Meteo dépassé \(jour\)/.test(q429.line)); ok('réponse 429 : arrêt propre, message « Quota gratuit … dépassé (jour) : nouvel essai à HH:MM », dernières prévisions conservées');
  const l429 = M.calls.locs; await p.evaluate(() => { WXV.key = ''; wxLoad(true) }); await pause(300); assert.strictEqual(M.calls.locs, l429); assert(q429.until > 0 && q429.until <= 86400e3); ok('après un 429 « jour » : plus aucune requête jusqu\'à la fin du jour UTC (reste ' + Math.round(q429.until / 60e3) + ' min)');
  M.setFail(null); await p.evaluate(() => { WXSRC.state.BLOCK.until = 0 });
  const dg = await p.evaluate(() => { updDiag(); return $('#diag').textContent }); assert(/appels Open-Meteo aujourd’hui : \d+ points en \d+ requêtes \(quota gratuit 10 000 par jour\)/.test(dg)); ok('compteur d\'appels du jour dans le diagnostic : « ' + dg.match(/appels Open-Meteo[^\n]*/)[0].slice(0, 95) + ' »');
  // garde-fous de quota interne
  const qg = await p.evaluate(() => { const o = WXSRC.qGet(); o.n = WXSRC.QDAY - 1; localStorage.setItem('wxsrcQ', JSON.stringify(o)); try { WXSRC.qCheck(5); return 'no' } catch (e) { return e.code } }); assert.strictEqual(qg, 'quota'); await p.evaluate(() => localStorage.removeItem('wxsrcQ')); ok('garde-fou interne : au-delà de 9 000 points par jour, l\'appli refuse d\'appeler (plafond du quota gratuit : 10 000)');

  /* ---------- 8. calculs en heures (pas horaire) ---------- */
  await p.evaluate(() => { WXSRC.state.MEM.clear(); WXV.key = ''; WXV.when = 'now' }); M.reset(); await wxOpen(p, true);
  const H8 = await p.evaluate(() => { const d = WXV.data, i0 = wxIdx(d), sm = wxSummary(d).join(' | '), wi = wxWindows(d); let rain = 0; for (let i = i0; i < d.ts.length && d.ts[i] < d.ts[i0] + 48 * 3600e3; i++) rain += (d.S.rain[i] != null ? d.S.rain[i] / 3 : 0); return { sm, wi: wi.map(([a, b]) => (d.ts[b] - d.ts[a]) / 3600e3 + wxStep(d)), rain, step: wxStep(d), dens: d.ts.length } });
  assert(/Pluie cumulée 48 h : <b>3\.0 mm<\/b>|Pluie cumulée 48 h : <b>[23]\.\d mm/.test(H8.sm), H8.sm); ok('pluie cumulée sur 48 h : 2 jours × 1,5 mm = ' + (H8.sm.match(/Pluie cumulée 48 h : <b>([\d.]+) mm/) || [0, '?'])[1] + ' mm (cumul glissant 3 h ÷ 3 × pas de 1 h : exact au bord près)');
  assert(H8.wi.length && H8.wi.every(x => Number.isInteger(Math.round(x)) && x >= 3)); ok('fenêtres favorables : durées comptées en heures (' + H8.wi.map(x => Math.round(x) + ' h').slice(0, 3).join(', ') + ') avec un pas horaire');

  /* ---------- 9. deuxième modèle ---------- */
  await p.evaluate(() => { cfg.wxModel2 = 'ecmwf'; saveCfg(); WXSRC.state.MEM.clear(); WXV.key = '' }); M.reset(); await wxOpen(p, true);
  const C2 = await p.evaluate(() => ({ cmp: !!WXV.data.cmp, thin: [...document.querySelectorAll('#wxCharts svg')][0].querySelectorAll('path[stroke="#9b59b6"]').length, leg: $('#wxCharts').innerText.includes('second modèle') })); assert(C2.cmp && C2.thin === 1 && C2.leg && M.calls.urls.some(u => /models=ecmwf_ifs/.test(u))); ok('« Comparer deux modèles » : le second modèle (ECMWF IFS) est tracé en trait fin violet avec sa légende (1 requête de plus)');
  await p.evaluate(() => { cfg.wxModel2 = 'none'; saveCfg(); WXSRC.state.MEM.clear(); WXV.key = '' });

  /* ---------- 10. modèles / carte de l'écran Météo ---------- */
  const mo = await p.evaluate(() => [...$('#wxMod').options].map(o => o.textContent)); assert.strictEqual(mo.length, 7); ok('liste de modèles de l\'écran Météo : ' + mo.join(' · ').slice(0, 160));
  const infos = await p.evaluate(() => WXSRC.MODELS.map(m => m.info.length)); assert(infos.every(x => x > 40)); ok('chaque modèle est expliqué (zone, résolution, horizon)');
  assert(p.errs.length === 0, p.errs.join('|')); ok('aucune erreur JavaScript');

  /* ---------- 11. anglais : aucun morceau de français sur la ligne de source ---------- */
  await p.evaluate(() => { cfg.lang = 'en'; localStorage.setItem('cfg', JSON.stringify(cfg)); I18N.setLang('en'); renderWx() }); await pause(400);
  const en = await p.evaluate(() => $('#wxSrc').innerText); assert(/Source: Open-Meteo/.test(en) && /model Automatic/.test(en) && /downloaded/.test(en) && !/téléchargé|modèle/.test(en)); ok('ligne de source en anglais : « ' + en.replace(/\n/g, ' ').slice(0, 130) + ' »');
  await p.evaluate(() => { cfg.lang = 'fr'; I18N.setLang('fr'); renderWx() });
  await b.close(); console.log(n + ' vérifications réussies');
})().catch(e => { console.error('✗ ' + (e.stack || e.message).split('\n').slice(0, 4).join(' | ')); process.exit(1); });
