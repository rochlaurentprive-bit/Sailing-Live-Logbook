'use strict';
/* Carte au téléphone : panneau météo et relecture repliables à la demande (choix mémorisé), rien de changé sur tablette et bureau. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/plain'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const open = async (w, h, lang, ls = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: w < 1000 });
    await c.addInitScript(([l, ls]) => { if (sessionStorage.getItem('init')) return; sessionStorage.setItem('init', '1'); localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: l })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); for (const k in ls) localStorage.setItem(k, ls[k]); }, [lang, ls]);
    await c.route(u => /^https?:/.test(u.href) && !/^127\./.test(u.hostname), r => r.abort());
    const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(U); await pause(1800);
    return { c, p, errs };
  };
  const scene = async p => {
    await p.evaluate(async () => { const t0 = Date.now() - 7200000, pts = []; for (let i = 0; i <= 60; i++) pts.push({ t: t0 + i * 60000, lat: 47.45 + i * .0015, lon: -3 + i * .0022, sog: 5, stw: 4, cog: 55, tws: 14, twa: 60, depth: 12, soc: 90, bi: -5 });
      await db.put('trips', { id: 'synth1', name: 'Trajet synthétique', auto: false, open: false, start: t0, end: t0 + 3600000, crew: '', points: pts, log: [], demo: true }); });
    await p.evaluate(() => go('trips')); await pause(400); await p.evaluate(() => showTrip('synth1')); await pause(400); await p.evaluate(() => go('map')); await pause(800);
    await p.evaluate(() => { $('#rWx').value = 'demo'; if ($('#fxCard').classList.contains('hide')) $('#mWx').click(); const l = $('#fxLayer'); l.value = 'gust'; l.dispatchEvent(new Event('change')); const z = $('#fxZone'); if (!z.checked) { z.checked = true; z.onchange({ target: z }); } });
    await pause(2200);
  };
  const state = p => p.evaluate(() => { const v = s => { const e = $(s); return !!(e && e.getClientRects().length); }, box = s => { const r = $(s).getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
    return { card: box('#fxCard'), fold: v('#fxFold') && box('#fxFold'), bar: v('#fxBar'), sel: v('#fxLayer'), slider: v('#fxT'), play: v('#fxPlay') && box('#fxPlay'), info: $('#mapInfo').textContent, name: v('#mapName'), open: v('#rpOpen') && box('#rpOpen'), attr: v('#mapAttr'), ls: localStorage.getItem('fxMin'), label: $('#fxFold').getAttribute('aria-label'), exp: $('#fxFold').getAttribute('aria-expanded'), txt: $('#fxBar').textContent }; });

  for (const [w, h] of [[390, 844], [360, 740], [844, 390]]) {
    const { c, p, errs } = await open(w, h, 'fr'); await scene(p);
    const a = await state(p);
    assert(a.fold && a.fold[0] >= 44 && a.fold[1] >= 44, JSON.stringify(a)); assert(a.sel && a.slider && !a.bar && a.ls === null && a.exp === 'true'); assert(/vert = départ/.test(a.info), a.info); ok(w + ' : panneau déplié par défaut, chevron de 44 px');
    await p.click('#fxFold'); await pause(700); const z = await state(p);
    assert(z.bar && !z.sel && !z.slider && z.play && z.play[1] >= 44 && z.fold[1] >= 44, JSON.stringify(z)); assert(z.card[1] <= 64 && z.card[1] < a.card[1] / 1.6, 'hauteur ' + a.card[1] + ' -> ' + z.card[1]); ok(w + ' : replié sur une ligne (' + a.card[1] + ' -> ' + z.card[1] + ' px), lecture conservée');
    assert(/Rafales/.test(z.txt) && /\d\d:\d\d/.test(z.txt), z.txt); assert(!/vert = départ|Glisser/.test(z.info), z.info); assert(!z.name && z.open[0] <= 46 && z.open[1] >= 44 && z.attr, JSON.stringify(z)); assert(z.ls === '1' && z.exp === 'false' && z.label === 'Déplier le panneau météo'); ok(w + ' : couche et heure lisibles, aide et nom du trajet masqués, « Relire » réduit, crédits présents');
    await p.evaluate(() => { const t = $('#fxT'); t.value = 6; t.dispatchEvent(new Event('input')); }); await pause(500); assert(/\+6 h/.test((await state(p)).txt)); ok(w + ' : l’heure de la barre suit le temps affiché');
    await p.reload(); await pause(1800); await scene(p); const r = await state(p); assert(r.bar && !r.sel && r.ls === '1', JSON.stringify(r)); ok(w + ' : état replié mémorisé après rechargement');
    await p.click('#fxBar'); await pause(600); const d = await state(p); assert(d.sel && d.slider && !d.bar && d.ls === '0' && d.name && /vert = départ/.test(d.info), JSON.stringify(d)); ok(w + ' : un appui redéploie tout');
    // relecture
    await p.evaluate(() => $('#mWx').click()); await pause(300); await p.evaluate(() => $('#rpOpen').click()); await pause(1200);
    const H = () => p.evaluate(() => ({ map: $('#map').clientHeight, bar: $('#rpBar').offsetHeight, fold: $('#rpFold').offsetHeight, play: !!$('#rpPlay').getClientRects().length, sl: $('#rpSl').getBoundingClientRect().width, cv: !!$('#rpCv').getClientRects().length, ban: !!$('#rpBan').getClientRects().length, bottom: $('#rpBar').getBoundingClientRect().bottom, vh: innerHeight }));
    const x = await H(); assert(x.fold >= 44 && x.cv, JSON.stringify(x)); await p.click('#rpFold'); await pause(900); const y = await H();
    assert(y.bar <= 70 && y.map > x.map + 100 && y.play && y.sl > 60 && !y.cv && y.ban && y.bottom <= y.vh, JSON.stringify([x, y])); ok(w + ' : relecture repliée, carte ' + x.map + ' -> ' + y.map + ' px, lecture et curseur conservés');
    assert.strictEqual(await p.evaluate(() => localStorage.getItem('rpMin')), '1'); await p.click('#rpFold'); await pause(900); const e = await H(); assert(e.cv && e.map === x.map, JSON.stringify([x, e])); ok(w + ' : relecture redépliée comme avant');
    assert.deepStrictEqual(errs, []); await c.close();
  }
  // tablette et bureau : rien ne change, même avec un repli mémorisé sur le même appareil
  for (const [w, h] of [[768, 1024], [1280, 800]]) {
    const shot = async ls => { const { c, p, errs } = await open(w, h, 'fr', ls); await scene(p); const s = await state(p);
      await p.evaluate(() => $('#mWx').click()); await pause(300); await p.evaluate(() => $('#rpOpen').click()); await pause(1000);
      s.rp = await p.evaluate(() => [$('#map').clientHeight, $('#rpBar').offsetHeight, $('#rpFold').offsetHeight]); assert.deepStrictEqual(errs, []); await c.close(); return s; };
    const a = await shot({}), z = await shot({ fxMin: '1', rpMin: '1' });
    assert(!a.fold && !z.fold && !z.bar && z.sel && z.slider && z.name && /vert = départ/.test(z.info), JSON.stringify(z)); assert.deepStrictEqual([z.card, z.open, z.rp], [a.card, a.open, a.rp]); assert.strictEqual(z.rp[2], 0); ok(w + ' : ni chevron ni repli, mêmes dimensions');
  }
  const L = { nl: ['Weerpaneel inklappen', 'MB'], en: ['Collapse the weather panel', 'MB'], de: ['Wetterfeld einklappen', 'MB'], es: ['Plegar el panel del tiempo', 'MB'] };
  for (const [lang, [label, unit]] of Object.entries(L)) {
    const { c, p, errs } = await open(360, 740, lang); await scene(p); assert.strictEqual((await state(p)).label, label);
    await p.evaluate(() => $('#mOff').click()); await pause(600);
    const t = await p.evaluate(async () => { await stoRender?.(); return document.body.textContent.match(/\d(\.\d)? (Mo|MB)\b/g) || []; }).catch(() => null);
    const u = await p.evaluate(() => MU()); assert.strictEqual(u, unit); if (t) assert(!t.some(x => x.endsWith('Mo')), lang + ' ' + t);
    await p.evaluate(() => go('pilot')); await pause(1200);
    const cut = await p.evaluate(() => [...document.querySelectorAll('#v-pilot .apv small')].filter(e => e.offsetWidth && e.scrollWidth > e.clientWidth).map(e => e.textContent));
    assert.deepStrictEqual(cut, []); assert.deepStrictEqual(errs, []); ok(lang + ' : libellés traduits, « MB », aucun libellé du pilote coupé à 360'); await c.close();
  }
  await b.close(); srv.close(); console.log(n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
