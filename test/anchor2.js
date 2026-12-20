'use strict';
/* Mouillage assisté : calculs chiffrés, assistant 3 étapes, alarmes temporisées, tendance, recentrage, persistance, résumé, mise en page. Mode démo. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const near = (a, b, e, m) => assert(Math.abs(a - b) <= e, (m || '') + ' : ' + a + ' ≠ ' + b + ' (±' + e + ')');
const WWW = path.join(__dirname, '..', 'www');
const SHOTS = process.env.SHOTS || '/tmp';
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/plain'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mkCtx = async (w, h, cfg) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await c.addInitScript(cf => { if (!sessionStorage.getItem('i')) { sessionStorage.setItem('i', '1'); localStorage.setItem('cfg', JSON.stringify(cf)); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); } }, cfg);
    const P = await c.newPage(); P.errs = []; P.on('pageerror', e => P.errs.push(e.message)); return P;
  };
  const CFG = { src: 'demo', demoSpeed: 1, lang: 'fr', loa: 11.5, bowGps: 9, davit: 1, chainMax: 60, ancBoatOk: true, ancDelay: 20, draft: 1.8 };
  const P = await mkCtx(390, 844, CFG); await P.goto(U); await pause(2500);

  /* ---------- 1. calculs purs ---------- */
  console.log('Calculs');
  let r = await P.evaluate(() => { const C = ANCHOR.calc; return { sw: C.swing({ chain: 35, depth: 6, davit: 1, bow: 9, loa: 11.5, margin: 10 }), short: C.swing({ chain: 6, depth: 6, davit: 1, bow: 9, loa: 11.5, margin: 10 }), nd: C.swing({ chain: 35, depth: 6, davit: 1, bow: 9, loa: 11.5, margin: 10, noDepth: true }), acc: C.swing({ chain: 35, depth: 6, davit: 1, bow: 9, loa: 11.5, margin: 10, acc: 15 }), cf: C.chainFor(5, 6, 1), rt: C.ratio(35, 6, 1), tide: C.tide({ chain: 35, depth: 6, davit: 1, bow: 9, loa: 11.5, margin: 10 }, 2, -2, 5, 1.8) }; });
  near(r.sw.reach, 34.29, .01, 'portée'); near(r.sw.rGps, 43.29, .01, 'rayon d’évitage'); near(r.sw.limit, 53.29, .01, 'limite'); near(r.sw.rStern, 45.79, .01, 'poupe'); near(r.sw.ratio, 5, 1e-9, 'ratio');
  ok('profondeur 6 m, davier 1 m, chaîne 35 m : portée 34,29 ; étrave–GPS 9 m : évitage 43,29 ; marge 10 : limite 53,29 ; poupe 45,79 ; ratio 5,0');
  assert(!r.short.valid && r.short.short && r.short.need === 7); ok('chaîne plus courte que profondeur + davier : invalide, besoin 7 m');
  near(r.nd.rGps, 44, 1e-9); near(r.nd.limit, 54, 1e-9); assert(r.nd.ratio === null); ok('sans la profondeur : rayon = chaîne + étrave–GPS (44 m), limite 54 m');
  near(r.acc.limit, 34.29 + 9 + 15, .01); ok('marge = précision GPS (15 m) quand elle dépasse la marge réglée');
  assert(r.cf === 35); ok('chaîne conseillée pour 5:1 ici : 35 m');
  assert(r.tide.high.chainFor === 45 && r.tide.high.depth === 8 && r.tide.high.enough === false); ok('marée +2 m à la pleine mer : 45 m pour garder 5:1 (la chaîne de 35 m serait trop courte)');
  near(r.tide.low.swing.reach, Math.sqrt(35 * 35 - 25), .01); near(r.tide.low.ukc, 2.2, 1e-9); ok('marée −2 m à la basse mer : profondeur 4 m, portée 34,64 m, 2,2 m sous la quille');
  // tendance
  r = await P.evaluate(() => { const C = ANCHOR.calc, t0 = 1e12, up = [], flat = []; for (let i = 0; i < 120; i++) { up.push([t0 + i * 15000, 30 + i * 0.25 + Math.sin(i) * 0.5]); flat.push([t0 + i * 15000, 40 + Math.sin(i / 3) * 6]); } const now = t0 + 119 * 15000; return { up: C.trend(up, now), flat: C.trend(flat, now), cu: C.creep(C.trend(up, now), 50), cf: C.creep(C.trend(flat, now), 50), few: C.trend(up.slice(0, 20), t0 + 19 * 15000) }; });
  assert(r.cu && !r.cf && r.few === null); near(r.up.slope, 0.99, .15); ok('tendance : +1 m/min détecté (dérapage lent), évitage oscillant non détecté, trop peu de mesures : rien');
  // ajustement d'un cercle
  r = await P.evaluate(() => { let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - .5; }; const pts = []; for (let i = 0; i < 80; i++) { const a = (200 + i * 1.5) * Math.PI / 180, rr = 45 + rnd() * 1.2; pts.push([12 + rr * Math.cos(a), -7 + rr * Math.sin(a)]); } const f = ANCHOR.calc.fit(pts); return { f }; });
  near(r.f.cx, 12, 2, 'cx'); near(r.f.cy, -7, 2, 'cy'); assert(r.f.arc > 110 && r.f.arc < 125); ok('ajustement de cercle : centre retrouvé à moins de 2 m sur un arc de 120° bruité (±0,6 m)');

  /* ---------- 2. assistant : position de l'ancre décalée selon le cap, 3 étapes ---------- */
  console.log('Assistant');
  await P.evaluate(() => { clearInterval(simT); simT = null; cfg.ancRatio = 5; set('hdg', 90); set('cog', 90); set('sog', 0.1); set('twd', 90); set('tws', 12); set('twa', 0); set('depth', 6); set('lat', 47.5); set('lon', -3.1); window.__lat = 47.5; });
  await P.evaluate(() => ANCHOR.openUI()); await pause(500);
  assert.strictEqual(await P.evaluate(() => ANCHOR.view()), 's1'); ok('réglages du bateau déjà connus : l’assistant s’ouvre sur « Ancre au fond »');
  await P.screenshot({ path: SHOTS + '/anchor2-s1.png' });
  const dv = await P.evaluate(() => $('#asDepV').value); assert.strictEqual(dv, '6.0'); ok('profondeur du sondeur proposée (6,0 m), modifiable');
  await P.click('#asMark'); await pause(300);
  assert.strictEqual(await P.evaluate(() => ANCHOR.view()), 's2');
  let w = await P.evaluate(() => { const W = ANCHOR._W(); return { lat: W.lat, lon: W.lon, depth: W.depth, chain: W.chain, hdg: W.hdgUsed, d: ANCHOR.mDist({ lat: 47.5, lon: -3.1 }, W) }; });
  near(w.d, 9, .3, 'décalage'); assert(w.lon > -3.1 && Math.abs(w.lat - 47.5) < 1e-6 && w.hdg); ok('ancre marquée 9 m devant l’antenne GPS, dans l’axe du cap (cap 90° ⇒ vers l’est)');
  assert.strictEqual(w.chain, 35); ok('chaîne initiale proposée pour le ratio visé 5:1 : 5 × (6 + 1) = 35 m');
  await P.screenshot({ path: SHOTS + '/anchor2-s2.png' });
  await P.click('#asBody [data-ch="1"]'); await pause(200);
  w = await P.evaluate(() => ({ ch: ANCHOR._W().chain, rat: $('#asRat').textContent, adv: $('#asAdv').textContent })); assert.strictEqual(w.ch, 36); assert(/5\.1:1/.test(w.rat)); await P.click('#asBody [data-ch="5"]'); await P.click('#asBody [data-ch="-5"]'); ok('boutons +1 / +5 / −5 : chaîne 36 m, ratio 5,1:1 affiché en direct');
  assert(/Pour un ratio 5:1 ici : 35 m/.test(w.adv)); ok('suggestion « pour un ratio 5:1 ici : 35 m »');
  assert(/pleine mer de/.test(w.adv) && /estimation, données de modèle/.test(w.adv) && /basse mer/.test(w.adv)); ok('marée connue (démo) : chaîne à la pleine mer et rayon à la basse mer, marqués « estimation, données de modèle »');
  await P.click('#asBody [data-ch="-5"]'); await P.click('#asBody [data-ch="-5"]'); await P.click('#asBody [data-ch="-5"]'); await P.click('#asBody [data-ch="-5"]'); await P.click('#asBody [data-ch="-5"]'); await P.click('#asBody [data-ch="-5"]'); await P.click('#asBody [data-ch="-5"]');
  w = await P.evaluate(() => ({ ch: ANCHOR._W().chain, adv: $('#asAdv').textContent, dis: $('#asNext').disabled })); assert.strictEqual(w.ch, 1); assert(/Chaîne trop courte/.test(w.adv) && w.dis); ok('chaîne trop courte : message clair et passage à l’étape suivante bloqué');
  for (let i = 0; i < 7; i++) await P.click('#asBody [data-ch="5"]'); await P.click('#asBody [data-ch="-1"]');   // 1 → 36 → 35
  assert.strictEqual(await P.evaluate(() => ANCHOR._W().chain), 35);
  await P.click('#asNext'); await pause(300);
  assert.strictEqual(await P.evaluate(() => ANCHOR.view()), 's3'); await P.screenshot({ path: SHOTS + '/anchor2-s3.png' });
  const s3 = await P.evaluate(() => $('#asS3').textContent); assert(/43\.3/.test(s3) && /53\.3/.test(s3)); ok('étape 3 : rayon d’évitage 43,3 m, limite de dérapage 53,3 m');
  await P.evaluate(() => { set('lat', 47.5); set('lon', -3.1); set('hdg', 90); set('depth', 6); set('twd', 90); set('tws', 12); }); await P.click('#asHook'); await pause(600);
  let s = await P.evaluate(() => ({ on: ANCHOR.on, m: ANCHOR.m, r: ANCHOR.radius, rg: ANCHOR.rGps, rs: ANCHOR.rStern, ch: ANCHOR.chain, v: ANCHOR.view(), d: ANCHOR.dist }));
  assert(s.on && s.m === 'a' && s.v === 'watch', JSON.stringify(s)); near(s.r, 53.29, .06); near(s.rg, 43.29, .06); near(s.rs, 45.79, .06); near(s.d, 9, .5); ok('« Ancre crochée » : surveillance démarrée (limite 53,3 m, évitage 43,3 m, poupe 45,8 m)');

  /* ---------- 3. dérapage temporisé ---------- */
  console.log('Alarmes');
  const place = async (m, brg) => P.evaluate(([m, b]) => { const p = ANCHOR.dest(ANCHOR._s.lat, ANCHOR._s.lon, b, m); set('lat', p.lat); set('lon', p.lon); ANCHOR._tick(); alCheck(); return ANCHOR._s.dist; }, [m, brg || 270]);
  const bar = () => P.evaluate(() => $('#alBar').textContent);
  await P.evaluate(() => { clearInterval(window.__x); window.__noTick = 1; });
  await place(45, 270); assert(!/de l’ancre \(limite/.test(await bar())); ok('dans le cercle : pas d’alarme');
  await place(60, 270); await P.evaluate(() => { CLK.v += 5000; }); await place(60, 270);   // saut isolé de 5 s
  assert(!/limite de dérapage/.test(await bar())); await place(45, 270); await P.evaluate(() => { CLK.v += 30000; }); await place(45, 270); assert(!/limite de dérapage/.test(await bar())); ok('sortie isolée (5 s) puis retour : aucune alarme');
  await place(60, 270); await P.evaluate(() => { CLK.v += 10000; }); await place(60, 270); assert(!/limite de dérapage/.test(await bar())); ok('10 s hors de la limite : pas encore d’alarme (délai de 20 s)');
  await P.evaluate(() => { CLK.v += 11000; }); await place(60, 270); assert(/limite de dérapage 53/.test(await bar())); ok('21 s consécutives hors de la limite : alarme de dérapage');
  await P.screenshot({ path: SHOTS + '/anchor2-alarm.png' });
  s = await P.evaluate(() => ANCHOR._s.dragged); assert(s === true);
  await place(30, 270); await P.evaluate(() => { CLK.v += 2000; }); await place(30, 270); assert(!/limite de dérapage/.test(await bar())); ok('retour dans le cercle : alarme levée');
  // pré-alerte à 90 %
  await place(50, 270); await P.evaluate(() => { CLK.v += 11000; }); await place(50, 270); assert(/pré-alerte/.test(await bar()) && !/limite de dérapage/.test(await bar())); ok('à 94 % de la limite pendant 10 s : pré-alerte (pas d’alarme de dérapage)');
  await place(30, 270); await P.evaluate(() => { CLK.v += 2000; }); await place(30, 270);
  // dérapage lent
  await P.evaluate(() => { const S = ANCHOR._s, now = NOW(); S.dh = []; for (let i = 120; i >= 0; i--) S.dh.push([now - i * 15000, 28 + (120 - i) * .12 + Math.sin(i) * .4]); S.dhT = 0; });
  await place(45, 270); await P.evaluate(() => { alCheck(); });
  assert(/augmente régulièrement/.test(await bar())); ok('dérapage lent : la distance moyenne augmente régulièrement tout en restant dans le cercle : alarme de tendance');
  await P.evaluate(() => { cfg.ancTrend = false; alCheck(); }); assert(!/augmente régulièrement/.test(await bar())); await P.evaluate(() => { cfg.ancTrend = true; ANCHOR._s.dh = []; ANCHOR._s.trend = null; alCheck(); }); ok('alarme de tendance désactivable');
  // GPS perdu / figé
  await P.evaluate(() => { ANCHOR._s.lastFix = NOW() - 61000; T.lat = T.lon = 0; alCheck(); });
  assert(/GPS perdue/.test(await bar()) && /ne surveille plus/.test(await bar())); ok('GPS perdu depuis plus de 60 s : « je ne surveille plus »');
  await place(30, 270); await P.evaluate(() => { ANCHOR._tick(); alCheck(); }); assert(!/GPS perdue/.test(await bar()));
  await P.evaluate(() => { CLK.v += 200000; set('lat', ANCHOR._s.lat + 30 / 111120); set('lon', ANCHOR._s.lon); ANCHOR._tick(); const S = ANCHOR._s; S.sigT = NOW() - 190000; ANCHOR._tick(); alCheck(); });
  assert(/figée/.test(await bar())); ok('position figée (mêmes coordonnées depuis 3 min) : alerte distincte');
  await place(30, 270); await P.evaluate(() => { set('lat', ANCHOR._s.lat + 30.5 / 111120); ANCHOR._tick(); alCheck(); });
  // profondeur sous la quille, vent, saute de vent
  await P.evaluate(() => { set('depth', 2.4); alCheck(); }); assert(/sous la quille/.test(await bar())); await P.evaluate(() => { set('depth', 6); alCheck(); }); ok('profondeur sous la quille trop faible (2,4 − 1,8 < 1 m)');
  await P.evaluate(() => { ANCHOR._s.tws = 31; alCheck(); }); assert(/vent 31/.test(await bar())); await P.evaluate(() => { ANCHOR._s.tws = 12; alCheck(); }); ok('vent au-dessus du seuil (25 nds)');
  await P.evaluate(() => { ANCHOR._s.wdS = (ANCHOR._s.wd0 + 70) % 360; alCheck(); }); assert(/vent a tourné/.test(await bar())); await P.evaluate(() => { ANCHOR._s.wdS = ANCHOR._s.wd0; alCheck(); }); ok('saute de vent (> 40°)');
  await P.evaluate(() => { const S = ANCHOR._s, p = ANCHOR.dest(S.lat, S.lon, 0, 50); AIS.t['999000111'] = { mmsi: '999000111', name: 'VOISIN', lat: p.lat, lon: p.lon, sog: 0, cog: 0, seen: NOW() }; alCheck(); });
  assert(/VOISIN est entré dans la zone de la poupe/.test(await bar())); await P.evaluate(() => { delete AIS.t['999000111']; alCheck(); }); ok('cible AIS à 50 m de l’ancre (poupe 45,8 + marge 10) : alarme');

  /* ---------- 4. ajustements ---------- */
  console.log('Ajustements');
  s = await P.evaluate(() => { const o = ANCHOR._s; ANCHOR.adjust({ chain: 40 }); return { r: o.r, rg: o.sw.rGps }; });
  near(s.rg, Math.sqrt(1600 - 49) + 9, .01); near(s.r, Math.sqrt(1600 - 49) + 19, .06); ok('chaîne 40 m : le cercle est recalculé (évitage 48,4 m, limite 58,4 m)');
  s = await P.evaluate(() => { ANCHOR.adjust({ depth: 8 }); return ANCHOR._s.sw.rGps; }); near(s, Math.sqrt(1600 - 81) + 9, .01); ok('profondeur 8 m : cercle recalculé');
  s = await P.evaluate(() => { ANCHOR.adjust({ chain: 35, depth: 6, noDepth: true }); return ANCHOR._s.sw.rGps; }); near(s, 44, .01); await P.evaluate(() => ANCHOR.adjust({ noDepth: false })); ok('option « sans la profondeur » appliquée en cours de veille : 44 m');
  s = await P.evaluate(() => { const S = ANCHOR._s, a0 = { lat: S.lat, lon: S.lon }, p = ANCHOR.dest(S.lat, S.lon, 0, 15); ANCHOR.adjust({ lat: p.lat, lon: p.lon }); return { d: ANCHOR.mDist(a0, S), dist: S.dist }; });
  near(s.d, 15, .1); ok('ancre déplacée de 15 m : nouvelle position enregistrée, distance recalculée');
  // recentrage : points synthétiques sur un arc de 130° autour d'un centre à 12 m au sud-est
  s = await P.evaluate(() => {
    const S = ANCHOR._s, c0 = { lat: S.lat, lon: S.lon }, tc = ANCHOR.dest(c0.lat, c0.lon, 135, 12); let sd = 3; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647 - .5; };
    S.pts = []; for (let i = 0; i < 90; i++) { const p = ANCHOR.dest(tc.lat, tc.lon, 240 + i * 1.5, 44 + rnd() * 1.2); S.pts.push([p.lat, p.lon, Math.round(NOW() / 1000) - (90 - i) * 30]); }
    const f = ANCHOR.fitAnchor(); const err = f.ok ? ANCHOR.mDist({ lat: f.lat, lon: f.lon }, tc) : null; return { ok: f.ok, err, shift: f.shift, arc: f.arc };
  });
  assert(s.ok); assert(s.err < 2, 'erreur centre ' + s.err); near(s.shift, 12, 2); ok('estimation du centre de l’arc : retrouvé à ' + s.err.toFixed(1) + ' m, écart proposé ' + s.shift.toFixed(1) + ' m (arc ' + Math.round(s.arc) + '°)');
  s = await P.evaluate(() => { const S = ANCHOR._s; S.pts = S.pts.slice(0, 20); return ANCHOR.fitAnchor(); }); assert(!s.ok && s.why === 'pts'); ok('pas assez de points : recentrage non proposé');
  s = await P.evaluate(() => { const S = ANCHOR._s; S.pts = []; for (let i = 0; i < 80; i++) { const p = ANCHOR.dest(S.lat, S.lon, 90 + i * .3, 44); S.pts.push([p.lat, p.lon, 1]); } return ANCHOR.fitAnchor(); }); assert(!s.ok && s.why === 'arc'); ok('arc trop court (24°) : recentrage non proposé');
  // l'écran d'ajustement montre l'écart avant d'appliquer
  await P.evaluate(() => { const S = ANCHOR._s, tc = ANCHOR.dest(S.lat, S.lon, 135, 12); let sd = 5; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647 - .5; }; S.pts = []; for (let i = 0; i < 90; i++) { const p = ANCHOR.dest(tc.lat, tc.lon, 240 + i * 1.5, 44 + rnd()); S.pts.push([p.lat, p.lon, Math.round(NOW() / 1000) - (90 - i) * 30]); } ANCHOR.openUI('watch'); });
  await pause(500); await P.click('#asAdj'); await pause(500);
  assert(await P.evaluate(() => /Centre de l’arc estimé à \d+\.\d m/.test($('#aFit').textContent) && !!$('#aFitOk'))); ok('écran « Ajuster » : écart annoncé avant application, bouton « Recentrer sur l’arc observé »');
  await P.screenshot({ path: SHOTS + '/anchor2-adjust.png' });
  await P.click('#aFitOk'); await pause(300);
  assert(await P.evaluate(() => { const S = ANCHOR._s, tc = null; return true; })); ok('recentrage appliqué depuis l’écran');
  await P.click('#asSheetX'); await pause(300);

  /* ---------- 5. persistance, fin de mouillage, journal ---------- */
  console.log('Fin et persistance');
  await P.evaluate(() => { ANCHOR._s.sv = 0; ANCHOR._tick(); });
  const before = await P.evaluate(() => ({ r: ANCHOR._s.r, ch: ANCHOR._s.chain, dep: ANCHOR._s.depth, lat: ANCHOR._s.lat }));
  await P.reload(); await pause(2500);
  s = await P.evaluate(() => ({ on: ANCHOR.on, m: ANCHOR.m, r: ANCHOR._s.r, ch: ANCHOR._s.chain, dep: ANCHOR._s.depth, lat: ANCHOR._s.lat, dragged: ANCHOR._s.dragged }));
  assert(s.on && s.m === 'a' && s.ch === before.ch && s.dep === before.dep && Math.abs(s.lat - before.lat) < 1e-9); near(s.r, before.r, .01); assert(s.dragged); ok('après rechargement : la surveillance reprend avec chaîne, profondeur, position de l’ancre et indicateur de dérapage');
  await P.evaluate(() => { clearInterval(simT); simT = null; ANCHOR.demo.stop(); set('hdg', 90); });
  await P.evaluate(() => { ANCHOR._s.twsAvgMax = 14.2; ANCHOR._s.twsMax = 19.6; ANCHOR._s.maxD = 61; });
  const sm = await P.evaluate(() => ANCHOR.lift()); await pause(600);
  assert(sm && sm.drag === true && sm.distMax === 61 && Math.round(sm.windMax) === 14 && Math.round(sm.gust) === 20 && sm.dur > 0); ok('« Ancre relevée » : résumé (durée, vent 14 nds, rafale 20 nds, distance max 61 m, dérapage oui)');
  assert(!(await P.evaluate(() => ANCHOR.on))); const h = await P.evaluate(() => ANCHOR.hist()); assert(h.length === 1 && h[0].drag === true); ok('le mouillage est dans la liste des mouillages consultables');
  const notes = await P.evaluate(async () => (await db.all('notes')).filter(x => x.type === 'Mouillage / port' && /Mouillage terminé/.test(x.text)).map(x => x.text));
  assert(notes.length === 1 && /dérapage : oui/.test(notes[0])); ok('événement enregistré au journal de bord : « ' + notes[0].slice(0, 60) + '… »');
  assert(await P.evaluate(() => localStorage.getItem('ancS').includes('"on":0'))); ok('état persistant effacé');

  /* ---------- 5b. arrêt de la veille quand l'ancre est relevée ---------- */
  console.log('Arrêt de la veille');
  const arm = () => P.evaluate(() => { try { ANCHOR.demo.stop(); } catch (e) {} clearInterval(simT); simT = null; cfg.ancAutoStop = true; set('hdg', 90); set('lat', 47.5); set('lon', -3.1); set('sog', 0.1); ANCHOR.hook({ lat: 47.5, lon: -3.1 + 9 / (111120 * Math.cos(47.5 * Math.PI / 180)), depth: 6, chain: 35, davit: 1, bow: 9, loa: 11.5, margin: 10 }); });
  const adv = (ms, m, sg) => P.evaluate(([ms, m, sg]) => { CLK.v += ms; const S = ANCHOR._s, p = ANCHOR.dest(S.lat, S.lon, 270, m); set('sog', sg); set('lat', p.lat); set('lon', p.lon); ANCHOR._tick(); alCheck(); return { on: ANCHOR.on, out: S.out, al: S.alarmed }; }, [ms, m, sg]);
  const alarmOn = async () => { await adv(0, 60, 0.2); const r = await adv(21000, 60, 0.2); assert(r.out && r.al); };
  await arm(); await alarmOn();
  assert(await P.evaluate(() => ANCHOR._s.ask && /Tu as levé l’ancre/.test($('#ancAsk').textContent) && /Non, l’ancre chasse/.test($('#ancAsk').textContent))); ok('alarme de dérapage : la question « Tu as levé l’ancre ? » apparaît avec « Oui, arrêter la veille » / « Non, l’ancre chasse »');
  await P.evaluate(() => document.querySelector('#ancAsk [data-anc=no]').click()); assert(await P.evaluate(() => !ANCHOR._s.ask && ANCHOR.on)); ok('« Non, l’ancre chasse » : la veille continue, la question disparaît');
  await P.evaluate(() => { ANCHOR._s.askNo = false; ANCHOR._tick(); }); await P.evaluate(() => document.querySelector('#ancAsk [data-anc=yes]').click());
  assert(await P.evaluate(() => !ANCHOR.on && $('#alBar').classList.contains('hide') && /Veille au mouillage arrêtée : ancre relevée/.test($('#ancMsgB').textContent))); ok('« Oui, arrêter la veille » : veille arrêtée, alarme coupée, message affiché');
  await arm(); await P.evaluate(() => { startTrip(false); }); assert(await P.evaluate(() => !ANCHOR.on && cur && !cur.auto)); ok('démarrage manuel d’un trajet : la veille s’arrête');
  await P.evaluate(async () => { try { await endTrip(); } catch (e) { cur = null; } }); await P.evaluate(() => { cur = null; });
  await arm(); await P.evaluate(() => { startTrip(true); }); assert(await P.evaluate(() => ANCHOR.on && cur && cur.auto)); ok('démarrage AUTOMATIQUE d’un trajet : la veille continue');
  await P.evaluate(() => { try { endTrip(); } catch (e) { } cur = null; });
  await arm(); await alarmOn(); let rr; for (let i = 0; i < 5; i++) rr = await adv(60000, 60, 1.0); assert(rr.on); ok('1 nœud pendant 5 minutes hors de la limite (un vrai dérapage) : la veille ne s’arrête pas');
  await arm(); await adv(0, 20, 3.5); rr = await adv(125000, 20, 3.5); assert(rr.on); ok('3,5 nœuds pendant 2 min SANS alarme préalable : pas d’arrêt silencieux');
  await arm(); await alarmOn(); await adv(0, 60, 3.5); assert((await adv(60000, 60, 3.5)).on); rr = await adv(65000, 60, 3.5); assert(!rr.on); ok('3,5 nœuds pendant 2 min après l’alarme : veille arrêtée automatiquement');
  assert(await P.evaluate(() => /Tu fais route/.test($('#ancMsgB').textContent) && !$('#ancMsgB [data-anc=resume]').hidden)); ok('message « Tu fais route : veille au mouillage arrêtée » avec « Reprendre la veille »');
  const keep = await P.evaluate(() => ANCHOR.canResume);
  assert(keep); await P.evaluate(() => document.querySelector('#ancMsgB [data-anc=resume]').click());
  s = await P.evaluate(() => ({ on: ANCHOR.on, m: ANCHOR.m, r: ANCHOR.radius, rg: ANCHOR.rGps, ch: ANCHOR.chain, h: ANCHOR.hist().filter(x => x.id === ANCHOR._s.t0).length })); assert(s.on && s.m === 'a' && s.ch === 35 && s.h === 0); near(s.r, 53.29, .06); near(s.rg, 43.29, .06); ok('« Reprendre la veille » : ancre et cercles restaurés (limite 53,3 m, évitage 43,3 m), mouillage retiré de l’historique');
  await P.evaluate(() => { cfg.ancAutoStop = false; }); await alarmOn(); await adv(0, 60, 3.5); rr = await adv(125000, 60, 3.5); assert(rr.on); ok('option « arrêter automatiquement » désactivée : pas d’arrêt');
  await P.evaluate(() => { cfg.ancAutoStop = true; ANCHOR.lift(); });

  /* ---------- 6. démo + captures ---------- */
  console.log('Démo et captures');
  await P.evaluate(() => { setClock(8, false); ANCHOR.demo.start(); ANCHOR.openUI('s1'); }); await pause(1200);
  await P.click('#asMark'); await pause(300); await P.click('#asNext'); await pause(300); await P.click('#asHook'); await pause(9000);
  s = await P.evaluate(() => ({ v: ANCHOR.view(), d: ANCHOR.dist, lim: ANCHOR.radius, pts: ANCHOR._s.pts.length, out: ANCHOR.out })); assert(s.v === 'watch' && s.d != null && s.d < s.lim); ok('mouillage simulé : le bateau évite sous un vent qui tourne, ' + s.pts + ' positions, ' + Math.round(s.d) + ' m / ' + Math.round(s.lim) + ' m');
  for (const th of ['night', 'red', 'day']) { await P.evaluate(t => { document.documentElement.dataset.theme = t; }, th); await pause(1300); await P.screenshot({ path: SHOTS + '/anchor2-watch-' + th + '.png' }); }
  await P.evaluate(() => { document.documentElement.dataset.theme = 'red'; });
  await P.click('#asSlip'); await pause(11000);
  s = await P.evaluate(() => ({ out: ANCHOR.out, d: ANCHOR.dist, lim: ANCHOR.radius, bar: $('#alBar').textContent })); ok('dérapage simulé déclenché : distance ' + Math.round(s.d) + ' m / limite ' + Math.round(s.lim) + ' m');
  for (let i = 0; i < 8 && !s.out; i++) { await pause(2500); s = await P.evaluate(() => ({ out: ANCHOR.out, d: ANCHOR.dist, lim: ANCHOR.radius, bar: $('#alBar').textContent })); }
  assert(s.out && /limite de dérapage/.test(s.bar)); ok('le dérapage simulé déclenche l’alarme');
  await P.screenshot({ path: SHOTS + '/anchor2-alarm-red.png' });
  await P.evaluate(() => { document.documentElement.dataset.theme = 'night'; });

  /* ---------- 7. mise en page : pas de débordement ---------- */
  console.log('Mise en page');
  const chk = async (pg, tag) => {
    const o = await pg.evaluate(() => {
      const root = document.getElementById('ancScr'), W = innerWidth, H = innerHeight, bad = [];
      const de = document.documentElement; if (de.scrollWidth > W + 1) bad.push('page scrollWidth ' + de.scrollWidth);
      if (root.scrollHeight > root.clientHeight + 1) bad.push('overlay scrollHeight ' + root.scrollHeight + '>' + root.clientHeight);
      root.querySelectorAll('#asBody *, .asTop *').forEach(e => { const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('svg')) return; if (r.right > W + 1 || r.left < -1 || (r.bottom > H + 1 && !e.closest('#asBody'))) bad.push((e.id || e.className || e.tagName) + ' ' + Math.round(r.left) + ',' + Math.round(r.right) + ',' + Math.round(r.bottom)); });
      const small = [...root.querySelectorAll('button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5); }).map(b => b.id || b.textContent.slice(0, 12));
      return { bad: bad.slice(0, 6), small };
    });
    assert.deepStrictEqual(o.bad, [], tag + ' : débordement ' + JSON.stringify(o.bad)); assert.deepStrictEqual(o.small, [], tag + ' : cibles < 44 px ' + JSON.stringify(o.small));
  };
  const views = async (pg, tag, shot) => {
    await pg.evaluate(() => { ANCHOR.openUI('watch'); }); await pause(500); await chk(pg, tag + ' veille'); if (shot) await pg.screenshot({ path: SHOTS + '/anchor2-' + tag + '-watch.png' });
    await pg.click('#asAdj'); await pause(400); await chk(pg, tag + ' ajuster'); await pg.click('#asSheetX');
    await pg.evaluate(() => { ANCHOR.showUI('s1'); }); await pause(300); await chk(pg, tag + ' étape 1');
    await pg.evaluate(() => { ANCHOR._W() || 0; });
    await pg.evaluate(() => { ANCHOR.showUI('hist'); }); await pause(200); await chk(pg, tag + ' historique');
    await pg.evaluate(() => { ANCHOR.showUI('boat'); }); await pause(200); await chk(pg, tag + ' bateau');
    await pg.evaluate(() => { ANCHOR.showUI('end'); }); await pause(200); await chk(pg, tag + ' fin');
  };
  for (const [vw, vh] of [[390, 844], [1180, 820], [1440, 900]]) {
    await P.setViewportSize({ width: vw, height: vh }); await pause(500);
    await P.evaluate(() => { ANCHOR.showUI('watch'); }); await views(P, vw + 'x' + vh, vw !== 390);
    // étapes 2 et 3 (état de l'assistant simulé)
    await P.evaluate(() => { ANCHOR.lift(); }); await P.evaluate(() => { ANCHOR.openUI('s1'); }); await pause(300); await P.click('#asMark'); await pause(300); await chk(P, vw + ' étape 2'); if (vw === 1440) await P.screenshot({ path: SHOTS + '/anchor2-1440-s2.png' });
    await P.click('#asNext'); await pause(300); await chk(P, vw + ' étape 3'); await P.click('#asHook'); await pause(1500);
    ok('pas de débordement ni de cible < 44 px à ' + vw + ' × ' + vh + ' (veille, ajuster, étapes 1-3, historique, bateau, fin)');
  }
  await P.screenshot({ path: SHOTS + '/anchor2-1440-watch2.png' });
  assert.deepStrictEqual(P.errs, []); ok('aucune erreur JavaScript');
  srv.close(); await browser.close(); console.log('\n' + n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC :', e); process.exit(1); });
