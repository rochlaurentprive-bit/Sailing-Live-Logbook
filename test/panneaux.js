'use strict';
/* Panneaux solaires (Énergie › Panneaux) : position du soleil sur des cas connus, géométrie des ombres, répartition parallèle / série, mesure au régulateur,
   plafond du régulateur, position inconnue, glisser à la souris et au doigt, 5 langues, 390 et 360 px, bureau, aucune requête extérieure, aucune erreur JavaScript.
   Captures dans $SHOTS (défaut /tmp/panneaux/shots). */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), OUT = process.env.SHOTS || '/tmp/panneaux/shots'; fs.mkdirSync(OUT, { recursive: true });
const pause = ms => new Promise(r => setTimeout(r, ms)); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const near = (a, b, e, m) => assert(Math.abs(a - b) <= e, (m || '') + ' ' + a + ' ≠ ' + b);
const RAW = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const KEYS = RAW.slice(RAW.indexOf('@@PANNEAUX-RAW-START\n') + 21, RAW.indexOf('@@PANNEAUX-RAW-END')).trim().split('\n').map(l => l.split('|'));
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'); r.end(fs.readFileSync(f)) });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const mk = async (cfg, o) => { o = o || {}; const c = await b.newContext({ viewport: o.vp || { width: 390, height: 844 }, serviceWorkers: 'block', hasTouch: !!o.touch, isMobile: !!o.touch });
    await c.clock.install({ time: new Date('2026-06-18T13:10:00Z') }); await c.clock.resume();
    await c.addInitScript('localStorage.getItem("cfg")||localStorage.setItem("cfg",' + JSON.stringify(JSON.stringify(cfg)) + ');localStorage.setItem("ackResp","1");localStorage.setItem("piInit","1");');
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.route('**/*', r => { const u = r.request().url(); if (u.startsWith(U)) return r.continue(); r.abort() }); await p.goto(U); await pause(1800); return p; };
  const open = async p => { await p.evaluate(() => { go('energy'); EN.sub = 'pan'; PNX.UI.det = true; renderEnergy() }); await pause(900) };   // le détail du conseil est ouvert pour pouvoir le lire
  /* mode « Modifier l'installation », sur la vue voulue */
  /* tire la poignée d'inclinaison de la vue arrière jusqu'à (dx, dy) de la charnière, en pixels d'écran */
  const tireAngle = async (P, id, dx, dy) => { await P.locator('#pnxSvg').evaluate(e => e.scrollIntoView({ block: 'center' })); const [h, c] = await P.evaluate(id => { const r = $(`#pnxSvg [data-tilt="${id}"] circle`).getBoundingClientRect(), p = PNX.data().panels.find(x => x.id === id), M = PNX.mapArr(PNX.boat()), q = new DOMPoint(...M.P([p.x, p.y, p.z])).matrixTransform($('#pnxSvg').getScreenCTM()); return [[r.x + r.width / 2, r.y + r.height / 2], [q.x, q.y]] }, id);
    await P.mouse.move(h[0], h[1]); await P.mouse.down(); await P.mouse.move(c[0] + dx, c[1] + dy, { steps: 5 }); await P.mouse.up(); await pause(500) };
  const installe = async (p, vue) => { await p.click('[data-pnx=install]'); await pause(300); if (vue) await p.click(`[data-pv="${vue}"]`); await pause(500) };
  const demo = { src: 'demo', lang: 'fr', demoSpeed: 1 }, real = { src: 'signalk', host: '127.0.0.1:9', lang: 'fr' };
  const overflow = p => p.evaluate(() => ({ doc: document.documentElement.scrollWidth - innerWidth, out: [...document.querySelectorAll('#enBox *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) }).slice(0, 4).map(e => e.tagName + '.' + e.getAttribute('class')) }));

  console.log('Position du soleil (calcul embarqué)');
  let P = await mk(demo);
  const sun = await P.evaluate(() => { const noon = (lat, lon, day) => { let best = null; for (let m = 0; m < 1440; m++) { const t = Date.parse(day + 'T00:00:00Z') + m * 60000 + (lon > 90 ? -12 * 3600e3 : 0), s = sunPos(lat, lon, t); if (!best || s.el > best.el) best = { el: s.el, az: s.az, min: (t - Date.parse(day + 'T00:00:00Z')) / 60000 } } return best };
    return { gw: noon(51.4769, 0, '2026-06-21'), bx: noon(50.85, 4.35, '2026-12-21'), sy: noon(-33.87, 151.21, '2026-12-21'), eq: noon(0, 0, '2026-03-20'), lever: sunPos(0, 0, Date.parse('2026-03-20T06:30:00Z')), nord: sunPos(78.22, 15.65, Date.parse('2026-06-21T23:00:00Z')) } });
  near(sun.gw.el, 90 - 51.4769 + 23.437, 0.1, 'Greenwich'); near(sun.gw.az, 180, 1); near(sun.gw.min, 722, 4); ok('Greenwich, solstice d’été : ' + sun.gw.el.toFixed(2) + '° plein sud à midi solaire');
  near(sun.bx.el, 90 - 50.85 - 23.437, 0.1, 'Bruxelles'); near(sun.bx.min, 700, 4); ok('Bruxelles, solstice d’hiver : ' + sun.bx.el.toFixed(2) + '°');
  near(sun.sy.el, 90 - (33.87 - 23.437), 0.1, 'Sydney'); assert(sun.sy.az < 3 || sun.sy.az > 357); ok('Sydney, décembre : ' + sun.sy.el.toFixed(2) + '° au nord');
  assert(sun.eq.el > 89); near(sun.lever.az, 90, 0.5); assert(sun.lever.el > 3 && sun.lever.el < 8); assert(sun.nord.el > 10); ok('équateur à l’équinoxe (zénith, lever à l’est) et soleil de minuit au Spitzberg');

  console.log('Géométrie des ombres');
  const g = await P.evaluate(() => { const B = PNX.boat(), G = PNX.geometry(B), tri = PNX.tri, sq = (x0, x1, y) => [tri([x0, y, -1], [x1, y, -1], [x1, y, 1]), tri([x0, y, -1], [x1, y, 1], [x0, y, 1])];
    const T = sq(0, 1, 2), up = [0, 1, 0];
    const p = { n: 1, id: 'z', wc: 100, l: 1, w: 0.5, x: 20, y: 1, z: 0, az: 180, kind: 'flat', wire: 'par', reg: 'r' };   // à l’écart du bateau, à plat, longueur selon x
    const f = o => PNX.shadeOf(p, null, o, G, up, 10, 4).f;
    const half = f(sq(20, 25, 2)), all = f(sq(15, 25, 2)), none = f(sq(30, 31, 2)), under = f(sq(15, 25, 0.5));
    const q = PNX.quad({ ...p, kind: 'orient', ta: 90, tb: 0, pos: 'a', az: 90 }), qb = PNX.quad({ ...p, kind: 'orient', ta: 90, tb: 0, pos: 'b', az: 90 });
    // mât : un panneau posé sur le rouf, soleil bas venant de l’autre côté du mât
    const m = { ...p, x: -0.6, y: G.ry + 0.02, z: G.mz, w: 0.6, l: 0.8, az: 270 }, el = 20 * Math.PI / 180, masque = PNX.shadeOf(m, null, [], G, [Math.cos(el), Math.sin(el), 0], 16, 16).f, libre = PNX.shadeOf(m, null, [], G, [-Math.cos(el), Math.sin(el), 0], 16, 16).f;
    return { hit: [PNX.hit(T, [0.5, 0, 0], up), PNX.hit(T, [1.5, 0, 0], up), PNX.hit(T, [0.5, 3, 0], up)], half, all, none, under, na: q.n, nb: qb.n, bas: q.pt(0.5, 1), rel: qb.pt(0.5, 1), masque, libre } });
  assert.deepStrictEqual(g.hit, [true, false, false]); ok('rayon / triangle : touché, à côté, derrière');
  near(g.half, 0.5, 0.01); near(g.all, 1, 0); near(g.none, 0, 0); near(g.under, 0, 0); ok('écran à mi-largeur : 50 % d’ombre ; entier : 100 % ; à côté ou dessous : 0 %');
  near(g.na[0], 1, 1e-9); near(g.nb[1], 1, 1e-9); near(g.bas[1], 0.5, 1e-9); near(g.rel[0], 20.5, 1e-9); near(g.rel[1], 1, 1e-9); ok('panneau tribord : pendant il regarde dehors, relevé il est à plat vers l’extérieur');
  assert(g.masque > 0 && g.libre === 0, g.masque + ' ' + g.libre); ok('le mât et la voile ferlée portent ombre du côté opposé au soleil (' + Math.round(g.masque * 100) + ' %), rien de l’autre');

  console.log('Parallèle et série');
  const w = await P.evaluate(() => { const L = [{ wc: 110, wire: 'par', reg: 'r' }, { wc: 110, wire: 'par', reg: 'r' }], S = L.map(p => ({ ...p, wire: 'ser' }));
    const a = [10, 80], c = [10, 80]; const par = PNX.totalW(L, a), ser = PNX.totalW(S, c);
    const list = PNX.data().panels, sp = { el: 45, az: 90 }, B = PNX.boat(), each = list.map(p => PNX.panelW(p, null, sp, 0, list, B)); return { par, a, ser, c, each, sky: [PNX.clearSky(90), PNX.clearSky(0), PNX.cloudK(0), PNX.cloudK(1)] } });
  assert.strictEqual(w.par, 90); assert.deepStrictEqual(w.a, [10, 80]); ok('parallèle : les productions s’ajoutent, le panneau à l’ombre ne bride pas l’autre');
  assert.strictEqual(w.ser, 20); ok('série : le plus faible bride la chaîne');
  assert(w.each[1].w > 3 * w.each[0].w && w.each[0].cos < 0 && w.each[1].cos > 0.5); ok('soleil à tribord : le panneau tribord produit ' + w.each[1].w.toFixed(0) + ' W, le bâbord ' + w.each[0].w.toFixed(0) + ' W (diffus seul)');
  near(w.sky[0].ghi, 1040, 30); assert.strictEqual(w.sky[1].ghi, 0); assert.strictEqual(w.sky[2], 1); near(w.sky[3], 0.25, 1e-9); ok('ciel clair au zénith ≈ 1040 W/m², rien au coucher ; ciel couvert × 0,25');

  console.log('Écran (démo)');
  await open(P);
  assert.strictEqual(await P.evaluate(() => $('#enBox [data-pv].on').dataset.pv), 'arr'); ok('panneaux sur les filières : la vue « De l’arrière » est proposée d’emblée');
  await P.evaluate(() => { PNX.UI.ouvert.mes = true; renderEnergy() }); await pause(700);   // « Mesuré et attendu » est replié par défaut
  let t = await P.evaluate(() => $('#enBox').innerText);
  assert(/Panneau 1 · bâbord/.test(t) && /Panneau 2 · tribord/.test(t) && /ne mesure que le total/.test(t) && /estimation/.test(t) && /simulé en démo/.test(t)); ok('deux panneaux de 110 Wc en parallèle ; part par panneau dite « estimation » ; mesure de démo dite simulée');
  assert.deepStrictEqual(await P.evaluate(() => PNX.data().panels.map(p => [p.wc, p.wire, p.kind, p.reg])), [[110, 'par', 'orient', 'SmartSolar MPPT 75/15'], [110, 'par', 'orient', 'SmartSolar MPPT 75/15']]);
  assert(!/plafonne|limite du régulateur/.test(t)); ok('aucun plafond affirmé sans mesure');
  // conseil, puis positions mises à jour
  const adv = await P.evaluate(() => { PNX.data().panels.forEach(p => p.pos = 'a'); const a = PNX.advice(0.8); return { g: a.gain, lo: a.gmin, hi: a.gmax, best: a.best && Object.values(a.best) } });
  assert(adv.best && adv.g > 5 && adv.lo <= adv.g && adv.hi >= adv.g); await P.evaluate(() => renderEnergy()); await pause(600);
  t = await P.evaluate(() => $('#pnxAdv').innerText); assert(/À envisager : (mettre|incliner|laisser)/.test(t) && /Gain estimé d’environ \d+ W \(entre \d+ et \d+ W\)/.test(t) && !/chang(e|er) de cap/.test(t)); ok('conseil chiffré avec marge : ' + t.split('\n')[1]);
  await P.click('#pnxAdv [data-pnx=apply]'); await pause(500); assert(await P.evaluate(() => PNX.data().panels.some(p => p.pos === 'b'))); ok('« C’est fait » met à jour les positions');
  assert(await P.evaluate(() => [...document.querySelectorAll('#enBox .pnx button,#enBox .pnx input:not([type=checkbox]),#enBox .pnx select,#enBox .enTabs button')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 40).length === 0)); ok('cibles tactiles hautes (≥ 40 px, soit la taille des onglets existants)');
  for (const v of ['top', 'side', 'arr', '3d']) { await P.click(`[data-pv="${v}"]`); await pause(400); const o = await overflow(P); assert.deepStrictEqual(o, { doc: 0, out: [] }, v + JSON.stringify(o)); await P.screenshot({ path: path.join(OUT, 'demo-390-' + v + '.png') }); }
  ok('390 px : aucune des quatre vues ne déborde');
  // la vue en volume change avec l’heure
  const im = []; for (const h of [8, 13, 20]) { await P.evaluate(h => { const s = $('#pnxHour'); s.value = h; s.dispatchEvent(new Event('input', { bubbles: true })) }, h); await pause(300); im.push(await P.evaluate(() => $('#pnxCv').toDataURL())); await P.screenshot({ path: path.join(OUT, 'volume-' + h + 'h.png') }); }
  assert(new Set(im).size === 3 && im.every(s => s.length > 20000)); ok('vue en volume dessinée et différente à 8 h, 13 h et 20 h');
  await P.click('[data-pnx=sim]'); await P.click('[data-pnx=play]'); await pause(900); assert(await P.evaluate(() => PNX.UI.play !== 0 && PNX.UI.hour != null)); await P.click('[data-pnx=play]'); ok('« Voir la journée » anime le curseur');
  await P.context().close();

  console.log('Glisser à la souris');
  P = await mk(demo); await open(P); P.on('dialog', d => d.accept()); await installe(P, 'top');
  const at = async sel => { let r = null; for (let k = 0; k < 20 && !(r = await P.locator(sel).first().boundingBox()); k++) await pause(100);   /* le dessin peut être en train d’être refait */ return [r.x + r.width / 2, r.y + r.height / 2] };
  const pp = () => P.evaluate(() => { const p = PNX.data().panels.find(x => x.n === 2); return { x: p.x, y: p.y, z: p.z, az: p.az, spot: p.spot, tilt: p.pos === 'b' ? p.tb : p.ta } });
  await P.evaluate(() => { PNX.UI.sel = PNX.data().panels[1].id; renderEnergy() }); await pause(500);
  let id = await P.evaluate(() => PNX.data().panels[1].id), a0 = await pp(), c = await at(`#pnxSvg [data-pan="${id}"] circle`);
  await P.mouse.move(c[0], c[1]); await P.mouse.down(); await P.mouse.move(c[0] - 20, c[1] - 60, { steps: 6 }); await P.mouse.up(); await pause(500);
  let a1 = await pp(); assert(a1.x < a0.x - 0.3 && a1.z > a0.z + 1 && a1.spot === 'libre', JSON.stringify([a0, a1])); ok('vue de dessus : panneau déplacé vers bâbord et vers l’étrave');
  const h = await at(`#pnxSvg [data-rot="${id}"] circle`), cc = await at(`#pnxSvg [data-pan="${id}"] circle`);
  await P.mouse.move(h[0], h[1]); await P.mouse.down(); await P.mouse.move(cc[0], cc[1] + 70, { steps: 6 }); await P.mouse.up(); await pause(500);
  assert.strictEqual((await pp()).az, 180); ok('poignée : panneau tourné vers l’arrière (180°)');
  assert.strictEqual(await P.evaluate(() => JSON.parse(localStorage.getItem('cfg')).pnxDemo.panels[1].az), 180); ok('position enregistrée');
  await P.click('[data-pv="side"]'); await pause(400); a0 = await pp(); c = await at(`#pnxSvg [data-pan="${id}"] circle`);
  await P.mouse.move(c[0], c[1]); await P.mouse.down(); await P.mouse.move(c[0] + 30, c[1] - 30, { steps: 6 }); await P.mouse.up(); await pause(500);
  a1 = await pp(); assert(a1.y > a0.y + 0.5 && a1.z > a0.z + 0.5); ok('vue de profil : panneau monté et avancé');
  await P.context().close();

  console.log('Relief : repères et poignées');
  P = await mk(demo, { vp: { width: 360, height: 780 } }); await open(P); P.on('dialog', d => d.accept()); await installe(P, 'top');
  await P.evaluate(() => { PNX.UI.sel = PNX.data().panels[1].id; renderEnergy() }); await pause(600);
  id = await P.evaluate(() => PNX.data().panels[1].id);
  const tailles = () => P.evaluate(() => $$('#pnxSvg circle[fill=transparent],#pnxSvg rect[fill=transparent]').map(e => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height)));
  for (const v of ['top', 'side']) {
    await P.click(`[data-pv="${v}"]`); await pause(500); await P.locator('#pnxSvg').scrollIntoViewIfNeeded();
    const sz2 = await tailles(); assert(sz2.length >= (v === 'top' ? 5 : 4) && Math.min(...sz2) >= 43.9, sz2.join());   // de profil, un panneau de filière n’a plus de poignée d’angle (elle est vue de l’arrière)
    // la pastille du numéro n’est recouverte par aucun panneau, et se saisit comme le panneau
    const libre = await P.evaluate(() => $$('#pnxSvg g[data-pan] > rect:not([fill=transparent])').map(r => { const b = r.getBoundingClientRect(), e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return e.closest('g') === r.parentNode }));
    assert(libre.length === 2 && libre.every(Boolean), v + libre.join());
    for (const sel of [`#pnxSvg [data-pan="${id}"] circle`, `#pnxSvg g[data-pan="${id}"] > rect:not([fill=transparent])`]) {
      const fond = await P.evaluate(() => $('#pnxSvg > g').innerHTML.length), av = await pp(), c0 = await at(`#pnxSvg [data-pan="${id}"] circle`), de = await at(sel), echelle = await P.evaluate(() => { const B = PNX.boat(), v = $('#pnxSvg').dataset.v; return $('#pnxSvg').getScreenCTM().a * (v === 'top' ? Math.min(300 / (B.loa + 0.7), 300 / (B.beam + 2.4)) : 330 / (B.loa + 0.9)) });
      await P.mouse.move(de[0], de[1]); await P.mouse.down(); /* vue de dessus : on tire vers bâbord — la poupe élargie place le panneau tribord à 1,60 m de l’axe (1,34 avant), deux glissers vers tribord buteraient sur la limite beau/2 + 0,70 m */
      const gx = v === 'top' ? -12 : 12;
      await P.mouse.move(de[0] + gx, de[1] - 18, { steps: 4 }); await P.mouse.up(); await pause(500);
      const ap2 = await pp(), c1 = await at(`#pnxSvg [data-pan="${id}"] circle`);
      near(c1[0] - c0[0], gx, 1.5); near(c1[1] - c0[1], -18, 1.5);
      if (v === 'top') { near(ap2.x - av.x, gx / echelle, 0.02); near(ap2.z - av.z, 18 / echelle, 0.02) } else { near(ap2.z - av.z, 12 / echelle, 0.02); near(ap2.y - av.y, 18 / echelle, 0.02) }
      assert(fond > 1000);
    }
    ok((v === 'top' ? 'dessus' : 'profil') + ' : pastilles non recouvertes, cibles ≥ 44 px à 360, le panneau suit exactement (par le panneau comme par son numéro)');
  }
  const rouge = await P.evaluate(async () => { document.documentElement.dataset.theme = 'red'; await new Promise(r => setTimeout(r, 300)); const bad = ($('#pnxSvg').innerHTML.match(/#[0-9a-f]{6}/gi) || []).filter(h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return h !== '#1A0B00' && h.toUpperCase() !== '#1A0B00' && (g > r * 0.6 + 8 || b > r * 0.6 + 8) }); document.documentElement.dataset.theme = 'day'; return [...new Set(bad)] });
  assert.deepStrictEqual(rouge, []); ok('thème rouge : le dessin n’emploie que du rouge');
  assert(!(await P.evaluate(() => /<filter|filter=/.test($('#pnxSvg').outerHTML)))); ok('aucun filtre SVG');
  await P.context().close();

  console.log('Angle au choix');
  P = await mk({ ...demo, pnxDemo: { regs: {}, boat: {}, panels: [{ id: 'old1', n: 1, wc: 110, l: 1.08, w: 0.54, x: -1.34, y: 1.63, z: -3.46, az: 270, spot: 'ab', kind: 'orient', ta: 90, tb: 0, pos: 'b', tilt: 30, wire: 'par', reg: 'SmartSolar MPPT 75/15' },
    { id: 'old2', n: 2, wc: 110, l: 1.08, w: 0.54, x: 1.34, y: 1.63, z: -3.46, az: 90, spot: 'at', kind: 'orient', ta: 70, tb: 10, pos: 'a', tilt: 30, wire: 'par', reg: 'SmartSolar MPPT 75/15' }] } }, { vp: { width: 360, height: 780 } }); await open(P);
  const st = () => P.evaluate(() => PNX.data().panels.map(p => [PNX.tiltOf(p), p.ang ?? null, p.pos, p.ta, p.tb]));
  assert.deepStrictEqual(await st(), [[0, null, 'b', 90, 0], [70, null, 'a', 70, 10]]); ok('réglages d’avant relus tels quels : angle repris de la position enregistrée, rien n’est réécrit');
  assert.deepStrictEqual(await P.evaluate(() => $$('#pnxTiles [data-angv]').map(e => e.textContent)), ['0°', '70°']);
  const watts = () => P.evaluate(() => $$('#pnxTiles [data-ptile] b').map(e => e.textContent).join());
  await P.evaluate(() => { PNX.UI.hdg = 250; renderEnergy() }); await pause(500);   // cap fixé : la démo qui tourne ne rend plus la comparaison aléatoire
  await P.click('[data-pv="3d"]'); await pause(400); const im0 = await P.evaluate(() => $('#pnxCv').toDataURL()), w0 = await watts();
  // pendant le geste (évènement « input »), le curseur reste le même élément et la puissance suit
  const live = await P.evaluate(() => { const s = $('#pnxTiles [data-pang=old1]'); s.value = 45; s.dispatchEvent(new Event('input', { bubbles: true })); return { same: s === $('#pnxTiles [data-pang=old1]'), v: $('#pnxTiles [data-angv]').textContent, saved: JSON.parse(localStorage.getItem('cfg')).pnxDemo.panels[0].ang ?? null } });
  assert(live.same && live.v === '45°' && live.saved === null); for (let k = 0; k < 20 && (await watts()) === w0; k++) await pause(50);   // le redessin suit à l'image suivante : on lui laisse jusqu'à une seconde
  assert.notStrictEqual(await watts(), w0); assert.notStrictEqual(await P.evaluate(() => $('#pnxCv').toDataURL()), im0); ok('curseur à 45° : puissance estimée et vue en volume suivent pendant le réglage');
  await P.evaluate(() => $('#pnxTiles [data-pang=old1]').dispatchEvent(new Event('change', { bubbles: true }))); await pause(400);
  assert.deepStrictEqual((await st())[0].slice(0, 2), [45, 45]);
  await P.click('#pnxTiles [data-pstep="old1:-5"]'); await pause(300); assert.strictEqual((await st())[0][0], 40); assert.strictEqual((await st())[0][2], 'b');
  assert.strictEqual(await P.evaluate(() => JSON.parse(localStorage.getItem('cfg')).pnxDemo.panels[0].ang), 40); ok('− / + par pas de 5°, angle enregistré ; « pos » reste sur la position la plus proche');
  await P.click('#pnxTiles [data-ppos="old2:0"]'); await pause(300); assert.strictEqual((await st())[1][0], 0); await P.click('#pnxTiles [data-ppos="old2:90"]'); await pause(300); assert.strictEqual((await st())[1][0], 90); ok('raccourcis « Pend » (90°) et « À plat » (0°)');
  const sz = await P.evaluate(() => $$('#pnxTiles button,#pnxTiles input').map(e => { const r = e.getBoundingClientRect(); return Math.min(r.height, e.type === 'range' ? r.height : r.width) })); assert(Math.min(...sz) >= 43.9, sz.join()); assert.deepStrictEqual(await overflow(P), { doc: 0, out: [] });
  assert(await P.evaluate(() => { const r = $$('#pnxTiles [data-ptile]').map(e => e.getBoundingClientRect()); return r.length === 2 && r[1].top >= r[0].bottom && r.every(x => x.height <= 150) })); ok('360 px : une ligne compacte par panneau, cibles d’au moins 44 px, pas de débordement');
  /* la poignée de la vue arrière règle le même angle ; le panneau 1 est à bâbord : « dehors » est à gauche */
  await P.click('[data-pv="arr"]'); await pause(300); await P.evaluate(() => { PNX.UI.sel = 'old1'; renderEnergy() }); await pause(500);
  await tireAngle(P, 'old1', -40, 40 * Math.tan(60 * Math.PI / 180));
  assert.deepStrictEqual((await st())[0].slice(0, 2), [60, 60]); assert.strictEqual(await P.evaluate(() => $('#pnxTiles [data-angv]').textContent), '60°'); assert.deepStrictEqual((await st())[0].slice(3), [90, 0]); ok('la poignée de la vue arrière règle le même angle (60°), sans toucher aux deux positions');
  // demi-tour : face vers l’intérieur, bornes, course d’un quart de tour
  const inv = await P.evaluate(() => { const p = { ...PNX.data().panels[1] }; PNX.setAngle(p, -90); const q = PNX.quad(p), r = { n: q.n, haut: q.pt(0.5, 1)[1] - p.y, a: p.ang };
    PNX.setAngle(p, -200); r.min = p.ang; PNX.setAngle(p, 200); r.max = p.ang;
    const c = { ...p, course: 90 }; PNX.setAngle(c, -45); r.quart = c.ang; r.lu = PNX.tiltOf({ ...c, ang: -45 }); return r });
  near(inv.n[0], -1, 1e-9); assert(inv.haut > 0.5 && inv.a === -90 && inv.min === -90 && inv.max === 90 && inv.quart === 0 && inv.lu === 0, JSON.stringify(inv)); ok('face vers l’intérieur : panneau debout, normale vers le bateau ; bornes −90/+90, course de 90° bornée à plat');
  // à l’intérieur, le gréement et le bimini font de l’ombre
  const om = await P.evaluate(() => { const B = PNX.boat(), p = PNX.data().panels[1], C = PNX.geometry(B).C; let max = 0;
    for (let el = 15; el <= 75; el += 10) for (let az = 200; az <= 340; az += 20) { const r = PNX.panelW({ ...p, ang: -45 }, null, { el, az }, 0, [p], B, 9, 4); max = Math.max(max, r.shade) } return max });
  assert(om > 0, om); ok('face vers l’intérieur : ombres du bateau prises en compte (jusqu’à ' + Math.round(om * 100) + ' %)');
  await P.evaluate(() => { const s = $('#pnxTiles [data-pang=old1]'); s.value = 135; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })) }); await pause(400);
  assert.strictEqual((await st())[0][0], -45); assert.deepStrictEqual(await P.evaluate(() => [$('#pnxTiles [data-angv]').textContent, $('#pnxTiles [data-angw]').textContent]), ['45°', 'face vers l’intérieur']); assert.deepStrictEqual(await overflow(P), { doc: 0, out: [] }); ok('curseur au-delà de « à plat » : 45°, face vers l’intérieur');
  // le conseil suit le bimini : « face vers l’intérieur » quand il est replié, pas sous la toile quand il est ouvert
  const tout = await P.evaluate(() => { const r = [false, true].map(o => { PNX.data().boat.bimOpen = o; PNX.data().panels.forEach(p => p.ang = 90); const a = PNX.advice(0.8); return a.best && Object.values(a.best) }); delete PNX.data().boat.bimOpen; return r });
  /* Avant la poupe large, rien n'était conseillé vers l'intérieur sous le bimini ouvert. Depuis, l'angle presque à plat (−5 à −10°) du panneau côté ombre
     gagne quelques watts sur l'heure qui vient (soleil qui descend sous la toile) : on vérifie que la toile bride toujours le conseil. */
  assert(tout[0] && tout[0].some(v => v < 0) && (!tout[1] || Math.min(...tout[1]) > Math.min(...tout[0])), JSON.stringify(tout)); ok('conseil sur toute la course : bimini replié ' + JSON.stringify(tout[0]) + ', ouvert ' + JSON.stringify(tout[1]));
  // conseil : un angle intermédiaire, puis appliqué
  const a = await P.evaluate(() => { PNX.data().panels.forEach(p => { p.ang = 90 }); renderEnergy(); const a = PNX.advice(0.8); return { best: a.best, small: a.small, g: a.gain, lo: a.gmin } });
  assert(a.best && !a.small && a.lo > 0 && a.lo <= a.g && Object.values(a.best).some(v => v > 0 && v < 90) && Object.values(a.best).every(v => v % 5 === 0 && v >= -90 && v <= 90), JSON.stringify(a)); await pause(600);
  const tx = await P.evaluate(() => $('#pnxAdv').innerText); assert(/(incliner|mettre) le panneau \d \((bâbord|tribord)\) (à \d+°|à plat)/.test(tx), tx); ok('conseil d’angle : ' + tx.split('\n')[1]);
  const vise = await P.evaluate(() => { const b = PNX.advice(PNX.DEMO_EFF).best; $('#pnxAdv [data-pnx=apply]').click(); return b }); await pause(600); const ap = await st(); assert.deepStrictEqual(ap.map(x => x[0]), ['old1', 'old2'].map(k => vise[k])); ok('« C’est fait » applique les angles conseillés');
  const again = await P.evaluate(() => { const a = PNX.advice(0.8); return !a.best || a.small }); assert(again); ok('une fois appliqué, rien de plus n’est proposé (gain sous l’incertitude)');
  await P.context().close();

  console.log('Bimini et capote');
  P = await mk(demo); await open(P);
  const G = () => P.evaluate(() => PNX.geometry(PNX.boat()).F.filter(f => f.k === 'toile').length);
  const omb = () => P.evaluate(() => { const B = PNX.boat(), C = PNX.geometry(B).C, p = { ...PNX.data().panels[1], x: 0, y: C.bimY - 0.5, z: C.bimZ, kind: 'flat', spot: 'libre' }; return PNX.panelW(p, null, { el: 80, az: 180 }, 0, [p], B, 9, 4).shade });
  assert((await omb()) > 0.9); const n0 = await G(); const pressed = () => P.evaluate(() => $$('#enBox [data-abri].on').map(b => b.dataset.abri));
  assert.deepStrictEqual(await pressed(), ['bim:ouvert', 'hood:levee']); ok('par défaut : bimini ouvert, capote levée ; le bimini masque un panneau placé dessous');
  await P.click('[data-abri="bim:replie"]'); await pause(500); assert((await omb()) < 0.1); assert((await G()) < n0); assert.deepStrictEqual(await pressed(), ['bim:replie', 'hood:levee']);
  assert.strictEqual(await P.evaluate(() => JSON.parse(localStorage.getItem('cfg')).pnxDemo.boat.bimOpen), false); ok('bimini replié : plus d’ombre, toile roulée, état mémorisé');
  await P.reload(); await pause(1800); await open(P); assert.deepStrictEqual(await pressed(), ['bim:replie', 'hood:levee']); ok('état relu après rechargement');
  await P.click('[data-abri="bim:aucun"]'); await pause(400); assert((await omb()) === 0); await P.click('[data-abri="bim:ouvert"]'); await pause(400); assert((await omb()) > 0.9); await P.click('[data-abri="hood:baissee"]'); await pause(400); assert.deepStrictEqual(await pressed(), ['bim:ouvert', 'hood:baissee']); ok('pas de bimini, rouvert, capote baissée');
  const ref = await P.evaluate(() => { const B = PNX.boat(), C = PNX.geometry(B).C, L = PNX.data().panels, p = L[1], f = (ang, az, ouvert) => { const b = { ...B, bimOpen: ouvert }; return PNX.panelW({ ...p, ang }, null, { el: 45, az }, 0, [p], b, 18, 8).shade };
    return { L: [B.bimL, C.z1 - C.z0], W: [B.bimW, B.beam * 0.54], h: C.bimY - (C.y - 0.38), rail: 2 * Math.abs(p.x) * 0.98, charniere: p.y - (B.fb * (1 + 0.35 * 0.17 * 0.17)), pl: p.l, haut: p.y + p.w, toile: C.bimY, dedans: [f(-45, 270, true), f(-45, 270, false)], pend: [f(90, 90, true), f(90, 90, false)], plat: [f(0, 270, true), f(0, 270, false)] } });
  near(ref.L[0], ref.L[1], 0.02); near(ref.W[0], ref.rail, 0.03); assert(ref.W[0] > ref.W[1] + 0.5); near(ref.h, 1.9, 1e-9); assert(ref.pl < ref.L[0] && ref.haut < ref.toile); near(ref.charniere, 0.62, 0.02); ok('référence : panneau accroché à la filière haute, bimini de filière à filière sur tout le cockpit (' + ref.L[0] + ' × ' + ref.W[0] + ' m), toile à 1,90 m du plancher (estimation) ; panneaux plus courts, sous la toile');
  assert(ref.dedans[0] > ref.dedans[1] + 0.2 && ref.plat[0] > ref.plat[1] && ref.pend[0] === ref.pend[1], JSON.stringify(ref)); ok('soleil de l’autre bord : la toile masque le panneau tourné vers l’intérieur (' + Math.round(ref.dedans[0] * 100) + ' % contre ' + Math.round(ref.dedans[1] * 100) + ' %) ; « pend » côté soleil reste dégagé');
  const haut = await P.evaluate(() => { const B = PNX.boat(), p = PNX.data().panels[1]; return [[-90, 60], [0, 45], [90, 45]].map(([ang, el]) => PNX.panelW({ ...p, ang }, null, { el, az: 270 }, 0, [p], B, 18, 8).shade) });
  assert(haut[0] > 0.9 && haut[1] > 0.9 && haut[2] === 0, haut.join()); ok('soleil de l’autre bord : debout (60°) et à plat (45°) sont sous l’ombre de la toile, « pend » ne l’est pas');
  assert.strictEqual(await P.evaluate(() => { PNX.data().boat.bimH = 1.55; const v = PNX.boat().bimS; delete PNX.data().boat.bimH; return v }), 1.93); ok('ancienne hauteur « au-dessus du pont » reprise au-dessus du plancher');
  const posee = await P.evaluate(() => { const p = PNX.newPanel(3, 'bim', 100); PNX.data().panels.push(p); const B = PNX.boat(), sp = { el: 50, az: 180 }; const a = PNX.panelW(p, null, sp, 0, PNX.data().panels, B).w; B.bimOpen = false; const b = PNX.panelW(p, null, sp, 0, PNX.data().panels, B); PNX.data().panels.pop(); return [a, b.w, b.plie] });
  assert(posee[0] > 20 && posee[1] === 0 && posee[2]); ok('un panneau posé sur le bimini est compté replié avec lui');
  const info = await P.evaluate(() => { const B = PNX.boat(), C = PNX.geometry(B).C, p = PNX.data().panels[1]; Object.assign(p, { x: 0, y: C.bimY - 0.5, z: C.bimZ, kind: 'flat', spot: 'libre' }); renderEnergy(); return PNX.bimShade().map(x => x.n) });
  await pause(700); const ta = await P.evaluate(() => $('#pnxAdv').innerText); assert.deepStrictEqual(info, [2]); assert(/Le bimini fait de l’ombre au panneau 2\./.test(ta) && !/repli/i.test(ta), ta); ok('conseil : le bimini est signalé comme cause d’ombre, sans dire de le replier');
  const jour = await P.evaluate(() => { const t = enMid(NOW()), wh = () => PNX.dayClear(t, 0, 24).wh, B = data => PNX.data().boat; B().bimOpen = true; const a = wh(); B().bimOpen = false; const b = wh(); return [a, b] });
  assert(jour[1] > jour[0] * 1.05, jour.join()); ok('« Mouillage, 3 jours » (même calcul journalier) suit l’état du bimini : ' + jour.map(Math.round).join(' Wh ouvert, ') + ' Wh replié');
  assert.deepStrictEqual(await overflow(P), { doc: 0, out: [] }); await P.context().close();

  console.log('Poupe large, bôme et bimini');
  P = await mk(demo); await open(P);
  const forme = await P.evaluate(() => { const B = PNX.boat(), h = u => 2 * PNX.halfAt(B, u); let max = 0, um = 0; for (let u = 0; u <= 1; u += 0.005) if (h(u) > max) { max = h(u); um = u } return { beam: B.beam, tw: B.tw, t: h(0), max, um, etrave: h(1), rail: PNX.data().panels.map(p => Math.abs(p.x)), hx: PNX.halfAt(B, 0.17), bimW: B.bimW } });
  near(forme.t, forme.tw, 0.005); near(forme.tw, 0.88 * forme.beam, 0.006); near(forme.max, forme.beam, 0.005); assert(forme.um > 0.35 && forme.um < 0.45 && forme.etrave < 0.01, JSON.stringify(forme)); ok('poupe large : ' + forme.tw.toFixed(2) + ' m au tableau pour ' + forme.beam.toFixed(2) + ' m de bau (estimation), maître-bau reculé à ' + Math.round(forme.um * 100) + ' %');
  forme.rail.forEach(x => near(x, forme.hx, 0.006)); ok('les panneaux de l’exemple restent sur la filière (' + forme.rail[0] + ' m de l’axe)');
  const suit = await P.evaluate(() => { PNX.data().boat.tw = 2.4; PNX.boat(); const a = PNX.data().panels.map(p => p.x), hx = PNX.halfAt(PNX.boat(), 0.17); delete PNX.data().boat.tw; PNX.boat(); return { a, hx, b: PNX.data().panels.map(p => p.x) } });
  near(suit.a[1], suit.hx, 0.006); near(suit.b[1], forme.rail[1], 0.006); ok('largeur au tableau réglée à 2,40 m : les panneaux de filière suivent');
  const anciens = await P.evaluate(() => { const o = PNX.data(); delete o.rail; o.panels[0].x = -1.35; o.panels[1].x = 1.1; o.panels[1].spot = 'libre'; PNX.boat(); const r = o.panels.map(p => p.x); o.panels[1].spot = 'at'; o.panels[1].x = o.rail; return r });
  near(anciens[0], -forme.rail[0], 0.006); assert.strictEqual(anciens[1], 1.1); ok('réglages d’avant : le panneau de filière est recalé, celui placé à la main ne bouge pas');
  /* croisement : on parcourt les facettes réelles de la bôme (voile comprise) et de la toile du bimini */
  const jeu = () => P.evaluate(() => { const B = PNX.boat(), G = PNX.geometry(B), C = G.C, toile = G.F.filter(f => f.bm), bome = G.F.filter(f => f.bo), W = C.bimW / 2; let min = 99;
    for (const f of bome) for (const q of f.p) if (toile.length && B.bimOpen && Math.abs(q[0]) <= W && Math.abs(q[2] - C.bimZ) <= C.bimL / 2) min = Math.min(min, q[1] - Math.max(...toile.flatMap(t => t.p.map(v => v[1])))); 
    return { min, n: toile.length, al: C.alertes.map(a => a[0]), bimY: C.bimY, by: G.by, L: C.bimL, txt: [...document.querySelectorAll('#enBox .pnx-alerte')].map(e => e.textContent) } });
  const def = await jeu(); assert(def.n > 0 && def.min > 0.1 && !def.al.length && !def.txt.length, JSON.stringify(def)); ok('par défaut : aucun croisement, ' + def.min.toFixed(2) + ' m entre la toile du bimini et le dessous de la bôme ou de la voile ferlée');
  for (const lf of [[{ boomH: 1.2 }, 'bimY'], [{ boomH: 0.6 }, 'bimL'], [{ boomH: 0.6, boomL: 6 }, 'bimX']]) {
    await P.evaluate(o => { Object.assign(PNX.data().boat, { boomH: 1.7, boomL: 3.78 }, o); renderEnergy() }, lf[0]); await pause(500); const c = await jeu();
    assert(c.al.includes(lf[1]) && c.txt.length >= 1 && /bôme/.test(c.txt[0]), JSON.stringify([lf, c]));
    if (lf[1] === 'bimY') assert(c.min > 0.02 && c.bimY < def.bimY, JSON.stringify(c)); else if (lf[1] === 'bimX') assert(c.n === 0, JSON.stringify(c)); else assert(c.L < def.L && c.min > 90, JSON.stringify(c));
    ok('cotes qui se croisent (bôme à ' + lf[0].boomH + ' m du pont) : ' + c.txt[0].split(' : ')[1].slice(0, 70) + '…');
  }
  const capote = await P.evaluate(() => { Object.assign(PNX.data().boat, { boomH: 0.65, boomL: 3.78 }); const C = PNX.geometry(PNX.boat()).C; return [C.alertes.map(a => a[0]), C.hoodH] });
  assert(capote[0].includes('capote') && capote[1] < 0.42, JSON.stringify(capote)); ok('bôme basse : la capote est abaissée et signalée');
  await P.evaluate(() => { delete PNX.data().boat.boomH; delete PNX.data().boat.boomL; renderEnergy() }); await pause(500);
  const om2 = await P.evaluate(() => { const B = PNX.boat(), G = PNX.geometry(B), p = { ...PNX.data().panels[0], x: 0, y: G.by - 0.3, z: G.mz - 1.5, kind: 'flat', spot: 'libre' }; return PNX.panelW(p, null, { el: 89, az: 0 }, 0, [p], { ...B, bim: false }, 9, 4).shade });
  assert(om2 > 0.2, om2); ok('l’ombre de la bôme et de la voile ferlée reste calculée (' + Math.round(om2 * 100) + ' % sur un panneau placé dessous)');
  /* thème rouge : les pixels de la vue en volume */
  await P.click('[data-pv="3d"]'); await pause(500);
  const px = () => P.evaluate(() => { const c = $('#pnxCv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let bad = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && (d[i + 1] > d[i] * 0.6 + 12 || d[i + 2] > d[i] * 0.6 + 12)) bad++; return bad / (d.length / 4) });
  assert((await px()) > 0.5); await P.evaluate(() => { document.documentElement.dataset.theme = 'red' }); await pause(600); const rg = await px(); assert(rg < 0.001, rg); await P.screenshot({ path: path.join(OUT, 'volume-rouge.png') }); ok('thème rouge : la vue en volume passe au rouge (et se redessine au changement de thème)');
  await P.context().close();

  {
  console.log('Profil : le bord regardé');
  P = await mk(demo); await open(P); P.on('dialog', d => d.accept()); await installe(P, 'side');
  const ids = await P.evaluate(() => PNX.data().panels.map(p => p.id));   // [bâbord, tribord]
  const pan = i => P.evaluate(i => { const p = PNX.data().panels[i]; return { x: p.x, y: p.y, z: p.z, az: p.az, spot: p.spot, a: PNX.tiltOf(p) } }, i);
  const centre = async sel => { await P.locator(sel).first().evaluate(e => e.scrollIntoView({ block: 'center' })); let r = null; for (let k = 0; k < 20 && !(r = await P.locator(sel).first().boundingBox()); k++) await pause(100); return [r.x + r.width / 2, r.y + r.height / 2] };
  const tire = async (de, dx, dy) => { await P.mouse.move(de[0], de[1]); await P.mouse.down(); await P.mouse.move(de[0] + dx, de[1] + dy, { steps: 5 }); await P.mouse.up(); await pause(500) };
  const txtSvg = () => P.evaluate(() => $('#pnxSvg').textContent);
  for (const [bord, i, sens, vu, autre] of [['t', 1, 1, /Vu de tribord, étrave à droite/, /côté bâbord/], ['b', 0, -1, /Vu de bâbord, étrave à gauche/, /côté tribord/]]) {
    await P.click(`[data-bord="${bord}"]`); await pause(400);
    const tx = await txtSvg(); assert(vu.test(tx) && autre.test(tx), tx);
    assert.strictEqual(await P.evaluate(() => $$('#enBox [data-bord].on').map(b => b.dataset.bord).join()), bord);
    assert.deepStrictEqual(await P.evaluate(() => $$('#pnxSvg g[data-pan]').filter(g => g.querySelector('[stroke-dasharray="6 4"]')).map(g => g.dataset.pan)), [ids[1 - i]]);
    assert.strictEqual(await P.evaluate(() => document.querySelectorAll('#pnxSvg [data-tilt]').length), 0);   // panneau de filière : son angle ne se lit pas de profil
    const av = await pan(i), autreAv = await pan(1 - i);
    const c0 = await centre(`#pnxSvg [data-pan="${ids[i]}"] circle`); await tire(c0, 20 * sens, -15);   // vers l'avant du bateau et vers le haut
    const ap = await pan(i); assert(ap.z > av.z + 0.3 && ap.y > av.y + 0.2 && ap.x === av.x, JSON.stringify([av, ap])); assert.deepStrictEqual(await pan(1 - i), autreAv);
    /* l'angle se règle vu de l'arrière : poignée tirée vers le bas et vers l'extérieur à 45° */
    await P.click('[data-pv="arr"]'); await pause(400); await P.evaluate(id => { PNX.UI.sel = id; renderEnergy() }, ids[i]); await pause(500);
    await tireAngle(P, ids[i], 40 * (i ? 1 : -1), 40); assert.strictEqual((await pan(i)).a, 45);
    await P.click('[data-pnx=annul]'); await pause(400); assert.strictEqual((await pan(i)).a, 90); await P.click('[data-pv="side"]'); await pause(400);
    ok('vu de ' + (bord === 't' ? 'tribord' : 'bâbord') + ' : panneau du bord regardé plein, l’autre en pointillés ; vers l’étrave et vers le haut avancent et montent ; angle à 45° vu de l’arrière');
  }
  await P.reload(); await pause(1800); await open(P); await installe(P, 'side'); assert(/Vu de bâbord/.test(await txtSvg())); ok('le bord choisi est mémorisé');
  await P.evaluate(() => { const p = PNX.data().panels[1]; p.z += 1.5; renderEnergy() }); await pause(500);
  const loin0 = await pan(1); await P.evaluate(() => $('#pnxSvg').scrollIntoView()); await P.click(`#pnxSvg [data-pan="${ids[1]}"] > g`, { force: true }); await pause(500);
  assert(/Vu de tribord/.test(await txtSvg())); assert.deepStrictEqual(await pan(1), loin0); ok('toucher le panneau de l’autre bord passe de son côté, sans le déplacer');
  await P.context().close();

  console.log('En volume : sélection et déplacement par axe');
  P = await mk(demo, { vp: { width: 390, height: 844 } }); let reponse = true; const questions = []; P.on('dialog', d => { questions.push(d.message()); reponse ? d.accept() : d.dismiss() });
  await open(P); await installe(P, '3d');
  const boite = async () => { await P.locator('#pnxCv').scrollIntoViewIfNeeded(); return P.locator('#pnxCv').boundingBox() };
  const pan3 = () => P.evaluate(() => { const p = PNX.data().panels[1]; return { x: p.x, y: p.y, z: p.z, az: p.az, spot: p.spot, a: PNX.tiltOf(p) } });
  const axes = () => P.evaluate(() => [...document.querySelectorAll('#pnxMan [data-axe]')].map(g => { const c = g.querySelector('circle'), r = c.getBoundingClientRect(); return { a: g.dataset.axe, x: r.x + r.width / 2, y: r.y + r.height / 2, d: r.width } }));
  assert.strictEqual((await axes()).length, 0);
  let bx = await boite(); const c2 = await P.evaluate(() => PNX.ecran.pan[1].c); await P.mouse.click(bx.x + c2[0], bx.y + c2[1]); await pause(700); bx = await boite();
  assert.strictEqual(await P.evaluate(() => PNX.UI.man && PNX.UI.sel === PNX.data().panels[1].id), true);
  let hh = await axes(); assert.deepStrictEqual(hh.map(v => v.a), ['z', 'x', 'y', 'incl', 'az']); ok('toucher un panneau le sélectionne : trois flèches et deux arcs');
  const verifPoignees = async quoi => { const k = await axes(), r = await boite(); for (const [i, a] of k.entries()) { assert(a.d >= 43.9, quoi + ' ' + a.d); assert(a.x - 22 >= r.x - 1 && a.x + 22 <= r.x + r.width + 1 && a.y - 22 >= r.y - 1 && a.y + 22 <= r.y + r.height + 1, quoi + ' hors cadre ' + a.a); for (const b of k.slice(i + 1)) assert(Math.hypot(a.x - b.x, a.y - b.y) >= 44, quoi + ' ' + a.a + '/' + b.a + ' ' + Math.hypot(a.x - b.x, a.y - b.y)) } };
  for (const [psi, el] of [[-32, 21], [0, 6], [-90, 12], [0, 80], [150, 30], [90, 45]]) { await P.evaluate(([a, b]) => { PNX.UI.psi = a; PNX.UI.el = b; renderEnergy() }, [psi, el]); await pause(400); await verifPoignees(psi + '/' + el) }
  await P.evaluate(() => { PNX.UI.psi = -32; PNX.UI.el = 21; renderEnergy() }); await pause(500);
  ok('cibles de 44 px, dans le cadre et sans recouvrement sous six points de vue (dont vu de dessus et de l’arrière)');
  const glisse = async (axe, dx, dy) => { await boite(); const k = (await axes()).find(v => v.a === axe); await tire([k.x, k.y], dx, dy) };
  const vecteur = i => P.evaluate(i => PNX.ecran.axes[i], i);
  let av = await pan3(), psi0 = await P.evaluate(() => PNX.UI.psi), v = await vecteur(0), n = Math.hypot(...v);
  await glisse('z', v[0] / n * 40, v[1] / n * 40); let ap = await pan3();
  assert(ap.z > av.z + 0.3 && ap.spot === 'at' && ap.az === av.az && ap.a === av.a, JSON.stringify([av, ap])); const rail = await P.evaluate(z => { const B = PNX.boat(); return PNX.halfAt(B, z / B.loa + 0.5) }, ap.z); near(ap.x, rail, 0.02); assert.strictEqual(await P.evaluate(() => PNX.UI.psi), psi0); assert.strictEqual(questions.length, 0);
  ok('flèche avant/arrière : le panneau avance de ' + (ap.z - av.z).toFixed(2) + ' m en restant sur la filière, la vue ne tourne pas, aucune question');
  av = ap; v = await vecteur(1); n = Math.hypot(...v); await glisse('x', v[0] / n * 0.08 * n, v[1] / n * 0.08 * n); assert.deepStrictEqual(await pan3(), av); assert.strictEqual(questions.length, 0); ok('en travers de 8 cm : sous le seuil de 15 cm, le panneau revient sur la filière');
  reponse = false; v = await vecteur(1); await glisse('x', v[0] * 0.5, v[1] * 0.5); assert.deepStrictEqual(await pan3(), av); assert(/Détacher le panneau 2 de la filière/.test(questions.pop())); ok('en travers de 50 cm, détachement refusé : rien ne change');
  reponse = true; v = await vecteur(1); await glisse('x', v[0] * 0.5, v[1] * 0.5); ap = await pan3(); near(ap.x - av.x, 0.5, 0.06); assert(ap.spot === 'libre' && ap.y === av.y && ap.z === av.z, JSON.stringify([av, ap])); assert.strictEqual(questions.length, 1); ok('accepté : placement libre, seul l’écart à l’axe change (+' + (ap.x - av.x).toFixed(2) + ' m)');
  await P.click('[data-pnx=annul]'); await pause(500); assert.deepStrictEqual(await pan3(), av); assert(!(await P.$('[data-pnx=annul]'))); ok('« Annuler le dernier déplacement » : place et montage retrouvés, un seul niveau');
  questions.length = 0; v = await vecteur(2); await glisse('y', v[0] * 0.4, v[1] * 0.4); ap = await pan3(); near(ap.y - av.y, 0.4, 0.06); assert(ap.x === av.x && ap.z === av.z && ap.spot === 'libre' && questions.length === 1); ok('flèche hauteur : seule la hauteur change (+' + (ap.y - av.y).toFixed(2) + ' m)');
  av = ap; await glisse('incl', 0, -60); ap = await pan3(); assert(ap.a < av.a && ap.x === av.x && ap.y === av.y && ap.z === av.z && ap.az === av.az, JSON.stringify([av, ap])); ok('arc d’inclinaison : ' + av.a + '° → ' + ap.a + '°, sans rien déplacer');
  av = ap; const k = (await axes()).find(q => q.a === 'az'), o = await P.evaluate(() => PNX.ecran.centre); bx = await boite(); await glisse('az', (bx.x + o[0]) * 2 - 2 * k.x, 0); ap = await pan3(); assert(ap.az !== av.az && ap.az % 5 === 0 && ap.x === av.x && ap.y === av.y && ap.z === av.z, JSON.stringify([av, ap])); ok('arc d’orientation : ' + av.az + '° → ' + ap.az + '°');
  /* pendant le geste : la production suit, le conseil attend le lâcher */
  await P.evaluate(() => { PNX.UI.hour = null; renderEnergy() }); await pause(600); await boite();
  hh = await axes(); const z_ = hh.find(q => q.a === 'z'); v = await vecteur(0); n = Math.hypot(...v);
  const marque = await P.inputValue('#pnxN_long');
  await P.mouse.move(z_.x, z_.y); await P.mouse.down(); await P.mouse.move(z_.x + v[0] / n * 60, z_.y + v[1] / n * 60, { steps: 5 }); await pause(300);
  const pendant = await P.inputValue('#pnxN_long'); await P.mouse.up(); await pause(500);
  assert(pendant !== marque, JSON.stringify([marque, pendant])); ok('pendant le geste les valeurs chiffrées suivent le panneau');
  /* au quotidien : pendant qu'on tire la poignée d'angle, le conseil attend le lâcher */
  { const Q = await mk(demo); await open(Q); await Q.waitForTimeout(500); const id = await Q.evaluate(() => PNX.data().panels[1].id);
    await Q.evaluate(() => { $('#pnxAdv').firstElementChild.dataset.temoin = '1' }); const r = await Q.locator(`#pnxSvg [data-tilt="${id}"] circle`).first().boundingBox();
    await Q.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await Q.mouse.down(); await Q.mouse.move(r.x + r.width / 2 + 20, r.y + r.height / 2 - 30, { steps: 5 }); await pause(300);
    const t1 = await Q.evaluate(() => [!!$('#pnxAdv [data-temoin]'), PNX.tiltOf(PNX.data().panels[1])]); await Q.mouse.up(); await pause(700);
    assert(t1[0] && t1[1] !== 90 && !(await Q.$('#pnxAdv [data-temoin]')), JSON.stringify(t1)); ok('pendant qu’on règle l’angle à la poignée, le conseil n’est recalculé qu’au lâcher'); await Q.context().close(); }
  bx = await boite(); av = await pan3(); psi0 = await P.evaluate(() => PNX.UI.psi); await tire([bx.x + 30, bx.y + bx.height - 70], 90, 0);
  assert(await P.evaluate(() => PNX.UI.psi) < psi0 - 20); assert.deepStrictEqual(await pan3(), av); ok('glisser dans le vide tourne la vue, sans rien déplacer');
  { const cdp = await P.context().newCDPSession(P); await boite(); const q = (await axes()).find(a => a.a === 'z'), z0 = await P.evaluate(() => PNX.UI.zoom), pt = (d) => [{ x: q.x, y: q.y, id: 1 }, { x: q.x - 40 - d, y: q.y + 40 + d, id: 2 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(0).slice(0, 1) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(0) }); for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(i * 12) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pause(500);
    assert(await P.evaluate(() => PNX.UI.zoom) > z0 * 1.2); assert.deepStrictEqual(await pan3(), av); ok('pincer zoome, même quand le premier doigt est sur une poignée'); }

  console.log('Champs chiffrés, filière, chocs');
  await P.evaluate(() => { PNX.data().panels.length = 0; PNX.data().panels.push(...[PNX.newPanel(1, 'ab', 110), PNX.newPanel(2, 'at', 110)]); PNX.UI.sel = PNX.data().panels[1].id; PNX.UI.annul = null; PNX.UI.zoom = 1; renderEnergy() }); await pause(600);
  questions.length = 0; av = await pan3();
  await P.click('[data-num="long:1"]'); await pause(300); ap = await pan3(); near(ap.z - av.z, 0.05, 0.011); assert(ap.spot === 'at' && !questions.length); await P.click('[data-num="incl:-1"]'); await pause(300); assert.strictEqual((await pan3()).a, av.a - 5); assert.strictEqual((await pan3()).spot, 'at'); ok('+ 5 cm sur la filière et − 5° d’inclinaison : le montage est conservé');
  reponse = false; av = await pan3(); await P.click('[data-num="x:1"]'); await pause(300); assert.deepStrictEqual(await pan3(), av); assert.strictEqual(questions.length, 1);
  reponse = true; await P.click('[data-num="y:1"]'); await pause(300); ap = await pan3(); near(ap.y - av.y, 0.05, 0.011); assert(ap.spot === 'libre'); ok('écart à l’axe ou hauteur d’un panneau de filière : demande de détachement (refus : rien ; accord : + 5 cm)');
  await P.click('[data-num="az:1"]'); await pause(300); assert.strictEqual((await pan3()).az, ap.az + 5);
  await P.fill('#pnxN_x', '0.7'); await P.press('#pnxN_x', 'Enter'); await pause(400); assert.strictEqual((await pan3()).x, 0.7); ok('valeur saisie au clavier et pas de 5° d’orientation');
  await P.click('[data-pnx=rail]'); await pause(400); ap = await pan3(); assert(ap.spot === 'at' && ap.az === 90, JSON.stringify(ap)); near(ap.x, await P.evaluate(z => { const B = PNX.boat(); return PNX.halfAt(B, z / B.loa + 0.5) }, ap.z), 0.02); assert(!(await P.$('[data-pnx=rail]'))); ok('« Remettre sur la filière » : charnière sur la filière à la même hauteur de bateau');
  assert((await P.evaluate(() => $$('#pnxNum button,#pnxNum input,#pnxOutils button').filter(e => e.getBoundingClientRect().height < 43.9).length)) === 0);
  const memes = await P.evaluate(() => { PNX.UI.view = 'top'; renderEnergy(); const p = PNX.data().panels[1]; return [p.x, p.y, p.z, JSON.parse(localStorage.getItem('cfg')).pnxDemo.panels[1]] }); await pause(500);
  assert(memes[3].x === memes[0] && memes[3].y === memes[1] && memes[3].z === memes[2]); ok('champs d’au moins 44 px ; mêmes valeurs enregistrées pour les trois vues');
  await P.click('[data-pv="3d"]'); await pause(500);
  const choc = o => P.evaluate(o => { const p = PNX.data().panels[1], B = PNX.boat(), C = PNX.cockpit(B), M = PNX.bome(B); const q = { ...p, kind: 'flat', spot: 'libre', az: 0, ...({ coque: { x: 1, y: 0.5, z: -0.5 }, bimini: { kind: 'fixed', tilt: 60, x: 0.6, y: C.bimY - 0.05, z: C.bimZ }, bome: { x: 0, y: M.y, z: M.mz - 2 }, libre: { x: 0, y: B.fb + 3, z: 3 } })[o] }; return PNX.chocs(q) }, o);
  assert((await choc('coque')).includes('coque')); assert((await choc('bimini')).includes('bimini')); assert((await choc('bome')).includes('bome')); assert.deepStrictEqual(await choc('libre'), []);
  assert.deepStrictEqual(await P.evaluate(() => PNX.data().panels.flatMap(p => PNX.chocs(p))), []);
  for (const sp of ['bim', 'por', 'rouf', 'av']) assert.deepStrictEqual(await P.evaluate(s => PNX.chocs(PNX.newPanel(9, s, 110)), sp), [], sp);
  ok('chocs détectés (coque, bimini, bôme), aucun aux emplacements proposés');
  await P.fill('#pnxN_y', '0.4'); await P.press('#pnxN_y', 'Enter'); await pause(500); await P.fill('#pnxN_x', '0.9'); await P.press('#pnxN_x', 'Enter'); await pause(600);
  assert(/Le panneau 2 traverse la coque/.test(await P.evaluate(() => $('#pnxColl').textContent))); ok('un panneau enfoncé dans la coque est signalé sous la vue');
  await P.evaluate(() => { document.documentElement.dataset.theme = 'red'; PNX.UI.man = true; renderEnergy() }); await pause(700);
  const vifs = await P.evaluate(() => [...new Set(($('#pnxMan').innerHTML.match(/#[0-9a-f]{6}/gi) || []).filter(h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return g > r * 0.6 + 8 || b > r * 0.6 + 8 }))]); assert.deepStrictEqual(vifs, []); ok('thème rouge : le manipulateur est rouge');
  await P.context().close();

  console.log('Taille du panneau à la poignée');
  for (const vue of ['top', '3d']) {
    P = await mk(demo); await open(P); P.on('dialog', d => d.accept()); await installe(P, vue); await P.click('[data-geste="t"]'); await pause(600);
    const scene = vue === 'top' ? '#pnxSvg' : '#pnxMan';
    const etat = () => P.evaluate(() => { const p = PNX.data().panels.find(q => q.id === PNX.UI.sel), q = PNX.quad(p); return { l: p.l, w: p.w, wc: p.wc, x: p.x, y: p.y, z: p.z, spot: p.spot, coins: [[0, 0], [1, 0], [1, 1], [0, 1]].map(([s, t]) => q.pt(s, t)) } });
    const prises = () => P.evaluate(sc => [...document.querySelectorAll(sc + ' [data-dim]')].map(g => { const r = g.querySelector('circle[fill=transparent]').getBoundingClientRect(); return { h: g.dataset.dim, x: r.x + r.width / 2, y: r.y + r.height / 2, d: r.width } }), scene);
    const amene = () => P.evaluate(sc => document.querySelector(sc === '#pnxSvg' ? '#pnxSvg' : '#pnxCv').scrollIntoView({ block: 'center' }), scene);
    /* direction à l'écran : on suit la droite qui va de la poignée d'un bout (ou d'un bord) vers l'extérieur */
    const tire = async (h, k) => { await amene(); const q = (await prises()).find(a => a.h === h); assert(q, h);
      const v = await P.evaluate(([h, vue]) => { const [s, t] = h.split(',').map(Number), p = PNX.data().panels.find(q => q.id === PNX.UI.sel), qd = PNX.quad(p), m = qd.pt(.5, .5);
        const f = a => { if (vue === 'top') return [a[0], -a[2]]; const c = PNX.ecran.proj(m), d = PNX.ecran.proj(m.map((x, i) => x + a[i] * 0.4)); return [d[0] - c[0], d[1] - c[1]] };
        const uni = a => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n] }, vu = a => Math.hypot(...f(a)) > 0.35 * Math.max(...[[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(e => Math.hypot(...f(e))));
        const L = uni(f(qd.along)), W = uni(vu(qd.d) ? f(qd.d) : vue === 'top' ? f(qd.o) : [0, 1]), a = s === .5 ? 0 : s ? 1 : -1, b = t === .5 ? 0 : t ? 1 : -1;
        return [L[0] * a + W[0] * b, L[1] * a + W[1] * b] }, [h, vue]);
      await P.mouse.move(q.x, q.y); await P.mouse.down(); await P.mouse.move(q.x + v[0] * k, q.y + v[1] * k, { steps: 5 }); await pause(250);
      const cote = await P.evaluate(() => $('#pnxCote').textContent); await P.mouse.up(); await pause(600); const e = await etat(); assert.strictEqual(cote, Math.round(e.l * 100) + ' × ' + Math.round(e.w * 100) + ' cm'); return e };
    const loin = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
    const zone = await P.evaluate(sc => { const r = document.querySelector(sc === '#pnxSvg' ? '#pnxSvg' : '#pnxCv').getBoundingClientRect(); return [r.width, r.height] }, scene);
    await amene(); let k = await prises(); assert.deepStrictEqual(k.map(q => q.h).sort(), ['0,0.5', '0,1', '0.5,1', '1,0.5', '1,1']);
    for (const a of k) { assert(a.d >= 43.5, JSON.stringify(a)); for (const b of k) if (a !== b) assert(Math.hypot(a.x - b.x, a.y - b.y) >= 40, JSON.stringify([zone, a, b])); }
    ok(vue + ' : panneau sur la filière, cinq poignées de 44 px écartées (aucune sur le côté accroché)');
    let a = await etat(), b = await tire('1,0.5', 12);
    assert(b.l > a.l + 0.05 && b.w === a.w && b.wc === a.wc && b.spot === a.spot && loin(b.coins[0], a.coins[0]) < 0.04, JSON.stringify([a, b])); ok(`${vue} : tirer un bout : longueur ${a.l} → ${b.l} m, l’autre bout reste en place, puissance inchangée`);
    a = b; b = await tire('0.5,1', 20); assert(b.w > a.w + 0.05 && b.l === a.l && b.x === a.x && b.y === a.y && b.z === a.z, JSON.stringify([a, b])); ok(`${vue} : tirer le bord libre : largeur ${a.w} → ${b.w} m, le côté fixé à la filière ne bouge pas`);
    a = b; b = await tire('1,1', -15); assert(b.l < a.l && b.w < a.w && b.wc === a.wc && b.spot === a.spot, JSON.stringify([a, b])); ok(`${vue} : tirer un coin change les deux (${a.l} × ${a.w} → ${b.l} × ${b.w})`);
    await P.click('[data-pnx=annul]'); await pause(500); const r = await etat(); assert(r.l === a.l && r.w === a.w && r.z === a.z); ok(vue + ' : « Annuler » rend la taille d’avant');
    b = await tire('0.5,1', 900); assert.strictEqual(b.w, 2.5); b = await tire('0.5,1', -900); assert.strictEqual(b.w, 0.2);
    b = await tire('1,0.5', 900); assert.strictEqual(b.l, 2.5); b = await tire('1,0.5', -900); assert.strictEqual(b.l, 0.2); assert.strictEqual(b.wc, a.wc); ok(vue + ' : bornes de 20 cm à 2,5 m dans les deux sens');
    assert(await P.$('#pnxColl [data-dens]')); ok(vue + ' : puissance incohérente avec la taille : ligne de repère, sans rien modifier');
    /* champs */
    const saisit = async (c, v) => { await P.fill('#pnxN_' + c, v); await P.locator('#pnxN_' + c).press('Tab'); await pause(400) };
    await saisit('l', '1.08'); await saisit('w', '0.54'); b = await etat(); assert(b.l === 1.08 && b.w === 0.54 && b.wc === a.wc); assert(!(await P.$('#pnxColl [data-dens]')));
    await P.click('[data-num="l:1"]'); await pause(300); await P.click('[data-num="w:-1"]'); await pause(300); b = await etat(); assert.deepStrictEqual([b.l, b.w, await P.inputValue('#pnxN_l'), await P.inputValue('#pnxN_w')], [1.09, 0.53, '1.09', '0.53']); ok(vue + ' : champs longueur et largeur au clavier et par − / + de 1 cm ; repère retiré quand la taille redevient courante');
    if (vue === 'top') {
      /* panneau libre : huit poignées, le bord opposé reste en place */
      await P.evaluate(() => { const p = PNX.newPanel(3, 'rouf', 110); PNX.data().panels.push(p); PNX.UI.sel = p.id; renderEnergy() }); await pause(600); await amene();
      assert.strictEqual((await prises()).length, 8); a = await etat(); b = await tire('0,0.5', 25); assert(b.l > a.l && loin(b.coins[1], a.coins[1]) < 0.02 && loin(b.coins[2], a.coins[2]) < 0.02, JSON.stringify([a, b]));
      a = b; b = await tire('0.5,0', 25); assert(b.w > a.w && loin(b.coins[2], a.coins[2]) < 0.02 && loin(b.coins[3], a.coins[3]) < 0.02, JSON.stringify([a, b])); ok('panneau libre : huit poignées ; le côté opposé à celui qu’on tire reste en place');
      const id = b; await P.evaluate(() => { const s = $('[data-pf=wc]'); s.value = 200; s.dispatchEvent(new Event('change', { bubbles: true })) }); await pause(600); b = await etat(); assert(b.wc === 200 && b.l === id.l && b.w === id.w, JSON.stringify([id, b])); ok('changer la puissance ne remplace pas une taille choisie');
      const sv = await P.evaluate(() => { PNX.importBackup(PNX.exportBackup() || { panels: PNX.data().panels, boat: {} }); return 1 }); assert(sv);
      await P.reload(); await pause(1800); await open(P); assert.deepStrictEqual(await P.evaluate(() => { const p = PNX.data().panels.at(-1); return [p.l, p.w, p.wc] }), [b.l, b.w, 200]); ok('taille enregistrée et relue après rechargement');
    }
    await P.context().close();
  }

  console.log('Sauvegarde JSON');
  P = await mk({ ...real, pnx: { panels: [{ id: 'a1', n: 1, wc: 110, l: 1.08, w: 0.54, x: 1.6, y: 1.63, z: -3.46, az: 90, spot: 'at', kind: 'orient', ta: 90, tb: 0, pos: 'a', ang: 35, tilt: 30, wire: 'par', reg: 'MPPT' }], regs: {}, boat: { tw: 3 }, bord: 'b' } });
  const sv = await P.evaluate(() => { const o = PNX.exportBackup(); delete cfg.pnx; saveCfg(); PNX.importBackup(o); const r = JSON.parse(localStorage.getItem('cfg')).pnx; PNX.importBackup({ panels: [{ id: '"><img src=x>', n: 1 }, { id: 'ok1', x: 'abc', spot: 'zzz', reg: 5 }], boat: { tw: 'x' }, pos: { lat: 'a' } }); return [o, r, cfg.pnx] });
  assert.deepStrictEqual(sv[1].panels, sv[0].panels); assert(sv[1].bord === 'b' && sv[1].boat.tw === 3); assert(sv[2].panels.length === 1 && sv[2].panels[0].id === 'ok1' && sv[2].panels[0].x === 0 && sv[2].panels[0].spot === 'libre' && !('tw' in sv[2].boat) && !sv[2].pos); ok('panneaux et silhouette exportés et restaurés à l’identique ; valeurs inattendues écartées');
  await open(P); const dl = P.waitForEvent('download'); await P.evaluate(() => $('#bExport').click()); const fic = JSON.parse(fs.readFileSync(await (await dl).path(), 'utf8')); assert(fic.panneaux && fic.panneaux.panels.length === 1); ok('le fichier de sauvegarde de l’appli contient les panneaux');
  await P.context().close();

  console.log('Nouveaux textes : langues et 360 px');
  for (const lg of ['nl', 'en', 'de', 'es']) {
    P = await mk({ ...demo, lang: lg }, { vp: { width: 360, height: 780 } }); await open(P);
    await installe(P, '3d'); await P.evaluate(() => { PNX.UI.man = true; const p = PNX.data().panels[1]; p.spot = 'libre'; p.y = 0.4; p.x = 0.9; PNX.UI.annul = { id: p.id, v: {} }; renderEnergy() }); await pause(1500);
    const txt = () => P.evaluate(() => { const o = []; const w = document.createTreeWalker($('#enBox .pnx-view'), NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) o.push(n.data.trim()); $$('#enBox .pnx-view [aria-label]').forEach(e => o.push(e.getAttribute('aria-label'))); return o.join(' | ') });
    let all = await txt(); assert.deepStrictEqual(await overflow(P), { doc: 0, out: [] }, lg);
    await P.screenshot({ path: path.join(OUT, '360-3d-' + lg + '.png') }); await P.click('[data-pv="side"]'); await pause(800); all += await txt(); assert.deepStrictEqual(await overflow(P), { doc: 0, out: [] }, lg);
    const reste = ['Annuler le dernier', 'Remettre sur', 'traverse la', 'position et angles', 'depuis la poupe', 'Écart à', 'au-dessus de l’eau', 'Vu de ', 'En pointillés', 'Touche un', 'Déplacer', 'Monter', 'Incliner', 'Orienter', 'Avant', 'Haut'].filter(m => all.includes(m));
    assert.deepStrictEqual(reste, [], lg + ' ' + all); await P.context().close(); ok(lg + ' : nouveaux textes traduits, sans débordement à 360 px');
  }

  }

  console.log('Quotidien et installation');
  P = await mk(demo); let dit = true; const dem = []; P.on('dialog', d => { dem.push(d.message()); dit ? d.accept() : d.dismiss() }); await open(P);
  const q2 = () => P.evaluate(() => { const p = PNX.data().panels[1]; return { x: p.x, y: p.y, z: p.z, az: p.az, spot: p.spot, a: PNX.tiltOf(p) } });
  const bouge = async (vue, dx, dy) => { await P.click(`[data-pv="${vue}"]`); await pause(400); await P.evaluate(() => { PNX.data().bord = 't'; PNX.UI.sel = PNX.data().panels[1].id; renderEnergy() }); await pause(400);
    const id = await P.evaluate(() => PNX.data().panels[1].id), c = await at(`#pnxSvg [data-pan="${id}"] circle`); await P.mouse.move(c[0], c[1]); await P.mouse.down(); await P.mouse.move(c[0] + dx, c[1] + dy, { steps: 5 }); await P.mouse.up(); await pause(500) };
  await P.evaluate(() => { const e = $('#pnxStage'); e.scrollIntoView() }); let d0 = await q2();
  for (const v of ['top', 'side']) await bouge(v, -30, -40); assert.deepStrictEqual(await q2(), d0); assert.strictEqual(dem.length, 0); assert(!(await P.$('#pnxSvg [data-rot]')) && !(await P.$('#pnxNum'))); ok('au quotidien, un glissement en Dessus ou Profil ne déplace rien et ne demande rien');
  assert.strictEqual(await P.evaluate(() => $$('#enBox .pnx-ecran .b:not(.sec)').filter(e => e.offsetParent).length), 1); ok('un seul bouton principal à l’écran du quotidien (le conseil)');
  await installe(P, 'top'); assert.strictEqual(await P.evaluate(() => $$('#enBox .pnx-ecran .b:not(.sec)').filter(e => e.offsetParent).map(e => e.dataset.pnx).join()), 'install');
  assert.deepStrictEqual(await P.evaluate(() => $$('#enBox [data-sec]').map(e => e.dataset.sec + (e.open ? '*' : ''))), ['place*', 'pan', 'bateau', 'bim']);
  assert(await P.evaluate(() => $$('#enBox [data-sec] summary small').every(e => e.textContent.trim().length > 5))); ok('installation : quatre sections repliables avec leur résumé ; « Terminé » seul bouton principal');
  dem.length = 0; d0 = await q2(); await bouge('top', 2, -30); let d1 = await q2(); assert(dem.length === 0 && d1.spot === 'at' && d1.z > d0.z + 0.5, JSON.stringify([d0, d1, dem])); ok('dessus : le long du bateau, le panneau reste sur la filière, sans question');
  d0 = d1; dit = false; await bouge('top', -40, 0); assert.strictEqual(dem.length, 1); assert.deepStrictEqual(await q2(), d0); ok('dessus : en travers au-delà de 15 cm, refus : rien ne change');
  dit = true; await bouge('side', 0, -25); d1 = await q2(); assert(dem.length === 2 && d1.spot === 'libre' && d1.y > d0.y + 0.15, JSON.stringify([d0, d1])); ok('profil : en hauteur au-delà de 15 cm, confirmation puis placement libre');
  await P.click('[data-pnx=rail]'); await pause(500); d0 = await q2(); dem.length = 0; await bouge('side', 0, -3); d1 = await q2(); assert(dem.length === 0 && d1.spot === 'at' && Math.abs(d1.y - d0.y) < 0.02, JSON.stringify([d0, d1])); ok('profil : moins de 15 cm, le panneau revient sur la filière');
  await P.context().close();

  console.log('De l’arrière');
  P = await mk(demo); await open(P);
  assert.strictEqual(await P.evaluate(() => document.querySelectorAll('#pnxSvg[data-v=arr] [data-tilt]').length), 2);
  const ids2 = await P.evaluate(() => PNX.data().panels.map(p => p.id));
  for (const [i, sx] of [[0, -1], [1, 1]]) { await tireAngle(P, ids2[i], sx * 60, 0); assert.strictEqual(await P.evaluate(i => PNX.tiltOf(PNX.data().panels[i]), i), 0);
    await tireAngle(P, ids2[i], sx * 2, -60); const a = await P.evaluate(i => PNX.tiltOf(PNX.data().panels[i]), i); assert(a <= -85, a);
    await tireAngle(P, ids2[i], 0, 70); assert.strictEqual(await P.evaluate(i => PNX.tiltOf(PNX.data().panels[i]), i), 90); }
  ok('une poignée par panneau, sur 180° : à plat, debout vers l’intérieur, pendant');
  await P.locator(`#pnxSvg [data-pan="${ids2[1]}"] polygon`).first().click({ force: true }); await pause(400); assert.strictEqual(await P.evaluate(() => PNX.UI.sel), ids2[1]); ok('toucher un panneau le choisit');
  const rond = await P.evaluate(() => [...document.querySelectorAll('#pnxSvg circle[fill=transparent]')].map(c => c.getBoundingClientRect().width)); assert(Math.min(...rond) >= 43.9, rond.join()); ok('poignées de 44 px à l’écran');
  await P.evaluate(() => { Object.assign(PNX.data().panels[0], { spot: 'por', az: 180, x: 0 }); PNX.UI.sel = PNX.data().panels[0].id; renderEnergy() }); await pause(500);
  assert.strictEqual(await P.evaluate(() => document.querySelectorAll('#pnxSvg [data-tilt]').length), 1); await P.click('[data-pv="side"]'); await pause(400);
  assert.strictEqual(await P.evaluate(() => [...document.querySelectorAll('#pnxSvg [data-tilt]')].map(g => g.dataset.tilt).join()), ids2[0]); ok('panneau tourné vers l’arrière : pas de poignée vue de l’arrière, poignée en profil');

  await P.focus('[data-pv="top"]'); await P.keyboard.press('Enter'); await pause(500); assert.strictEqual(await P.evaluate(() => document.activeElement.dataset.pv), 'top'); await P.focus('[data-abri="bim:replie"]'); await P.keyboard.press('Space'); await pause(500); assert.strictEqual(await P.evaluate(() => document.activeElement.dataset.abri), 'bim:replie'); ok('clavier : vue et bimini au clavier, le focus reste sur la commande');
  console.log('Heure et cap sur une ligne');
  assert(await P.evaluate(() => $('#pnxCtl').hidden)); assert(/Maintenant · cap mesuré \d+°/.test(await P.locator('#pnxHeure').innerText()));
  await P.click('[data-pnx=sim]'); await pause(300); assert(await P.locator('#pnxHour').isVisible() && await P.locator('#pnxHdg').isVisible()); assert(await P.locator('#pnxCtl [data-pnx=now]').isDisabled());
  await P.evaluate(() => { const s = $('#pnxHour'); s.value = 9; s.dispatchEvent(new Event('input', { bubbles: true })) }); await pause(300); assert(/^à /.test(await P.locator('#pnxHeure').innerText()));
  await P.click('#pnxCtl [data-pnx=now]'); await pause(300); assert(/^Maintenant/.test(await P.locator('#pnxHeure').innerText())); ok('la ligne s’ouvre en deux curseurs ; « Maintenant » et « Cap mesuré » sont l’état par défaut');
  await P.context().close();

  console.log('Sans défilement de page sur grand écran, dessin en vue sur téléphone');
  for (const [w, hh2] of [[1280, 800], [1280, 720]]) { P = await mk(demo, { vp: { width: w, height: hh2 } }); await open(P);
    for (const mode of [0, 1]) { if (mode) await installe(P);
      for (const v of ['top', 'side', 'arr', '3d']) { await P.click(`[data-pv="${v}"]`); await pause(350);
        const m = await P.evaluate(() => { const b = $('#enBox .enBody'), s = $('#pnxStage').getBoundingClientRect(); return { page: document.documentElement.scrollHeight - innerHeight, corps: b.scrollHeight - b.clientHeight, dessin: s.height, bas: s.bottom - innerHeight } });
        assert(m.page <= 1 && m.corps <= 1 && m.dessin > 250 && m.bas <= 0, JSON.stringify([w, hh2, mode, v, m])); } }
    ok(w + ' × ' + hh2 + ' : deux colonnes, aucun défilement de page, quatre vues, les deux modes'); await P.context().close(); }
  P = await mk(demo); await open(P); const top0 = await P.evaluate(() => $('#pnxStage').getBoundingClientRect().top);
  await P.locator('#pnxTiles [data-pang]').first().evaluate(e => e.scrollIntoView({ block: 'center' })); await pause(300);
  const vu2 = await P.evaluate(() => { const s = $('#pnxStage').getBoundingClientRect(), c = $$('#pnxTiles [data-pang]')[0].getBoundingClientRect(); return { top: s.top, h: s.height, c: c.bottom, H: innerHeight } });
  assert(Math.abs(vu2.top - top0) < 1 && vu2.h >= 127 && vu2.c < vu2.H, JSON.stringify(vu2)); ok('390 px : le dessin reste en place, réduit, pendant qu’on règle l’angle'); await P.context().close();

  console.log('Glisser au doigt');
  P = await mk(demo, { touch: true }); await open(P); P.on('dialog', d => d.accept()); await installe(P, 'top');
  id = await P.evaluate(() => PNX.data().panels[1].id); const cdp = await P.context().newCDPSession(P);
  const swipe = async (from, dx, dy) => { const pt = (x, y) => [{ x, y, id: 1 }]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(...from) }); for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(from[0] + dx * i / 6, from[1] + dy * i / 6) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pause(500) };
  a0 = await pp(); const sc0 = await P.evaluate(() => $('#enBox .enBody').scrollTop); await swipe(await at(`#pnxSvg [data-pan="${id}"] circle`), 10, -70);
  a1 = await pp(); assert(a1.z > a0.z + 1, JSON.stringify([a0, a1])); assert.strictEqual(await P.evaluate(() => $('#enBox .enBody').scrollTop), sc0); assert(await P.evaluate(() => $('#v-energy').classList.contains('on') && EN.sub === 'pan')); ok('le panneau suit le doigt ; la page ne défile pas et l’onglet ne change pas');
  await P.click('[data-pv="3d"]'); await pause(500); const psi = await P.evaluate(() => PNX.UI.psi); await swipe(await at('#pnxCv'), 90, 0); assert(await P.evaluate(() => PNX.UI.psi) < psi - 20); ok('vue en volume : le doigt tourne la vue');
  await P.context().close();

  console.log('Mode réel : rien d’inventé');
  P = await mk(real); await open(P);
  t = await P.evaluate(() => $('#enBox').innerText); assert(/Ajouter un panneau/.test(t) && !/≈/.test(t)); ok('sans panneau décrit : état vide, aucune valeur');
  await P.click('[data-pnx=ex]'); await pause(700); assert(await P.$('#pnxLat')); assert(!(await P.$('#pnxCv'))); ok('position inconnue : elle est demandée, aucun soleil inventé');
  await P.evaluate(() => { PNX.UI.ouvert.mes = true }); await P.fill('#pnxLat', '51.6'); await P.fill('#pnxLon', '3.9'); await P.click('[data-pnx=pos]'); await pause(900);
  t = await P.evaluate(() => $('#enBox').innerText); assert(/Aucune mesure du régulateur/.test(t) && /Cap inconnu|Soleil couché/.test(t) && /Panneau 1/.test(t)); ok('position saisie : calcul disponible ; aucune mesure affichée sans régulateur');
  await P.evaluate(async () => { const tick = () => { skValue('electrical.solar.MPPT.panelPower', 90); skValue('electrical.batteries.s.voltage', 13.3); skValue('electrical.batteries.s.capacity.stateOfCharge', 0.7) }; tick(); window._tk = setInterval(tick, 2000); renderEnergy() }); await pause(1200);
  const tot = await P.evaluate(() => [...document.querySelectorAll('#pnxMes .pnx-kv')].map(e => e.innerText.replace(/\s+/g, ' ')));
  assert(tot.some(s => /total 90 W/.test(s)), tot); const parts = tot.filter(s => /\(estimation\)/.test(s)).map(s => +/≈ (\d+) W/.exec(s)[1]); assert(parts.length === 2 && Math.abs(parts[0] + parts[1] - 90) <= 1, tot); ok('90 W mesurés répartis en ' + parts.join(' + ') + ' W, marqués « estimation »');
  assert(!(await P.evaluate(() => /limite du régulateur/.test($('#pnxAdv').innerText)))); 
  await P.evaluate(async () => { clearInterval(window._tk); const d = enMid(NOW()) - 2 * 864e5, h = Array(24).fill(null); for (let i = 10; i < 15; i++) h[i] = { dt: 3600, n: 360, sol: 198, cons: 50, alt: 0, shore: 0, ahIn: 0, ahOut: 0, socMin: 60, socMax: 70, socS: 0, vS: 0, mot: 0, nav: 0, cl: 0, clN: 0, tw: 0, twN: 0 };
    await db.put('energy', { id: enDay(d), day: d, h }); skValue('electrical.batteries.s.voltage', 13.3); skValue('electrical.batteries.s.current', 2); PNX.data().panels[0].az = 265; renderEnergy() }); await pause(1500);
  t = await P.evaluate(() => $('#pnxAdv').innerText); assert(/a touché la limite du régulateur \(≈ 200 W\) pendant 5 heures/.test(t), t); ok('plafond signalé seulement quand l’historique le montre (15 A × 13,3 V)');
  await P.context().close();

  console.log('Voisins : ombres portées');
  { const P = await mk(demo); await open(P);
    /* cas calculés à la main, cap 0 (étrave au nord), panneau 1 (bâbord) et 2 (tribord) pendants.
       Bateau de 10,5 m : bau 3,36 m, charnière à 1,63 m, panneau de 0,54 m de large → entre 1,09 et 1,63 m de haut, à x = ±hx.
       Quai de 3 m à bâbord, à 1 m du bordé : face à x = −(1,68 + 1) = −2,68 m. Soleil plein bâbord (azimut 270°), hauteur e :
       le rayon parti de la hauteur y0 atteint le mur à y0 + (2,68 − hx)·tan e. Panneau entier à l'ombre si 1,63 + d·tan e < 3, libre si 1,09 + d·tan e > 3. */
    const r = await P.evaluate(() => { const D_ = PNX.data(), L = D_.panels, B = () => PNX.boat(), f = (i, az, el, n) => PNX.panelW(L[i], null, { az, el }, 0, L, B(), n || 9, 4);
      const hx = Math.abs(L[0].x), d = B().beam / 2 + 1 - hx, seuil = y => Math.atan((3 - y) / d) * 180 / Math.PI;
      const nus = [f(0, 270, 20), f(0, 270, 75), f(1, 90, 20), f(1, 90, 5)];
      D_.voisins = { bd: { type: 'mur', taille: 'm', abri: 'capote', h: 3, dist: 1 } };
      const avec = [f(0, 270, 20), f(0, 270, 75), f(1, 90, 20), f(1, 90, 5)];
      const bas = f(0, 270, Math.floor(seuil(1.63)) - 2), haut = f(0, 270, Math.ceil(seuil(1.09)) + 2);
      /* mât du voisin « comme le mien » à 0,6 m : à x = −(1,68 + 0,6 + 1,68) = −3,96 m, à la même hauteur que le nôtre ; on vise le mât depuis le panneau bâbord, soleil à 30° */
      D_.voisins = { bd: { type: 'voilier', taille: 'm', abri: 'aucun' } };
      const c = PNX.quad(L[0]).pt(.5, .5), mx = -(B().beam + 0.6), mz = B().loa * 0.06, az = (Math.atan2(mx - c[0], mz - c[2]) * 180 / Math.PI + 360) % 360;
      const mat = f(0, az, 30, 36); D_.voisins = undefined; delete D_.voisins; const sans = f(0, az, 30, 36);
      return { d, s0: seuil(1.63), s1: seuil(1.09), nus: nus.map(x => [x.shade, x.w]), avec: avec.map(x => [x.shade, x.w]), bas: bas.shade, haut: haut.shade, mat: [mat.shade, mat.w, sans.shade, sans.w, az] } });
    assert.strictEqual(r.avec[0][0], 1, JSON.stringify(r)); assert(r.nus[0][0] === 0 && r.avec[0][1] < r.nus[0][1] * 0.4); ok('quai à bâbord, soleil à bâbord à 20° : panneau bâbord entièrement à l’ombre (seuil calculé ' + Math.floor(r.s0) + '°)');
    assert.deepStrictEqual(r.avec[1], r.nus[1]); ok('même quai, soleil à 75° : aucune ombre, puissance identique');
    assert.deepStrictEqual([r.avec[2], r.avec[3]], [r.nus[2], r.nus[3]]); ok('soleil en face (tribord), panneau tribord : le quai à bâbord ne change rien');
    assert(r.bas === 1 && r.haut === 0, JSON.stringify(r)); ok('de part et d’autre des hauteurs calculées à la main : ombre totale puis nulle');
    assert(r.mat[2] === 0 && r.mat[0] > 0.05 && r.mat[0] <= 0.35 && r.mat[1] < r.mat[3], JSON.stringify(r.mat)); ok('mât du voisin : une bande étroite (' + Math.round(r.mat[0] * 100) + ' % du panneau), la règle des ombres partielles s’applique');

    const jour = () => P.evaluate(() => JSON.stringify([0, 3, 6].map(h => { const c = PNX.calc(Date.UTC(2026, 5, 18, 13 + h), null, 160); return [c.w, c.each.map(x => [x.w, x.shade])] }).concat(PNX.dayClear(new Date().setHours(0, 0, 0, 0), 0, 24).wh)));
    await P.evaluate(() => renderEnergy()); await pause(600); const avant = await jour();
    await P.click('.pnx-s-vois > summary'); await pause(300);
    assert.strictEqual(await P.locator('.pnx-plan [data-vois]').count(), 4);
    const tape = async k => { await P.locator(`.pnx-plan [data-vois=${k}]`).click(); await pause(600) }, V = () => P.evaluate(() => PNX.data().voisins || null);
    await tape('bd'); assert.deepStrictEqual(await V(), { bd: { type: 'voilier', taille: 'm', abri: 'capote' } }); assert(!(await P.$('.pnx-vreg'))); ok('un appui pose un voilier « comme le mien »');
    await tape('bd'); assert(await P.$('.pnx-vreg')); await P.click('[data-vset="type:mur"]'); await pause(500); await P.fill('[data-vn=h]', '4'); await P.locator('[data-vn=h]').blur(); await pause(500); await P.fill('[data-vn=dist]', '1.2'); await P.locator('[data-vn=dist]').blur(); await pause(600);
    assert.deepStrictEqual(await V(), { bd: { type: 'mur', taille: 'm', abri: 'capote', h: 4, dist: 1.2 } }); ok('second appui : type, hauteur et distance se règlent');
    assert.notStrictEqual(await jour(), avant); assert(await P.evaluate(() => !!$('#pnxVperte'))); assert(/quai ou mur à bâbord/.test(await P.evaluate(() => $('.pnx-s-vois summary').innerText))); ok('résumé, production du jour et perte due aux voisins affichés');
    await P.evaluate(() => { PNX.data().voisins.td = { type: 'mur', taille: 'm', abri: 'capote', h: 4, dist: 1 }; renderEnergy() }); await pause(900);   // l'après-midi, au cap de la démo, le soleil est à tribord
    assert((await P.evaluate(() => PNX.ombresVoisins().some(x => x.length))) && /Voisins : ombre probable sur le panneau \d/.test(await P.evaluate(() => $('#pnxAdv').innerText))); ok('conseil : heures d’ombre dues aux voisins');
    await P.evaluate(() => { delete PNX.data().voisins.td; renderEnergy() }); await pause(600);
    for (const v of ['arr', 'top', 'side', '3d']) { await P.click(`[data-pv="${v}"]`); await pause(600); if (v !== '3d') assert(await P.$('#pnxSvg [data-voisin=bd]'), v); assert.deepStrictEqual(await overflow(P), { doc: 0, out: [] }, v); }
    ok('le voisin est dessiné dans les vues, sans débordement à 390 px');
    const sauve = await P.evaluate(() => { cfg.pnx = JSON.parse(JSON.stringify(PNX.data()));   // la démo n'est pas sauvegardée : on copie ses réglages dans les vrais
      const b = PNX.exportBackup(); delete cfg.pnx; PNX.importBackup(JSON.parse(JSON.stringify(b))); const a = cfg.pnx.voisins;
      PNX.importBackup({ panels: b.panels, voisins: { bd: { type: 'x' }, td: { type: 'voilier', dist: 1e9, mast: 'a', abri: '<b>' }, zz: { type: 'mur' } } }); const h = cfg.pnx.voisins; PNX.importBackup(b); return [b.voisins, a, h] });
    assert.deepStrictEqual(sauve[1], sauve[0]); assert.deepStrictEqual(sauve[2], { td: { type: 'voilier', taille: 'm', abri: 'capote', dist: 30 } }); ok('sauvegarde et restauration ; valeurs inattendues écartées');
    await P.evaluate(() => renderEnergy()); await pause(500);
    await P.click('[data-vact=port]'); await pause(600); assert.deepStrictEqual(Object.keys(await V()).sort(), ['bd', 'td']); ok('raccourci « au port »');
    await P.evaluate(() => { PNX.data().voisinsPos = { lat: 10, lon: 10 }; renderEnergy() }); await pause(700); assert(await P.$('.pnx-vieux')); await P.click('[data-vact=garder]'); await pause(700); assert(!(await P.$('.pnx-vieux'))); ok('bateau déplacé : rappel discret, rien n’est effacé sans le dire');
    { const b = await P.locator('.pnx-plan [data-vois=td]'); await b.scrollIntoViewIfNeeded(); const q = await b.boundingBox(); await P.mouse.move(q.x + q.width / 2, q.y + q.height / 2); await P.mouse.down(); await pause(900); await P.mouse.up(); await pause(600); assert.deepStrictEqual(Object.keys(await V()), ['bd']); ok('appui long : le voisin est retiré'); }
    await P.click('.pnx-s-vois [data-vact=vide]'); await pause(700); assert.strictEqual(await V(), null); { const x = JSON.parse(await jour()).flat(9), y = JSON.parse(avant).flat(9); assert(x.length === y.length && x.every((v, i) => Math.abs(v - y[i]) < 0.05), x + ' / ' + y) }   // la position de la démo dérive de quelques mètres
    ok('personne autour : résultats identiques à ceux d’avant');
    await P.context().close(); }
  for (const lg of ['fr', 'nl', 'en', 'de', 'es']) { const P = await mk({ ...demo, lang: lg }, { vp: { width: 360, height: 780 } }); await open(P);
    await P.evaluate(() => { PNX.data().voisins = { bd: { type: 'voilier', taille: 'g', abri: 'bimini' }, td: { type: 'moteur', taille: 'm', abri: 'capote' }, av: { type: 'mur', taille: 'm', abri: 'capote' }, ar: { type: 'voilier', taille: 'p', abri: 'capote' } }; PNX.UI.ouvert.vois = true; PNX.UI.ouvert.mes = true; renderEnergy() }); await pause(800);
    for (const k of ['bd', 'av']) { await P.evaluate(k => { PNX.UI.vsel = k; renderEnergy() }, k); await pause(600); assert.deepStrictEqual(await overflow(P), { doc: 0, out: [] }, lg + ' ' + k);
      const coupes = await P.evaluate(() => $$('.pnx-s-vois button, .pnx-s-vois label>span, .pnx-vl span').filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent)); assert.deepStrictEqual(coupes, [], lg);
      assert(await P.evaluate(() => $$('.pnx-s-vois button, .pnx-s-vois input').every(e => e.getBoundingClientRect().height >= 43.5))); }
    if (lg !== 'fr') { const i = { nl: 1, en: 2, de: 3, es: 4 }[lg], vus = await P.evaluate(() => { const o = [], w = document.createTreeWalker($('#enBox'), NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) o.push(n.data.trim()); $$('#enBox [aria-label]').forEach(e => o.push(e.getAttribute('aria-label'))); return o });
      assert.deepStrictEqual(KEYS.filter(k => k[0] !== k[i] && !/\{\d\}/.test(k[0]) && vus.includes(k[0])).map(k => k[0]), [], lg); }
    await P.context().close(); ok(lg + ' : carte Voisins traduite, sans débordement ni texte coupé à 360 px'); }

  console.log('Langues, 360 px, bureau');
  for (const lg of ['fr', 'nl', 'en', 'de', 'es']) {
    P = await mk({ ...demo, lang: lg }, { vp: { width: 360, height: 780 } }); await open(P);
    await P.evaluate(() => { PNX.data().panels.forEach(p => p.pos = 'a'); document.querySelectorAll; renderEnergy() }); await pause(800);
    await P.evaluate(() => $$('#enBox details').forEach(d => d.open = true)); await pause(300);
    const seen = async () => P.evaluate(() => { const o = []; const w = document.createTreeWalker($('#enBox'), NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) o.push(n.data.trim()); $$('#enBox [aria-label]').forEach(e => o.push(e.getAttribute('aria-label'))); return o });
    let all = []; for (const mode of [0, 1]) { if (mode) await installe(P); await P.evaluate(() => $$('#enBox details').forEach(d => d.open = true)); await pause(300);
      for (const v of ['arr', 'top', 'side', '3d']) { await P.click(`[data-pv="${v}"]`); await pause(300); await P.evaluate(() => $$('#enBox details').forEach(d => d.open = true)); all = all.concat(await seen()); assert.deepStrictEqual(await overflow(P), { doc: 0, out: [] }, lg + ' ' + mode + ' ' + v) } }
    if (lg !== 'fr') { const i = { nl: 1, en: 2, de: 3, es: 4 }[lg];
      const left = KEYS.filter(k => k[0] !== k[i] && !/\{\d\}/.test(k[0]) && all.includes(k[0])).map(k => k[0]);
      const pats = KEYS.filter(k => /\{\d\}/.test(k[0]) && k[0] !== k[i] && k[0].replace(/\{\d\}/g, '').length > 8).filter(k => { const re = new RegExp('^' + k[0].split(/\{\d\}/).map(x => x.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&')).join('.+') + '$'); return all.some(s => re.test(s)) }).map(k => k[0]);
      assert.deepStrictEqual(left.concat(pats), [], lg + ' : resté en français'); }
    const o = await overflow(P); assert.deepStrictEqual(o, { doc: 0, out: [] }, lg + JSON.stringify(o));
    await P.screenshot({ path: path.join(OUT, '360-' + lg + '.png') }); await P.context().close(); ok(lg + ' : traduit, sans débordement à 360 px (tous les volets ouverts)');
  }
  P = await mk(demo, { vp: { width: 1280, height: 800 } }); await open(P); await P.click('[data-pv="3d"]'); await pause(600);
  assert.deepStrictEqual(await overflow(P), { doc: 0, out: [] }); await P.screenshot({ path: path.join(OUT, 'bureau.png') }); ok('1280 × 800 sans débordement'); await P.context().close();

  assert.deepStrictEqual(errs, []); ok('aucune erreur JavaScript');
  console.log(n + ' vérifications réussies'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
