'use strict';
/* Vue 3D optionnelle du mouillage (perspective explicite dans le canevas) : démarrage → onglet Carte, cadrage automatique (zone libre, proportion du cercle), suspension / recentrage,
   glisser l'ancre et la poignée de rayon, alarme visible, levée de l'ancre, hors mouillage, 4 tailles d'écran, thèmes, hors ligne. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const WWW = path.join(__dirname, '..', 'www');
const SHOTS = process.env.SHOTS || '/tmp/anc-carte';
fs.mkdirSync(SHOTS, { recursive: true });
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/plain'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const CFG = { src: 'demo', demoSpeed: 1, lang: 'fr', loa: 11.5, bowGps: 9, davit: 1, chainMax: 60, ancBoatOk: true, ancDelay: 20, draft: 1.8 };
  let tileReq = 0;
  const mk = async (w, h, extra, theme) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await c.addInitScript(cf => { if (!sessionStorage.getItem('i')) { sessionStorage.setItem('i', '1'); localStorage.setItem('cfg', JSON.stringify(cf)); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); } }, Object.assign({}, CFG, extra || {}));
    const P = await c.newPage(); P.errs = []; P.on('pageerror', e => P.errs.push(e.message));
    await P.route(/openstreetmap|openseamap|emodnet|cartocdn|arcgisonline|bund\.de|rijkswaterstaat|afdelingkust/, r => { tileReq++; if (process.env.TILES && !/openseamap|emodnet/.test(r.request().url())) return r.fulfill({ contentType: 'image/png', body: fs.readFileSync(process.env.TILES) }); r.abort(); });   // par défaut aucun réseau : l'appli doit fonctionner sans fond de carte (TILES=fichier.png : tuile factice pour juger le contraste sur fond clair / sombre)
    await P.goto(U); await pause(2200);
    await P.evaluate(t => { document.documentElement.dataset.theme = t; clearInterval(simT); simT = null; set('hdg', 90); set('cog', 90); set('sog', 0.1); set('twd', 90); set('tws', 12); set('twa', 0); set('depth', 6); set('lat', 47.5); set('lon', -3.1); }, theme || 'night');
    return P;
  };
  const settle = async P => { let prev = ''; for (let i = 0; i < 30; i++) { await pause(250); const s = await P.evaluate(() => JSON.stringify([MV.lat.toFixed(7), MV.lon.toFixed(7), MV.z.toFixed(4)])); if (s === prev) return; prev = s; } };
  /* géométrie en pixels du canevas : ancre, cercle d'alarme, bateau (GPS), panneau, zone libre */
  const geom = P => P.evaluate(() => {
    const sc = ANCMAP._.scene(), fr = ANCMAP._.freeRect(), cv = document.getElementById('map'), cr = cv.getBoundingClientRect(), z = VT.z;
    const px = p => [wx(p.lon, z) - VT.ox, wy(p.lat, z) - VT.oy], mpp = 156543.03 * Math.cos(sc.a.lat * Math.PI / 180) / Math.pow(2, z);
    const pr = document.getElementById('ancScr').getBoundingClientRect(), vis = !document.getElementById('ancScr').classList.contains('hide');
    return { c: px(sc.a), r: sc.lim / mpp, boat: px({ lat: D.lat, lon: D.lon }), fr, panel: vis ? { x0: pr.left - cr.left, x1: pr.right - cr.left, y0: pr.top - cr.top, y1: pr.bottom - cr.top } : null, z, W: cv.clientWidth, H: cv.clientHeight, k: sc.k, lim: sc.lim, mv: { lat: MV.lat, lon: MV.lon, z: MV.z } };
  });
  const inFrame = (g, tag, boatToo) => {
    const t = 1.5, f = g.fr;
    assert(g.c[0] - g.r >= f.x0 - t && g.c[0] + g.r <= f.x1 + t && g.c[1] - g.r >= f.y0 - t && g.c[1] + g.r <= f.y1 + t, tag + ' : cercle hors de la zone libre ' + JSON.stringify({ c: g.c, r: g.r, f }));
    if (boatToo !== false) assert(g.boat[0] >= f.x0 && g.boat[0] <= f.x1 && g.boat[1] >= f.y0 && g.boat[1] <= f.y1, tag + ' : bateau hors de la zone libre ' + JSON.stringify({ b: g.boat, f }));
    if (g.panel) for (const [nm, p] of [['ancre', g.c], ['bateau', g.boat]]) assert(!(p[0] >= g.panel.x0 && p[0] <= g.panel.x1 && p[1] >= g.panel.y0 && p[1] <= g.panel.y1), tag + ' : ' + nm + ' masqué par le panneau');
    assert(g.panel === null || g.panel.x0 >= f.x1 - 14 || g.panel.y0 >= f.y1 - 10, tag + ' : zone libre chevauche le panneau');
  };
  const frac = g => 2 * g.r / Math.min(g.fr.w, g.fr.h);
  const pageNoScroll = async (P, tag) => { const o = await P.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth })); assert(o.sh <= o.ih + 1 && o.sw <= o.iw + 1, tag + ' : défilement de page ' + JSON.stringify(o)); };
  const hookNow = P => P.evaluate(() => { set('lat', 47.5); set('lon', -3.1); set('hdg', 90); set('depth', 6); }).then(() => P.click('#asHook')).then(() => pause(500));
  const goWatch = async P => {
    await P.evaluate(() => { ANCHOR.openUI('s1'); }); await pause(400); await P.click('#asMark'); await pause(300); await P.click('#asNext'); await pause(300); await hookNow(P);
  };

  async function place2(P, m) { const mv = m => { const p = ANCHOR.dest(ANCHOR._s.lat, ANCHOR._s.lon, 270, m); set('lat', p.lat); set('lon', p.lon); ANCHOR._tick(); alCheck(); }; await P.evaluate(mv, m); await P.evaluate(() => { CLK.v += 21000; }); await P.evaluate(mv, m); await pause(500); }

  async function place2(P, m) { const mv = m => { const p = ANCHOR.dest(ANCHOR._s.lat, ANCHOR._s.lon, 270, m); set('lat', p.lat); set('lon', p.lon); ANCHOR._tick(); alCheck(); }; await P.evaluate(mv, m); await P.evaluate(() => { CLK.v += 21000; }); await P.evaluate(mv, m); await pause(500); }

  const px = (P, x, y) => P.evaluate(([x, y]) => { const cv = document.getElementById('map'), g = cv.getContext('2d'), k = cv.width / cv.clientWidth, d = g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data; return [d[0], d[1], d[2]]; }, [x, y]);
  const v3 = P => P.evaluate(() => { const v = ANCMAP.v3; return { on: ANCMAP.is3(), dbg: v.dbg, az: v.az, k: v.k, man: v.man, ms: v.ms, d: v.d, hit: v.hit && { a: v.hit.anchor } }; });
  const wait3 = async P => { let prev = ''; for (let i = 0; i < 24; i++) { await pause(250); const s = await P.evaluate(() => { const v = ANCMAP.v3; return JSON.stringify([ANCMAP.is3(), Math.round((v.d || 0) * 100), Math.round(v.ox * 10), Math.round(v.oy * 10), Math.round((v.az || 0) * 10)]); }); if (s === prev) return; prev = s; } };
  const inFit = (d, tag, tol) => { const [x0, y0, x1, y1] = d.fit, t = tol == null ? 2 : tol; for (const [nm, arr] of [['cercle d’alarme', d.ring], ['bateau', d.boat]]) for (const p of arr) assert(p[0] >= x0 - t && p[0] <= x1 + t && p[1] >= y0 - t && p[1] <= y1 + t, `${tag} : ${nm} hors de la zone libre ${JSON.stringify(p)} / ${JSON.stringify(d.fit)}`); };

  /* ---------- 1. bascule 2D ↔ 3D, défaut désactivé ---------- */
  console.log('Bascule');
  let P = await mk(1440, 900, {}, 'night'); await goWatch(P); await settle(P);
  assert(await P.evaluate(() => !cfg.ancView3d && !ANCMAP.is3())); ok('par défaut : vue 2D (option 3D désactivée)');
  let bef = await px(P, 300, 600);
  await P.click('#asV3'); await wait3(P); let r = await v3(P); assert(r.on && r.dbg && await P.evaluate(() => cfg.ancView3d === true && document.getElementById('asV3').getAttribute('aria-pressed') === 'true')); ok('bouton 3D : la vue 3D s’affiche, le choix est mémorisé dans cfg');
  assert(await P.evaluate(() => JSON.parse(localStorage.getItem('cfg')).ancView3d === true)); ok('réglage conservé dans le stockage local (clé ancView3d, indépendante de « map3d »)');
  assert(await P.evaluate(() => !document.getElementById('mapStage').classList.contains('m3d') && !localStorage.getItem('map3d'))); ok('le 3D général de la carte (classe m3d, clé map3d) n’est pas touché');
  await P.click('#asV2'); await pause(700); await settle(P); r = await v3(P); assert(!r.on && !r.dbg); ok('retour 2D : cercle et bateau de nouveau dessinés à plat');
  let g = await geom(P); inFrame(g, 'retour 2D'); ok('retour 2D : cadrage 2D conservé (cercle + bateau dans la zone libre)');
  for (let i = 0; i < 4; i++) { await P.click('#asV3'); await wait3(P); await P.click('#asV2'); await pause(400); }
  assert(!P.errs.length, P.errs.join('|')); ok('4 bascules 2D ↔ 3D de suite : aucune erreur JavaScript');
  await P.context().close();

  /* ---------- 2. cadrage, alarme, captures (jour / nuit, 390 et 1440) ---------- */
  console.log('Cadrage 3D');
  for (const [w, h] of [[390, 844], [1440, 900], [1366, 1024], [1024, 768]]) for (const th of ['night', 'day']) {
    P = await mk(w, h, { ancView3d: true }, th); await goWatch(P); await place2(P, 25); await wait3(P); r = await v3(P); assert(r.on && r.dbg, `${w} ${th} 3D inactive`);
    inFit(r.dbg, `${w}×${h} ${th} veille`);
    const pn = await geom(P); assert(pn.panel === null || r.dbg.fr.x1 <= pn.panel.x0 + 14 || r.dbg.fr.y1 <= pn.panel.y0 + 10, 'zone libre sur le panneau');
    ok(`${w}×${h} ${th} : veille en 3D, cercle d’alarme entier + bateau dans la zone libre`);
    await P.screenshot({ path: `${SHOTS}/3d-${w}-${th}-1-veille.png` });
    await place2(P, 70); await wait3(P); r = await v3(P); inFit(r.dbg, `${w}×${h} ${th} alarme`);
    // lisibilité : le cercle est rouge à l'écran (côté non masqué), la coque rouge, le texte du HUD présent
    const reds = []; for (const i of [0, 12, 24, 36, 48, 60]) { const p = r.dbg.ring[i]; let best = 0; for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) { const c = await px(P, p[0] + dx, p[1] + dy); best = Math.max(best, c[0] - Math.max(c[1], c[2])); } reds.push(best); }
    assert(reds.filter(v => v > 60).length >= 4, `${w} ${th} anneau d’alarme pas assez rouge ${reds}`);
    const bx = r.dbg.boat.map(p => p[0]), by = r.dbg.boat.map(p => p[1]); let hull = 0; for (let x = Math.min(...bx); x <= Math.max(...bx); x += 2) for (let y = Math.min(...by); y <= Math.max(...by); y += 2) { const c = await px(P, x, y); if (c[0] - Math.max(c[1], c[2]) > 60) hull++; } assert(hull > 6, `${w} ${th} coque non rouge (${hull})`);
    ok(`${w}×${h} ${th} : alarme en 3D, cercle rouge (${reds.map(Math.round)}), coque rouge (${hull} px), cadrage tenu avec la flèche de dépassement`);
    await P.screenshot({ path: `${SHOTS}/3d-${w}-${th}-2-alarme.png` });
    assert(!P.errs.length, P.errs.join('|')); await P.context().close();
  }

  /* ---------- 3. interactions : rotation au doigt, zoom, appui sur l'ancre → proposition 2D ---------- */
  console.log('Interactions 3D');
  P = await mk(1440, 900, { ancView3d: true }, 'night'); await goWatch(P); await place2(P, 25); await wait3(P);
  const box = await P.evaluate(() => { const r = document.getElementById('map').getBoundingClientRect(); return { x: r.left, y: r.top }; });
  r = await v3(P); const az0 = r.az; assert(await P.evaluate(() => document.getElementById('ancRecenter').hidden));
  await P.mouse.move(box.x + 300, box.y + 700); await P.mouse.down(); await P.mouse.move(box.x + 420, box.y + 700, { steps: 8 }); await P.mouse.up(); await wait3(P); r = await v3(P);
  assert(Math.abs(((r.az - az0 + 540) % 360) - 180) > 20 && r.man, `rotation ${az0} -> ${r.az}`); inFit(r.dbg, 'après rotation', 3);
  assert(await P.evaluate(() => !document.getElementById('ancRecenter').hidden)); ok('glisser au doigt : la vue tourne autour de l’ancre (' + Math.round(az0) + '° → ' + Math.round(r.az) + '°), le cadrage tient, « Recentrer » apparaît');
  assert(await P.evaluate(() => !document.getElementById('ancRecenter').hidden && ANCMAP.FR.follow));
  await P.mouse.move(box.x + 500, box.y + 500); await P.mouse.wheel(0, -300); await pause(500); r = await v3(P); assert(r.k < .9); ok('molette : zoom de la vue 3D (facteur ' + r.k.toFixed(2) + ')');
  await P.click('#ancRecenter'); await wait3(P); r = await v3(P); assert(!r.man && Math.abs(r.k - 1) < 1e-9 && await P.evaluate(() => document.getElementById('ancRecenter').hidden)); inFit(r.dbg, 'après recentrage'); ok('« Recentrer » : cap automatique et zoom rétablis');
  const ap = r.hit.a; await P.mouse.click(box.x + ap[0], box.y + ap[1]); await pause(400);
  assert(await P.evaluate(() => { const e = document.getElementById('asCfm'); return !e.hidden && /2D/.test(e.textContent) && !!document.getElementById('asCfmOk'); })); ok('appui sur l’ancre en 3D : le panneau propose de repasser en vue 2D (pas de déplacement possible en 3D)');
  const ring = r.dbg.ring[24]; await P.click('#asCfmNo'); await pause(200); await P.mouse.click(box.x + ring[0], box.y + ring[1]); await pause(400);
  assert(await P.evaluate(() => !document.getElementById('asCfm').hidden)); ok('appui sur le cercle d’alarme en 3D : même proposition (pas de poignée de rayon en 3D)');
  await P.click('#asCfmOk'); await pause(700); r = await v3(P); assert(!r.on && await P.evaluate(() => cfg.ancView3d === false)); ok('« Passer en 2D » : retour à la vue 2D');
  assert(!P.errs.length, P.errs.join('|')); await P.context().close();

  /* ---------- 4. levée de l'ancre : la carte retrouve son état normal ---------- */
  console.log('Levée');
  const liftRun = async on => { const Q = await mk(1440, 900, { ancView3d: on }, 'night'); await goWatch(Q); await place2(Q, 25); await pause(1500); const was3 = await Q.evaluate(() => ANCMAP.is3());
    await Q.click('#asLift'); await pause(300); await Q.click('#asEndOk'); await pause(500); await Q.click('#asEndX'); await pause(1200); const mv = await Q.evaluate(() => JSON.stringify([MV.lat.toFixed(6), MV.lon.toFixed(6), MV.z.toFixed(3), MV.auto])); await Q.context().close(); return { mv, was3 }; };
  const base2d = await liftRun(false); assert(!base2d.was3);
  P = await mk(1440, 900, { ancView3d: true }, 'night'); const mv0 = base2d.mv; await goWatch(P); await place2(P, 25); await wait3(P);
  assert((await v3(P)).on);
  await P.click('#asLift'); await pause(300); await P.click('#asEndOk'); await pause(500); await P.click('#asEndX'); await pause(900);
  r = await v3(P); assert(!r.on && !r.dbg && !r.hit); assert(await P.evaluate(() => !ANCMAP.on() && !document.getElementById('mapStage').classList.contains('anc') && document.getElementById('ancScr').classList.contains('hide')));
  await pause(900); const mv1 = await P.evaluate(() => JSON.stringify([MV.lat.toFixed(6), MV.lon.toFixed(6), MV.z.toFixed(3), MV.auto])); assert(mv1 === mv0, '2D ' + mv0 + ' / 3D ' + mv1);
  // la carte normale est repeinte (échelle NM et plus de HUD 3D) : le fond n'est plus la teinte uniforme de la 3D
  assert(await P.evaluate(() => cfg.ancView3d === true)); await P.evaluate(() => { renderMap(); }); await pause(300);
  const cnt = await P.evaluate(async () => { let nm = 0; const g = document.getElementById('map').getContext('2d'), o = g.fillText; g.fillText = function (t) { if (/ NM$/.test(t)) nm++; return o.apply(this, arguments); }; renderMap(); await new Promise(r => setTimeout(r, 150)); g.fillText = o; return nm; });
  assert(cnt >= 1); ok('après la levée : panneau retiré, vue 3D coupée, position / zoom de la carte identiques à ceux d’une levée faite en 2D, échelle NM de retour (préférence 3D conservée pour la prochaine veille)');
  assert(!P.errs.length, P.errs.join('|')); await P.context().close();

  /* ---------- 5. performance : temps de dessin (CPU ralenti ×4 pour approcher un téléphone) ---------- */
  console.log('Performance');
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    P = await mk(w, h, { ancView3d: true }, 'night'); await goWatch(P); await place2(P, 70); await wait3(P);
    const cdp = await P.context().newCDPSession(P); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const m = await P.evaluate(() => { const cv = document.getElementById('map'), g = cv.getContext('2d'), W = cv.clientWidth, H = cv.clientHeight; const t = []; for (let i = 0; i < 60; i++) { const a = performance.now(); ANCMAP._.draw3(g, W, H); t.push(performance.now() - a); } t.sort((a, b) => a - b); return { avg: t.reduce((a, b) => a + b, 0) / t.length, p95: t[56] }; });
    const rm = await P.evaluate(() => { const t = []; for (let i = 0; i < 20; i++) { const a = performance.now(); renderMap(); t.push(performance.now() - a); } return t.reduce((a, b) => a + b, 0) / t.length; });
    console.log(`    ${w}×${h} CPU ×4 : dessin 3D ${m.avg.toFixed(1)} ms (p95 ${m.p95.toFixed(1)} ms), renderMap complet ${rm.toFixed(1)} ms`);
    assert(m.avg < 33 && rm < 33, 'trop lent pour 30 images/s'); ok(`${w}×${h} (CPU ×4) : dessin 3D ${m.avg.toFixed(1)} ms, carte complète ${rm.toFixed(1)} ms par image (< 33 ms = 30 img/s)`);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await P.context().close();
  }

  /* ---------- 6. textes du panneau en 3D dans les 5 langues (rangée Vue, aide, pas de troncature) ---------- */
  console.log('Langues');
  for (const lg of ['fr', 'nl', 'en', 'de', 'es']) for (const [w, h] of [[390, 844], [1366, 1024]]) {
    P = await mk(w, h, { lang: lg, ancView3d: true }, 'night'); await P.evaluate(() => I18N.setLang(cfg.lang)); await goWatch(P); await place2(P, 25); await wait3(P);
    const bad = await P.evaluate(() => { const out = [], root = document.getElementById('ancScr'); for (const e of root.querySelectorAll('.asVw *, #asVh')) { if (!e.offsetParent) continue; if (e.scrollWidth > e.clientWidth + 1) out.push(e.textContent.slice(0, 30)); } return out; });
    assert(!bad.length, `${lg} ${w} : ${bad}`); const t = await P.evaluate(() => [document.querySelector('.asVw span').textContent, document.getElementById('asVh').textContent.slice(0, 30)]);
    ok(`${lg} ${w}×${h} : rangée « ${t[0]} 2D / 3D » et aide sans troncature (« ${t[1]}… »)`); await P.context().close();
  }
  console.log('\n' + n + ' vérifications réussies'); await browser.close(); srv.close();
})().catch(e => { console.error('ÉCHEC', e); process.exit(1); });
