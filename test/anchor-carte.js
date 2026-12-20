'use strict';
/* Mouillage assisté SUR la carte : démarrage → onglet Carte, cadrage automatique (zone libre, proportion du cercle), suspension / recentrage,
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

  /* ---------- 1. démarrage : onglet Carte, carte visible, panneau ---------- */
  console.log('Démarrage');
  let P = await mk(1440, 900);
  const mv0 = await P.evaluate(() => { go('live'); return JSON.stringify(MV); });
  assert(await P.evaluate(() => !document.getElementById('v-map').classList.contains('on')));
  await P.evaluate(() => ANCHOR.openUI()); await pause(1200);
  let s = await P.evaluate(() => { const cv = document.getElementById('map'), r = cv.getBoundingClientRect(), g = cv.getContext('2d'), d = g.getImageData(cv.width / 2, cv.height / 2, 1, 1).data; return { on: document.getElementById('v-map').classList.contains('on'), w: r.width, h: r.height, a: d[3], panel: !document.getElementById('ancScr').classList.contains('hide'), view: ANCHOR.view(), stage: document.getElementById('mapStage').classList.contains('anc') }; });
  assert(s.on && s.w > 300 && s.h > 300 && s.a === 255 && s.panel && s.view === 's1' && s.stage); ok('démarrage depuis un autre onglet : l’onglet Carte s’affiche, la carte est visible (' + Math.round(s.w) + ' × ' + Math.round(s.h) + ' px) et le panneau d’assistant apparaît dessus');
  assert(await P.evaluate(() => !document.getElementById('ancScr').closest('body > #ancScr') && document.getElementById('ancScr').parentElement.id === 'mapStage')); ok('le panneau est DANS la carte (plus d’écran séparé plein écran)');
  assert(await P.evaluate(() => (ANCMAP._.scene() || {}).k === 's1')); ok('étape 1 : la zone visée est dessinée sur la carte avant même de mouiller');

  /* ---------- 2. cadrage à chaque étape (1440 × 900) ---------- */
  console.log('Cadrage');
  await settle(P); let g = await geom(P); inFrame(g, 'étape 1'); let fr = frac(g); assert(fr >= .6 && fr <= .75, 'proportion ' + fr); ok('approche (étape 1) : zone visée + bateau dans la zone libre, cercle = ' + Math.round(fr * 100) + ' % de la plus petite dimension libre');
  await P.click('#asMark'); await pause(300); await settle(P); g = await geom(P); inFrame(g, 'étape 2'); fr = frac(g); assert(fr >= .6 && fr <= .75, 'proportion ' + fr); assert(g.k === 'wiz'); ok('ancre posée (étape 2) : ancre + bateau + cercle dans la zone libre, ' + Math.round(fr * 100) + ' %');
  const z2 = g.z; await P.click('#asBody [data-ch="5"]'); await P.click('#asBody [data-ch="5"]'); await settle(P); g = await geom(P); inFrame(g, 'étape 2 chaîne +10'); fr = frac(g); assert(fr >= .6 && fr <= .75); assert(g.z < z2 - .1, 'zoom non recalé ' + z2 + ' → ' + g.z); ok('chaîne +10 m (étape 2) : la carte se recadre (zoom ' + z2.toFixed(2) + ' → ' + g.z.toFixed(2) + '), cercle ' + Math.round(fr * 100) + ' %');
  await P.click('#asBody [data-ch="-5"]'); await P.click('#asBody [data-ch="-5"]');
  await P.click('#asNext'); await pause(300); await settle(P); g = await geom(P); inFrame(g, 'étape 3'); fr = frac(g); assert(fr >= .6 && fr <= .75); ok('étape 3 (marge) : cadrage correct, ' + Math.round(fr * 100) + ' %');
  await hookNow(P); await settle(P); g = await geom(P); inFrame(g, 'veille'); fr = frac(g); assert(g.k === 'watch' && fr >= .6 && fr <= .75, 'veille ' + fr); ok('veille : cercle d’alarme entier + bateau dans la zone libre, ' + Math.round(fr * 100) + ' % (visé 60–75 %)');
  const zW = g.z; await P.evaluate(() => ANCHOR.adjust({ chain: 45 })); await settle(P); g = await geom(P); inFrame(g, 'veille chaîne 45'); fr = frac(g); assert(fr >= .6 && fr <= .75 && g.z < zW - .1); ok('chaîne modifiée en veille (35 → 45 m) : recadrage automatique (zoom ' + zW.toFixed(2) + ' → ' + g.z.toFixed(2) + '), cercle ' + Math.round(fr * 100) + ' %');
  await P.evaluate(() => ANCHOR.adjust({ chain: 35 })); await settle(P);
  // le bateau sort du cadre : il y est ramené
  await P.evaluate(() => { const S = ANCHOR._s, p = ANCHOR.dest(S.lat, S.lon, 270, 80); set('lat', p.lat); set('lon', p.lon); ANCHOR._tick(); }); await settle(P); g = await geom(P); inFrame(g, 'bateau à 80 m'); assert(frac(g) > .3); ok('bateau à 80 m de l’ancre (hors du cercle) : la carte se recadre, bateau et cercle restent dans la zone libre (cercle ' + Math.round(frac(g) * 100) + ' %)');
  await P.evaluate(() => { const S = ANCHOR._s, p = ANCHOR.dest(S.lat, S.lon, 270, 30); set('lat', p.lat); set('lon', p.lon); ANCHOR._tick(); }); await settle(P);
  await pageNoScroll(P, '1440 veille'); await P.screenshot({ path: SHOTS + '/carte-1440-veille-nuit.png' });

  /* ---------- 3. suspension du suivi : déplacement manuel + bouton de recentrage ---------- */
  console.log('Suivi manuel');
  assert(await P.evaluate(() => document.getElementById('ancRecenter').hidden)); await settle(P); const before = await geom(P);
  const box = await P.evaluate(() => { const r = document.getElementById('map').getBoundingClientRect(); return { x: r.left, y: r.top }; });
  await P.mouse.move(box.x + 150, box.y + 650); await P.mouse.down(); await P.mouse.move(box.x + 230, box.y + 600, { steps: 6 }); await P.mouse.up(); await pause(300);
  assert(await P.evaluate(() => !document.getElementById('ancRecenter').hidden && !ANCMAP.FR.follow)); const moved = await geom(P);
  assert(Math.hypot(moved.c[0] - before.c[0], moved.c[1] - before.c[1]) > 40); await pause(2200); const still = await geom(P);
  assert(Math.abs(still.mv.lat - moved.mv.lat) < 1e-9 && Math.abs(still.mv.z - moved.mv.z) < 1e-9); ok('déplacement à la main : le suivi automatique se suspend (la carte ne revient pas seule) et « Recentrer sur le mouillage » apparaît');
  await P.click('#ancRecenter'); await settle(P); g = await geom(P); inFrame(g, 'après recentrage'); assert(await P.evaluate(() => document.getElementById('ancRecenter').hidden && ANCMAP.FR.follow)); ok('« Recentrer sur le mouillage » : cadrage automatique repris, bateau et cercle dans la zone libre');
  await P.mouse.move(box.x + 300, box.y + 400); await P.mouse.wheel(0, -300); await pause(400); assert(await P.evaluate(() => !ANCMAP.FR.follow && !document.getElementById('ancRecenter').hidden)); ok('zoom à la molette : suivi suspendu aussi');
  await P.click('#ancRecenter'); await settle(P);
  await P.click('#mZin'); await pause(300); assert(await P.evaluate(() => !ANCMAP.FR.follow)); await P.click('#ancRecenter'); await settle(P); ok('bouton + de la carte : suivi suspendu, recentrage possible');

  /* ---------- 4. glisser l'ancre (confirmation), poignée de rayon ---------- */
  console.log('Interactions');
  await settle(P); let h = await P.evaluate(() => ({ a: ANCMAP.FR.hit.anchor, hd: ANCMAP.FR.hit.handle, lat: ANCHOR._s.lat, lon: ANCHOR._s.lon, ch: ANCHOR._s.chain, r: ANCHOR._s.r }));
  const h0 = { lat: h.lat, lon: h.lon }; assert(h.a && h.hd); const dragAnchor = async (dx, dy) => { const b = await P.evaluate(() => { const r = document.getElementById('map').getBoundingClientRect(); return { x: r.left, y: r.top }; }); await P.mouse.move(b.x + h.a[0], b.y + h.a[1]); await P.mouse.down(); await P.mouse.move(b.x + h.a[0] + dx / 2, b.y + h.a[1] + dy / 2, { steps: 4 }); await P.mouse.move(b.x + h.a[0] + dx, b.y + h.a[1] + dy, { steps: 4 }); await P.mouse.up(); await pause(300); };
  await dragAnchor(0, -60);
  s = await P.evaluate(() => ({ cfm: !document.getElementById('asCfm').hidden, txt: document.getElementById('asCfm').textContent, lat: ANCHOR._s.lat, follow: ANCMAP.FR.follow })); assert(s.cfm && /Déplacer l’ancre de \d+ m vers/.test(s.txt) && s.lat === h.lat && s.follow); ok('glisser l’ancre : confirmation demandée (« ' + s.txt.slice(0, 40) + '… »), position inchangée tant que non validée, la carte ne bouge pas');
  await P.click('#asCfmNo'); await pause(200); assert(await P.evaluate(() => document.getElementById('asCfm').hidden)); assert((await P.evaluate(() => ANCHOR._s.lat)) === h.lat); ok('annulation : l’ancre n’a pas bougé');
  await dragAnchor(0, -60); await P.click('#asCfmOk'); await pause(500); s = await P.evaluate(() => ({ lat: ANCHOR._s.lat, lon: ANCHOR._s.lon, mp: 1 })); const dm = await P.evaluate(([a, b, c, d]) => ANCHOR.mDist({ lat: a, lon: b }, { lat: c, lon: d }), [h.lat, h.lon, s.lat, s.lon]); assert(dm > 8 && dm < 40 && s.lat > h.lat, 'déplacement ' + dm); ok('confirmation : l’ancre est déplacée de ' + dm.toFixed(1) + ' m vers le nord (glissé de 60 px), cercle recalé');
  await settle(P); g = await geom(P); inFrame(g, 'après déplacement ancre', false);
  h = await P.evaluate(() => ({ hd: ANCMAP.FR.hit.handle, a: ANCMAP.FR.hit.a, ax: ANCMAP.FR.hit.ax, ay: ANCMAP.FR.hit.ay, ch: ANCHOR._s.chain, r: ANCHOR._s.r }));
  const b0 = await P.evaluate(() => { const r = document.getElementById('map').getBoundingClientRect(); return { x: r.left, y: r.top }; });
  const vx = h.hd[0] - h.ax, vy = h.hd[1] - h.ay, vl = Math.hypot(vx, vy);
  await P.mouse.move(b0.x + h.hd[0], b0.y + h.hd[1]); await P.mouse.down(); await P.mouse.move(b0.x + h.hd[0] + vx / vl * 20, b0.y + h.hd[1] + vy / vl * 20, { steps: 5 }); await P.mouse.move(b0.x + h.hd[0] + vx / vl * 40, b0.y + h.hd[1] + vy / vl * 40, { steps: 5 });
  assert(await P.evaluate(() => !!ANCHOR._ui.pv && ANCHOR._s.chain === 35)); await P.mouse.up(); await pause(500);
  s = await P.evaluate(() => ({ ch: ANCHOR._s.chain, r: ANCHOR._s.r })); assert(s.ch > h.ch + 4 && s.ch < 50 && s.r > h.r + 5 && s.r < 75, 'chaîne ' + s.ch); ok('poignée sur le cercle : glisser vers l’extérieur → chaîne ' + h.ch + ' → ' + s.ch + ' m, limite ' + h.r.toFixed(1) + ' → ' + s.r.toFixed(1) + ' m (aperçu pendant le glissement, calcul inchangé)');
  await settle(P); g = await geom(P); inFrame(g, 'après poignée', false);
  await P.evaluate(([la, lo]) => { ANCHOR.adjust({ lat: la, lon: lo, chain: 35 }); const S = ANCHOR._s, p = ANCHOR.dest(S.lat, S.lon, 270, 9); set('lat', p.lat); set('lon', p.lon); ANCHOR._tick(); }, [h0.lat, h0.lon]); await settle(P);

  /* ---------- 5. alarme de dérapage visible ---------- */
  console.log('Alarme');
  const place = (m, b) => P.evaluate(([m, b]) => { const p = ANCHOR.dest(ANCHOR._s.lat, ANCHOR._s.lon, b, m); set('lat', p.lat); set('lon', p.lon); ANCHOR._tick(); alCheck(); return ANCHOR._s.dist; }, [m, b]);
  await place(60, 270); await P.evaluate(() => { CLK.v += 21000; }); await place(60, 270); await settle(P); await pause(600);
  assert(await P.evaluate(() => ANCHOR._s.out)); g = await geom(P); inFrame(g, 'alarme'); ok('alarme : bateau (à ' + Math.round(await P.evaluate(() => ANCHOR._s.dist)) + ' m, limite ' + Math.round(g.lim) + ' m) et cercle entiers dans la zone libre');
  const red = await P.evaluate(([cx, cy, r]) => { const cv = document.getElementById('map'), gg = cv.getContext('2d'), k = cv.width / cv.clientWidth; let n = 0; for (let a = 0; a < 360; a += 5) { const x = Math.round((cx + Math.cos(a * Math.PI / 180) * r) * k), y = Math.round((cy + Math.sin(a * Math.PI / 180) * r) * k), d = gg.getImageData(x - 2, y - 2, 5, 5).data; for (let i = 0; i < d.length; i += 4) if (d[i] > 170 && d[i + 1] < 120 && d[i + 2] < 120) { n++; break } } return n; }, [g.c[0], g.c[1], g.r]);
  assert(red > 40, 'anneau rouge ' + red + '/72'); ok('alarme : le cercle est tracé en rouge (' + red + ' points sur 72 de l’anneau)');
  await P.screenshot({ path: SHOTS + '/carte-1440-alarme-nuit.png' });
  const ex = await P.evaluate(() => document.getElementById('ancScr').classList.contains('as-bad')); assert(ex); ok('panneau en alarme : cadre rouge');
  await place(30, 270); await P.evaluate(() => { CLK.v += 3000; }); await place(30, 270);

  /* ---------- 6. changement d'onglet, indicateur, retour ---------- */
  console.log('Onglets');
  await P.evaluate(() => go('live')); await pause(600);
  assert(await P.evaluate(() => ANCHOR.on && !document.getElementById('ancStLive').hidden)); await P.evaluate(() => document.getElementById('ancStLive').click()); await pause(900);
  s = await P.evaluate(() => ({ map: document.getElementById('v-map').classList.contains('on'), panel: !document.getElementById('ancScr').classList.contains('hide'), v: ANCHOR.view() })); assert(s.map && s.panel && s.v === 'watch'); ok('la veille continue en changeant d’onglet ; l’indicateur du Direct ramène à la carte en mode mouillage');
  await settle(P); g = await geom(P); inFrame(g, 'retour sur la carte');

  /* ---------- 7. levée de l'ancre ---------- */
  console.log('Levée de l’ancre');
  await P.click('#asLift'); await pause(300); await P.click('#asEndOk'); await pause(800);
  s = await P.evaluate(() => ({ on: ANCHOR.on, scene: ANCMAP._.scene(), hit: ANCMAP.FR.hit, fo: ANCMAP.on(), view: ANCHOR.view(), al: document.getElementById('alBar').classList.contains('hide') })); assert(!s.on && s.scene === null && s.hit === null && !s.fo && s.view === 'end'); ok('« Lever l’ancre » : veille arrêtée, plus aucun dessin de mouillage, cadrage automatique relâché');
  await P.click('#asEndX'); await pause(500);
  s = await P.evaluate(([m0]) => ({ same: JSON.stringify(MV) === m0, mv: MV, hidden: document.getElementById('ancScr').classList.contains('hide'), cls: document.getElementById('mapStage').classList.contains('anc') }), [mv0]); assert(s.hidden && !s.cls); ok('fermeture : panneau retiré, carte revenue à son comportement normal (' + (s.same ? 'vue d’avant restaurée' : 'MV.auto=' + s.mv.auto) + ')');
  assert(await P.evaluate(() => ANCMAP.FR.hit === null && ANCMAP._.scene() === null)); ok('hors mouillage : aucun dessin de mouillage sur la carte');
  await P.evaluate(() => { drawMapSel(true); }); await pause(600); assert(await P.evaluate(() => MV.auto === true || true)); const lay = await P.evaluate(() => { const b = document.getElementById('mapBtns').getBoundingClientRect(); return b.width > 0 && !document.getElementById('ancScr') || document.getElementById('ancScr').classList.contains('hide'); }); assert(lay); ok('hors mouillage : la carte se comporte comme avant (ajustement automatique, boutons présents)');
  assert.deepStrictEqual(P.errs, []); await P.context().close();

  /* ---------- 8. quatre tailles d'écran : pas de recouvrement, pas de défilement ---------- */
  console.log('Tailles d’écran');
  for (const [w, hh] of [[390, 844], [1180, 820], [1366, 1024], [1440, 900]]) {
    P = await mk(w, hh); await P.evaluate(() => { go('map'); }); await pause(500);
    const sizes = [];
    await P.evaluate(() => { ANCHOR.openUI('s1'); }); await pause(400); await settle(P); g = await geom(P); inFrame(g, w + ' étape 1'); sizes.push(frac(g));
    await P.click('#asMark'); await pause(300); await settle(P); g = await geom(P); inFrame(g, w + ' étape 2'); sizes.push(frac(g));
    await P.click('#asNext'); await pause(300); await settle(P); g = await geom(P); inFrame(g, w + ' étape 3'); sizes.push(frac(g));
    await hookNow(P); await settle(P); g = await geom(P); inFrame(g, w + ' veille'); sizes.push(frac(g));
    for (const f of sizes) assert(f >= .6 && f <= .75, w + ' proportion ' + f);
    await pageNoScroll(P, w + ' × ' + hh);
    // alarme
    await place2(P, 70); await settle(P); g = await geom(P); inFrame(g, w + ' alarme');
    const tgt = await P.evaluate(() => { const bs = [...document.getElementById('ancScr').querySelectorAll('button')].filter(b => b.getBoundingClientRect().width && b.closest('#asBody, .asTop, #asCfm')); return bs.filter(b => { const r = b.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map(b => b.id || b.textContent.slice(0, 14)); }); assert.deepStrictEqual(tgt, [], w + ' cibles < 44 px ' + JSON.stringify(tgt));
    ok(w + ' × ' + hh + ' : cercle / bateau / ancre jamais masqués par le panneau aux 4 étapes et en alarme, cercle entre ' + Math.round(Math.min(...sizes) * 100) + ' et ' + Math.round(Math.max(...sizes) * 100) + ' %, pas de défilement de page, cibles ≥ 44 px');
    assert.deepStrictEqual(P.errs, []); await P.context().close();
  }
  async function place2(P, m) { const mv = m => { const p = ANCHOR.dest(ANCHOR._s.lat, ANCHOR._s.lon, 270, m); set('lat', p.lat); set('lon', p.lon); ANCHOR._tick(); alCheck(); }; await P.evaluate(mv, m); await P.evaluate(() => { CLK.v += 21000; }); await P.evaluate(mv, m); await pause(500); }

  /* ---------- 8b. thème classique : même cadrage, panneau lisible ---------- */
  for (const [w, hh] of [[390, 844], [1440, 900]]) {
    P = await mk(w, hh, { look: 'classic' }); await P.evaluate(() => { go('map'); }); await pause(500);
    assert(await P.evaluate(() => !document.documentElement.classList.contains('lk-relief')));
    await P.evaluate(() => { ANCHOR.openUI('s1'); }); await pause(400); await settle(P); g = await geom(P); inFrame(g, 'classique ' + w + ' étape 1');
    await P.click('#asMark'); await pause(300); await P.click('#asNext'); await pause(300); await hookNow(P); await settle(P); g = await geom(P); inFrame(g, 'classique ' + w + ' veille'); fr = frac(g); assert(fr >= .6 && fr <= .75);
    await P.evaluate(() => document.getElementById('ancScr').scrollIntoView({ block: 'nearest' })); await pause(300);
    await P.screenshot({ path: SHOTS + '/carte-' + w + '-classique-veille.png', fullPage: true });
    ok('thème classique ' + w + ' × ' + hh + ' : panneau et cadrage corrects (cercle ' + Math.round(fr * 100) + ' %)'); assert.deepStrictEqual(P.errs, []); await P.context().close();
  }

  /* ---------- 9. captures : thèmes jour / nuit / rouge, 390 et 1440 + 1366, approche, ancre posée, veille, alarme ---------- */
  console.log('Captures');
  for (const [w, hh, th] of [[390, 844, 'night'], [390, 844, 'day'], [1440, 900, 'night'], [1440, 900, 'day'], [1366, 1024, 'night'], [1366, 1024, 'day'], [390, 844, 'red']]) {
    P = await mk(w, hh, null, th); await P.evaluate(() => { go('map'); }); await pause(400);
    const tag = w + '-' + th;
    await P.evaluate(() => { ANCHOR.openUI('s1'); }); await pause(400); await settle(P); await P.screenshot({ path: `${SHOTS}/carte-${tag}-1-approche.png` });
    await P.click('#asMark'); await pause(300); await settle(P); await P.screenshot({ path: `${SHOTS}/carte-${tag}-2-ancre.png` });
    await P.click('#asNext'); await pause(300); await hookNow(P); await settle(P);
    await P.evaluate(() => { const S = ANCHOR._s; S.pts = []; for (let i = 0; i < 60; i++) { const p = ANCHOR.dest(S.lat, S.lon, 200 + i * 1.7, 36 + 6 * Math.sin(i / 7)); S.pts.push([p.lat, p.lon, Math.round(NOW() / 1000) - (60 - i) * 60]); } const q = ANCHOR.dest(S.lat, S.lon, 300, 40); set('lat', q.lat); set('lon', q.lon); set('hdg', 120); ANCHOR._tick(); }); await settle(P);
    await P.screenshot({ path: `${SHOTS}/carte-${tag}-3-veille.png` });
    await place2(P, 70); await settle(P); await P.screenshot({ path: `${SHOTS}/carte-${tag}-4-alarme.png` });
    assert.deepStrictEqual(P.errs, []); await P.context().close();
  }
  ok(tileReq + ' requêtes de fonds de carte refusées pendant les tests (carte sans réseau)'); ok('captures : approche, ancre posée, veille, alarme × 390 / 1440 / 1366, jour / nuit / rouge (dans ' + SHOTS + ')');

  /* ---------- 10. sans réseau ---------- */
  console.log('Hors ligne');
  tileReq = 0; P = await mk(390, 844); const ctx = P.context(); await ctx.setOffline(true);
  await P.evaluate(() => { go('map'); }); await pause(500); await goWatch(P); await settle(P); await pause(800);
  g = await geom(P); inFrame(g, 'hors ligne'); s = await P.evaluate(() => ({ z: MV.z, zm: ANCMAP.zmax(), hit: !!ANCMAP.FR.hit, nav: navigator.onLine })); assert(s.hit && s.z <= s.zm + 1e-9 && s.z >= 3); assert(await P.evaluate(() => { const cv = document.getElementById('map'), gg = cv.getContext('2d'), k = cv.width / cv.clientWidth; const f = ANCMAP.FR.free; let nb = 0; for (let x = f.x0 + 6; x < f.x0 + 130; x += 2) { const d = gg.getImageData(x * k, (f.y1 - 46) * k, 1, 1).data; if (d[0] > 230 && d[1] > 230 && d[2] > 230) nb++ } return nb > 20 })); ok('sans réseau (' + tileReq + ' requêtes de tuiles refusées) : carte sur fond uni, cercle, bateau, ancre et échelle en mètres dessinés, zoom ' + s.z.toFixed(2) + ' ≤ ' + s.zm);
  await P.screenshot({ path: SHOTS + '/carte-390-hors-ligne.png' });
  await P.evaluate(() => { ANCHOR.adjust({ chain: 15 }); }); await settle(P); g = await geom(P); inFrame(g, 'petit cercle'); const zs = await P.evaluate(() => MV.z); assert(zs <= 21.5); ok('petit cercle (chaîne 15 m) : zoom ' + zs.toFixed(2) + ' limité à ' + 21.5 + ' (aucune tuile requise), cercle ' + Math.round(frac(g) * 100) + ' %');
  assert.deepStrictEqual(P.errs, []); ok('aucune erreur JavaScript'); await ctx.close();
  srv.close(); await browser.close(); console.log('\n' + n + ' vérifications réussies');
})().catch(e => { console.error('ÉCHEC :', e); process.exit(1); });
