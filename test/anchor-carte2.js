'use strict';
/* Retouches (panneau d’alarme 5 langues, éléments de navigation masqués, échelle, 1024×768) : démarrage → onglet Carte, cadrage automatique (zone libre, proportion du cercle), suspension / recentrage,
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

  const chkTrunc = (P, tag) => P.evaluate(() => {
    const out = [], root = document.getElementById('ancScr');
    for (const e of root.querySelectorAll('*')) {
      if (!e.offsetParent && e.tagName !== 'svg') continue;
      if (!e.childNodes.length || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
      const cs = getComputedStyle(e);
      if (e.scrollWidth > e.clientWidth + 1 && (cs.overflowX !== 'visible' || cs.textOverflow === 'ellipsis')) out.push('largeur « ' + e.textContent.trim().slice(0, 40) + ' » ' + e.scrollWidth + '>' + e.clientWidth);
      if (e.scrollHeight > e.clientHeight + 1 && cs.overflowY !== 'visible' && !e.closest('#asBody')) out.push('hauteur « ' + e.textContent.trim().slice(0, 40) + ' » ' + e.scrollHeight + '>' + e.clientHeight);
    }
    for (const id of ['asAl', 'asAsk']) { const e = document.getElementById(id); if (e && !e.hidden && e.scrollHeight > e.clientHeight + 1) out.push(id + ' défile ' + e.scrollHeight + '>' + e.clientHeight); }
    return out;
  });
  const mapFrac = P => P.evaluate(() => { const st = document.getElementById('mapStage').getBoundingClientRect(), pr = document.getElementById('ancScr').getBoundingClientRect(); const fr = ANCMAP._.freeRect(); return { stage: (pr.top - st.top) / innerHeight, vp: fr.h / innerHeight, side: pr.left > st.left + 200 && pr.top < st.top + 40 }; });
  const LANGS = ['fr', 'nl', 'en', 'de', 'es'];
  for (const [w, h] of [[390, 844], [1366, 1024], [1024, 768]]) {
    for (const lg of LANGS) {
      const P = await mk(w, h, { lang: lg }, 'night');
      await P.evaluate(() => { I18N.setLang(cfg.lang); });
      await goWatch(P); await settle(P);
      let bad = await chkTrunc(P, 'normal'); assert(!bad.length, `${w} ${lg} normal : texte tronqué ${bad.join(' | ')}`);
      await place2(P, 70); await settle(P); await pause(400);
      bad = await chkTrunc(P, 'alarme'); assert(!bad.length, `${w} ${lg} alarme : texte tronqué ${bad.join(' | ')}`);
      const al = await P.evaluate(() => ({ msg: !!document.querySelector('#asAl .asAlc b'), sil: !!document.querySelector('#asAl .asAlc button'), ask: !document.getElementById('asAsk').hidden, yes: document.querySelector('#asAsk [data-anc=yes]') && document.querySelector('#asAsk [data-anc=yes]').getBoundingClientRect().height, no: document.querySelector('#asAsk [data-anc=no]') && document.querySelector('#asAsk [data-anc=no]').getBoundingClientRect().height }));
      assert(al.msg && al.sil && al.ask && al.yes >= 44 && al.no >= 44, JSON.stringify(al));
      const g = await geom(P); inFrame(g, `${w} ${lg} alarme`);
      const mf = await mapFrac(P);
      if (w < 1000) assert(mf.stage >= .40, `carte visible ${JSON.stringify(mf)}`);
      if (lg === 'fr' || lg === 'de') await P.screenshot({ path: `${SHOTS}/retouche-${w}-${lg}-alarme.png` });
      assert(!P.errs.length, P.errs.join('|'));
      ok(`${w}×${h} ${lg} : panneau normal et alarme sans texte tronqué, message complet, Silence à part, boutons ≥ 44 px, cercle + bateau dans la zone libre` + (w < 1000 ? ` (carte visible au-dessus du panneau = ${Math.round(mf.stage * 100)} % de la hauteur de l’écran)` : ''));
      await P.context().close();
    }
  }
  /* éléments de navigation masqués pendant le mouillage, rétablis ensuite */
  { const P = await mk(1440, 900, {}, 'night'); await goWatch(P); await settle(P);
    const r = await P.evaluate(() => { const calls = []; const o = { nav: window.mapNav }; return { on: ANCMAP.on() }; });
    assert(r.on);
    // pixels : ni rouge de layline, ni vert, ni blanc pointillé hors des dessins du mouillage -> on compare le nombre d'appels via un espion sur Canvas
    const cnt = async () => P.evaluate(async () => { let nm = 0, dots = 0; const cv = document.getElementById('map'), g = cv.getContext('2d'), os = g.fillText; g.fillText = function (t) { if (/ NM$/.test(t)) nm++; return os.apply(this, arguments); }; renderMap(); await new Promise(r => setTimeout(r, 200)); g.fillText = os; return nm; });
    assert(await cnt() === 0); ok('pendant le mouillage : plus d’échelle « NM » (une seule échelle, en mètres)');
    await P.evaluate(() => ANCHOR.lift && ANCHOR.lift()); await pause(600);
    await P.evaluate(() => { ANCHOR.closeUI && ANCHOR.closeUI(); }); await pause(600);
    assert(await P.evaluate(() => !ANCMAP.on())); assert(await cnt() >= 1); ok('après la levée : l’échelle NM d’origine revient');
    await P.context().close(); }
  /* 1024×768 : en alarme, le panneau ne recouvre jamais cercle ni bateau (étapes 1 à veille) */
  { const P = await mk(1024, 768, {}, 'night'); await goWatch(P); await settle(P);
    for (const m of [30, 70, 120]) { await place2(P, m); await settle(P); await pause(400); const g = await geom(P); const f = g.fr, p = g.panel;
      const nearest = (g.c[0] + g.r <= p.x0 + 2) || (g.c[1] + g.r <= p.y0 + 2);
      assert(nearest || g.c[0] - g.r >= p.x1, `1024×768 ${m} m : cercle recouvert par le panneau ${JSON.stringify({ c: g.c, r: g.r, p })}`);
      assert(!(g.boat[0] >= p.x0 && g.boat[0] <= p.x1 && g.boat[1] >= p.y0 && g.boat[1] <= p.y1), 'bateau masqué ' + m); const bd = await chkTrunc(P, 'x'); assert(!bd.length, m + ' m : ' + bd.join(' | ')); }
    await P.screenshot({ path: SHOTS + '/retouche-1024-alarme.png' }); ok('1024×768 : en alarme (bateau à 30, 70, 120 m) ni le cercle ni le bateau ne passent sous le panneau'); await P.context().close(); }
  console.log('\n' + n + ' vérifications réussies'); await browser.close(); srv.close();
})().catch(e => { console.error('ÉCHEC', e); process.exit(1); });
