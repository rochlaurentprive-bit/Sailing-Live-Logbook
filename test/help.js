'use strict';
/* Aide intégrée 3.0 : 5 langues × (390 × 844, 1440 × 900) : rubriques non vides, pas de « undefined », texte traduit. Captures dans /tmp/h/shots. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'); const pause = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.SHOTS || '/tmp/h/shots'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  let fr = null; const errs = [];
  for (const lang of ['fr', 'nl', 'en', 'de', 'es']) for (const [w, h] of [[390, 844], [1440, 900]]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await c.addInitScript(l => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 20, lang: l })); localStorage.setItem('ackResp', '1'); }, lang);
    const P = await c.newPage(); P.on('pageerror', e => errs.push(lang + w + ' ' + e.message)); await P.goto(U); await pause(1500);
    await P.evaluate(() => openHelp('help')); await pause(600);
    /* accueil par thèmes : chaque vignette ouvre ses fiches (schémas d'abord) */
    const themes = await P.evaluate(() => [...document.querySelectorAll('#helpBody .htht')].map(b => b.dataset.hg));
    assert.strictEqual(themes.length, 9, lang + ' thèmes ' + themes.length);
    assert(await P.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), lang + w + ' débordement à l\'accueil');
    await P.screenshot({ path: `${OUT}/${lang}-${w}-accueil.png` });
    const r = [];
    for (const g of themes) {
      await P.click(`[data-hg="${g}"]`); await pause(150);
      const part = await P.evaluate(() => [...document.querySelectorAll('#helpBody details.hacc')].map(d => ({ t: d.querySelector('summary b').textContent.trim(), p: [...d.querySelectorAll('p,li')].map(p => p.textContent.trim()), open: d.open, vis: d.classList.contains('hvis') })));
      assert(part.length >= 2, lang + ' thème vide ' + g); r.push(...part);
      assert(await P.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), lang + w + g + ' débordement');
      await P.click('.hthback'); await pause(100);
    }
    await P.click('[data-hg="secu"]'); await pause(200);
    assert(r.length >= 20, lang + ' rubriques ' + r.length);
    for (const s of r) { assert(s.t && s.p.length && s.p.every(x => x.length > 20), lang + ' vide ' + s.t); assert(!/undefined|\[object|\{\{|NaN/.test(s.t + s.p.join(' ')), lang + ' undefined ' + s.t); }
    assert(r.every(s => s.open === (s.vis || w >= 1000)), lang + w + ' ouverture : schémas toujours, fiches sur grand écran seulement');
    if (lang === 'fr' && w === 390) fr = r;
    if (lang !== 'fr' && w === 390) { let same = 0; r.forEach((s, i) => s.p.forEach((p, j) => { if (p === fr[i].p[j]) same++; })); assert(same === 0, lang + ' paragraphes restés en français : ' + same); assert(r[0].t !== fr[0].t); }
    // l'onglet Aide ne doit pas déborder en largeur
    assert(await P.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), lang + w + ' débordement horizontal');
    await P.screenshot({ path: `${OUT}/${lang}-${w}-0.png` });
    if (lang === 'fr') { // fr : tout ouvrir et défiler
      await P.evaluate(() => document.querySelectorAll('#helpBody details').forEach(d => d.open = true)); await pause(300);
      const sc = await P.evaluate(() => { const hb = document.getElementById('helpBody'); const box = getComputedStyle(hb).overflowY === 'auto' || getComputedStyle(hb).overflowY === 'scroll' ? hb : document.scrollingElement; return { el: box === hb, H: box.scrollHeight, C: box.clientHeight }; });
      const n = Math.min(10, Math.ceil(sc.H / sc.C)); console.log(lang, w, 'défilement', sc, n, 'captures');
      for (let i = 1; i < n; i++) { await P.evaluate(([el, k, C]) => { const hb = document.getElementById('helpBody'); (el ? hb : document.scrollingElement).scrollTo(0, k * C * 0.9); }, [sc.el, i, sc.C]); await pause(250); await P.screenshot({ path: `${OUT}/${lang}-${w}-${i}.png` }); }
    }
    await c.close();
  }
  assert.strictEqual(errs.length, 0, errs.join(' | '));
  await b.close(); srv.close(); console.log('OK help');
})().catch(e => { console.error(e); process.exit(1); });
