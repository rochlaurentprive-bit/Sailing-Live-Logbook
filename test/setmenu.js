'use strict';
/* Réglages : menu regroupé avec pictogrammes. Chaque sujet présent une fois, avec un pictogramme et dans un groupe ;
   navigation vers chaque section ; 5 langues ; pas de débordement ; ajout dynamique d'une section (groupe par défaut) ;
   Mac / tablette (liste à gauche) et téléphone (même regroupement dans la liste). Captures dans /tmp/fill/setmenu. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), OUT = '/tmp/fill/setmenu'; fs.mkdirSync(OUT, { recursive: true });
const pause = ms => new Promise(r => setTimeout(r, ms)); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const mk = async (W, H, theme, lang, look) => {
    const c = await b.newContext({ viewport: { width: W, height: H }, serviceWorkers: 'block', hasTouch: W < 1000 });
    await c.addInitScript(([th, lg, lk]) => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 20, lang: lg, look: lk })); localStorage.setItem('theme', th); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.removeItem('l2sel'); }, [theme, lang, look || 'relief']);
    const P = await c.newPage(); P.on('pageerror', e => errs.push(e.message)); await P.goto(U); await pause(2200);
    await P.evaluate(() => go('set')); await pause(500); return { c, P };
  };
  /* ---- Mac / tablette, français, nuit ---- */
  let { c, P } = await mk(1366, 1024, 'night', 'fr');
  const info = await P.evaluate(() => {
    const ds = [...document.querySelectorAll('#v-set>details.sg')].map(d => d.dataset.g), bs = [...document.querySelectorAll('#setList button')];
    return { ds, bs: bs.map(x => x.dataset.sg), icons: bs.every(x => x.querySelector('.sgi svg path,.sgi svg circle,.sgi svg rect,.sgi svg ellipse')), grp: bs.every(x => x.dataset.gr),
      titles: [...document.querySelectorAll('#setList .sgt')].map(x => x.textContent), minH: Math.min(...bs.map(x => x.getBoundingClientRect().height)) };
  });
  assert.deepStrictEqual([...info.bs].sort(), [...info.ds].sort()); assert.strictEqual(new Set(info.bs).size, info.ds.length); ok(info.ds.length + ' sujets : chacun présent une seule fois dans le menu, aucun manquant');
  assert(info.icons && info.grp); ok('chaque sujet a un pictogramme SVG et un groupe');
  assert.deepStrictEqual(info.titles, ['Général', 'Bateau et équipements', 'Navigation', 'Météo et routage', 'Journal', 'Données et système']); ok('titres de groupe : ' + info.titles.join(' · '));
  assert(info.minH >= 44, 'ligne ' + info.minH); ok('lignes ≥ 44 px (' + Math.round(info.minH) + ')');
  for (const g of info.ds) {
    await P.evaluate(g => document.querySelector('#setList [data-sg=' + g + ']').click(), g); await pause(120);
    const r = await P.evaluate(g => { const d = document.querySelector('#v-set>details[data-g=' + g + ']'), x = d.getBoundingClientRect(); return { open: d.open, vis: x.width > 200 && x.height > 100, on: document.querySelector('#setList [data-sg=' + g + ']').classList.contains('on'), only: [...document.querySelectorAll('#v-set>details.sg')].filter(e => e.open).length }; }, g);
    assert(r.open && r.vis && r.on && r.only === 1, g + ' ' + JSON.stringify(r));
  }
  ok('navigation : chaque section s’ouvre, seule, avec son entrée mise en valeur');
  await P.evaluate(() => document.querySelector('#setList [data-sg=map]').click()); await pause(200);
  await P.screenshot({ path: OUT + '/menu-1366x1024-nuit.png' });
  const ov = await P.evaluate(() => { const l = document.querySelector('#setList'); return { sw: l.scrollWidth, cw: l.clientWidth, bad: [...l.querySelectorAll('button')].filter(x => x.scrollWidth > x.clientWidth + 1).length }; });
  assert(ov.sw <= ov.cw + 1 && ov.bad === 0, JSON.stringify(ov)); ok('menu sans débordement horizontal');
  /* section ajoutée plus tard : groupe par défaut, pictogramme générique */
  await P.evaluate(() => { const d = document.createElement('details'); d.className = 'sg'; d.dataset.g = 'zzTest'; d.innerHTML = '<summary>Module futur</summary><div class="sgb">x</div>'; document.getElementById('v-set').appendChild(d); go('live'); go('set'); });
  await pause(300);
  const dyn = await P.evaluate(() => { const b = document.querySelector('#setList [data-sg=zzTest]'); return b && { gr: b.dataset.gr, svg: !!b.querySelector('svg'), t: [...document.querySelectorAll('#setList .sgt')].map(x => x.textContent).pop() }; });
  assert(dyn && dyn.gr === 'o' && dyn.svg && dyn.t === 'Autres'); ok('section ajoutée plus tard : apparaît dans « Autres » avec un pictogramme générique');
  await P.evaluate(() => document.querySelector('#v-set>details[data-g=zzTest]').remove()); await P.close(); await c.close();
  /* ---- 1024 x 768 : défilement dans le cadre, pied visible ---- */
  ({ c, P } = await mk(1024, 768, 'night', 'fr'));
  const sm = await P.evaluate(() => { const l = document.querySelector('#setList'), v = document.querySelector('#appVer').getBoundingClientRect(); return { sc: l.scrollHeight > l.clientHeight, page: document.documentElement.scrollHeight <= innerHeight + 1, foot: v.bottom <= innerHeight && v.height > 0 && /v4/.test(document.querySelector('#appVer').textContent) }; });
  assert(sm.page && sm.foot); ok('1024 × 768 : pas de défilement de page' + (sm.sc ? ', liste qui défile dans son cadre' : '') + ', pied de version visible');
  await P.screenshot({ path: OUT + '/menu-1024x768-nuit.png' }); await c.close();
  /* ---- 1440 x 900, jour et nuit ; classique ---- */
  for (const th of ['night', 'day', 'red']) { ({ c, P } = await mk(1440, 900, th, 'fr')); await P.screenshot({ path: OUT + '/menu-1440x900-' + th + '.png' }); await c.close(); }
  ({ c, P } = await mk(1366, 1024, 'day', 'fr')); await P.screenshot({ path: OUT + '/menu-1366x1024-jour.png' }); await c.close();
  ({ c, P } = await mk(1366, 1024, 'night', 'fr', 'classic'));
  const cl = await P.evaluate(() => ({ titles: document.querySelectorAll('#v-set>.sgt-m').length, icons: document.querySelectorAll('#v-set>details.sg>summary .sgi svg').length, ds: document.querySelectorAll('#v-set>details.sg').length }));
  assert(cl.titles >= 6 && cl.icons === cl.ds); ok('apparence classique : titres de groupe et pictogrammes présents (' + cl.titles + ' titres)'); await P.screenshot({ path: OUT + '/menu-classique-1366.png' }); await c.close();
  /* ---- 5 langues ---- */
  const T = {};
  for (const lg of ['fr', 'nl', 'en', 'de', 'es']) {
    ({ c, P } = await mk(1366, 1024, 'night', lg));
    T[lg] = await P.evaluate(() => [...document.querySelectorAll('#setList .sgt')].map(x => x.textContent));
    const o2 = await P.evaluate(() => { const l = document.querySelector('#setList'); return l.scrollWidth <= l.clientWidth + 1 && [...l.querySelectorAll('button,.sgt')].every(x => x.scrollWidth <= x.clientWidth + 1); });
    assert(o2, lg + ' : débordement'); await c.close();
  }
  assert(T.fr.length === 6 && Object.keys(T).every(l => T[l].length === 6 && new Set(T[l]).size === 6));
  for (const l of ['nl', 'en', 'de', 'es']) assert(T[l].filter((x, i) => x === T.fr[i]).length <= 2, l + ' non traduit : ' + T[l]);   // « Navigation » et « Journal » sont identiques en plusieurs langues
  ok('5 langues : titres de groupe traduits, sans débordement (' + JSON.stringify(T.en) + ')');
  /* ---- téléphone ---- */
  ({ c, P } = await mk(390, 844, 'night', 'fr'));
  const ph = await P.evaluate(() => { const t = [...document.querySelectorAll('#v-set>.sgt-m')], d = [...document.querySelectorAll('#v-set>details.sg')]; return { titles: t.map(x => x.textContent), icons: d.every(x => x.querySelector(':scope>summary .sgi svg')), hv: document.documentElement.scrollWidth <= innerWidth,
    order: [...document.getElementById('v-set').children].filter(e => e.classList.contains('sgt-m') || e.matches('details.sg')).sort((a, b) => (+a.style.order) - (+b.style.order)).slice(0, 5).map(e => e.classList.contains('sgt-m') ? 'T:' + e.textContent : e.dataset.g) }; });
  assert(ph.titles.length === 6 && ph.icons && ph.hv, JSON.stringify(ph)); ok('téléphone : ' + ph.titles.length + ' titres de groupe dans la liste, pictogrammes, pas de débordement : ' + ph.order.join(' > '));
  await P.screenshot({ path: OUT + '/menu-390x844-nuit.png' });
  await P.evaluate(() => document.querySelector('#v-set>details[data-g=hap]>summary').click()); await pause(300);
  assert(await P.evaluate(() => document.querySelector('#v-set>details[data-g=hap]').open)); ok('téléphone : une section s’ouvre au toucher');
  await c.close();
  ({ c, P } = await mk(390, 844, 'day', 'fr')); await P.screenshot({ path: OUT + '/menu-390x844-jour.png' }); await c.close();
  assert.strictEqual(errs.length, 0, errs.join('|')); ok('aucune erreur JS');
  await b.close(); srv.close(); console.log('OK setmenu — ' + n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
