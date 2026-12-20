'use strict';
/* Cadran de vent : coque entière visible, valeurs dans des fenêtres gravées, aiguilles (−180…180°) jamais sur une fenêtre ni sur la coque. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [W, H, th, look] of [[1366, 1024, 'night', 'relief'], [390, 844, 'day', 'relief'], [390, 844, 'red', 'relief'], [1000, 800, 'day', 'classic']]) {
    const c = await b.newContext({ viewport: { width: W, height: H }, serviceWorkers: 'block' });
    await c.addInitScript(([t, l]) => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr', look: l, noGo: 40 })); localStorage.setItem('theme', t); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, [th, look]);
    const P = await c.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message)); await P.goto(U); await new Promise(r => setTimeout(r, 2500));
    const res = await P.evaluate(() => {
      cfg.src = 'frozen';
      const mkD = sz => { const d = document.createElement('div'); d.style.cssText = `position:fixed;left:0;top:0;width:${sz}px;height:${sz * .83}px;z-index:9999;background:var(--bg)`; document.body.appendChild(d); return d };
      const poly = e => { const b = e.getBBox(), m = e.getScreenCTM(); return [[b.x, b.y], [b.x + b.width, b.y], [b.x + b.width, b.y + b.height], [b.x, b.y + b.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]) };
      const sat = (A, B) => { for (const P of [A, B]) for (let i = 0; i < 4; i++) { const p1 = P[i], p2 = P[(i + 1) % 4], nx = p2[1] - p1[1], ny = p1[0] - p2[0], pr = Q => Q.map(q => q[0] * nx + q[1] * ny), a = pr(A), b = pr(B); if (Math.max(...a) <= Math.min(...b) + .5 || Math.max(...b) <= Math.min(...a) + .5) return false } return true };
      const visible = els => els.filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 });
      const d = mkD(Math.min(innerWidth - 10, 420)), up = DIALS.wind.mk(d), bad = []; let cnt = 0;
      const set = (o) => { for (const k in o) { D[k] = o[k]; T[k] = NOW() } };
      d.querySelectorAll('.needle').forEach(x => x.style.transition = 'none');
      set({ hdg: 100, cog: 100, sog: 6, stw: 6, aws: 9.2, tws: 12.4 }); set({ awa: 10, twa: 10 }); up();
      const wins = visible([...d.querySelectorAll('rect')].filter(e => e.getAttribute('width') === '48' && e.getAttribute('height') === '52' && ['url(#gHubR)', 'var(--surf2)'].includes(e.getAttribute('fill')))).map(poly);
      const hullEl = visible([...d.querySelectorAll('.wHull path')])[0], hull = poly(hullEl);
      if (wins.length !== 2) throw new Error('fenetres ' + wins.length); const hs = d.querySelector('.wHull').getBoundingClientRect();
      for (let a = -180; a <= 180; a += 5) for (const [sel, k] of [['.dAw', 'awa'], ['.dTw', 'twa']]) {
        set({ [k]: a }); up(); const nd = d.querySelector(sel), nb = visible([...nd.querySelectorAll('path')]).map(poly);
        for (const P of nb) { cnt++; if (sat(P, hull)) bad.push('coque ' + k + a); for (const w of wins) if (sat(P, w)) bad.push('fenetre ' + k + a) } }
      // textes dans les fenêtres, pas sur la coque ; le bateau n'est recouvert par aucun texte ni disque
      set({ awa: 25, twa: -140, aws: 25.4, tws: 12.4 }); up();
      const tx = [['.hlA', 0], ['.dAsv', 0], ['.hlV', 1], ['.dTsv', 1]].map(([s, i]) => [s, d.querySelector(s), i]);
      const wr = wins.map(P => [Math.min(...P.map(p => p[0])), Math.max(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[1]))]);
      const out = [];
      d.querySelectorAll('.wUn').forEach((e, i) => tx.push(['.wUn' + i, e, i]));
      for (const [s, e, i] of tx) { const P = poly(e), xs = P.map(p => p[0]), ys = P.map(p => p[1]), w = wr[i]; if (Math.min(...xs) < w[0] || Math.max(...xs) > w[1] || Math.min(...ys) < w[2] || Math.max(...ys) > w[3]) out.push(s); if (sat(P, hull)) out.push(s + ' sur la coque') }
      // aucun élément opaque (disque, texte) ne couvre la coque : on teste le centre du dessin de la coque
      const r = hullEl.getBoundingClientRect(), cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2, pts = []; let hid = 0, tot = 0;
      for (let i = 0; i < 12; i++) { const x = cx + ((i % 3) - 1) * r.width * .25, y = r.top + r.height * (.15 + .7 * (i / 11)); tot++; const t = document.elementFromPoint(x, y); if (!t || !(t.closest('.wHull'))) hid++ }
      // coque masquée à très petite taille
      const small = mkD(120), us = DIALS.wind.mk(small); set({ awa: 10 }); us(); const nh = small.querySelector('svg').classList.contains('nohull');
      const shown = !d.querySelector('svg').classList.contains('nohull');
      // texte « nogo » (40° et 80°) : hors fenêtres
      const ngb = [];
      for (const ng of [40, 80]) { cfg.noGo = ng; up(); const ts = [...d.querySelectorAll('.dNoGo text')].map(poly); for (const P of ts) for (const w of wins) if (sat(P, w)) ngb.push(ng) }
      return { bad, cnt, out, hid, tot, nh, shown, ngb, hl: hs.height };
    });
    assert.deepStrictEqual(res.bad, [], th + look + JSON.stringify(res.bad.slice(0, 8))); assert.deepStrictEqual(res.out, []); assert.deepStrictEqual(res.ngb, []);
    assert(res.hid <= res.tot * .1, 'coque couverte ' + res.hid + '/' + res.tot); assert(res.shown && res.nh, 'coque masquée seulement en petit');
    ok(`vent ${W}×${H} ${th}/${look} : ${res.cnt} aiguilles (−180…180° par 5°) sans contact avec fenêtres ni coque ; valeurs dans leurs fenêtres ; coque visible (${res.tot - res.hid}/${res.tot} points) ; masquée à 120 px`);
    assert.deepStrictEqual(errs, []); await c.close();
  }
  await b.close(); srv.close(); console.log(n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1) });
