'use strict';
/* Compas (Direct et écrans personnalisés) : cap, libellé et route fond lisibles, sans chevauchement avec la rose tournante ni la coque. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [W, H, th, look] of [[1366, 1024, 'night', 'relief'], [390, 844, 'day', 'relief'], [390, 844, 'red', 'relief'], [1000, 800, 'night', 'classic']]) {
    const c = await b.newContext({ viewport: { width: W, height: H }, serviceWorkers: 'block' });
    await c.addInitScript(([t, l]) => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', lang: 'fr', look: l })); localStorage.setItem('theme', t); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, [th, look]);
    const P = await c.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message)); await P.goto(U); await new Promise(r => setTimeout(r, 2500));
    const res = await P.evaluate(() => {
      cfg.src = 'frozen'; const sz = Math.min(innerWidth - 20, 420);
      const d = document.createElement('div'); d.style.cssText = `position:fixed;left:0;top:0;width:${sz}px;height:${sz * .83}px;z-index:9999;background:var(--bg)`; document.body.appendChild(d);
      const up = window.__up = DIALS.compass.mk(d); window.__d = d; const ring = d.querySelector('.dRing'); ring.style.transition = 'none';
      const poly = e => { const b = e.getBBox(), m = e.getScreenCTM(); return [[b.x, b.y], [b.x + b.width, b.y], [b.x + b.width, b.y + b.height], [b.x, b.y + b.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]) };
      const cap = e => { const b = e.getBBox(), m = e.getScreenCTM(), fs = parseFloat(getComputedStyle(e).fontSize), y = +e.getAttribute('y'), dsc = /[pgqyj(]/.test(e.textContent) ? .2 : .02; return [[b.x, y - .74 * fs], [b.x + b.width, y - .74 * fs], [b.x + b.width, y + dsc * fs], [b.x, y + dsc * fs]].map(([x, yy]) => [m.a * x + m.c * yy + m.e, m.b * x + m.d * yy + m.f]) };
      const sat = (A, B) => { for (const P of [A, B]) for (let i = 0; i < 4; i++) { const p1 = P[i], p2 = P[(i + 1) % 4], nx = p2[1] - p1[1], ny = p1[0] - p2[0], pr = Q => Q.map(q => q[0] * nx + q[1] * ny), a = pr(A), b = pr(B); if (Math.max(...a) <= Math.min(...b) + .5 || Math.max(...b) <= Math.min(...a) + .5) return false } return true };
      const hit = (a, b) => sat(a, b);
      const bad = []; let cnt = 0;
      for (const cogV of [136, 7, 300]) for (let h = 0; h < 360; h += 5) {
        D.hdg = h; D.cog = cogV; T.hdg = T.cog = NOW(); up();
        const fx = [...d.querySelectorAll('.cpV,.cpL,.cpR')].filter(e => e.textContent.trim() && e.closest('.cpG') ? e.closest('.cpG').getAttribute('opacity') === '1' : true).map(e => [e.className.baseVal, cap(e)]);
        const win = d.querySelector('.rl-only rect, .cl-only rect');
        { const bo = d.querySelector('path[fill="url(#gHullR)"], path[fill="var(--mut)"]').getBoundingClientRect(); fx.push(['boat', [[bo.left, bo.top], [bo.right, bo.top], [bo.right, bo.bottom], [bo.left, bo.bottom]]]) }
        const rt = [...ring.querySelectorAll('text')].map(poly);
        for (const [nm, r] of fx) for (const t of rt) { cnt++; if (hit(r, t)) bad.push(nm + '@' + h) }
        // la fenêtre elle-même (rect 100..200 × 130..202) ne doit pas toucher les lettres
        const wr = [...d.querySelectorAll('rect')].filter(e => e.getAttribute('x') === '100' && e.getAttribute('width') === '100').map(e => { const r = e.getBoundingClientRect(); return [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]] });
        for (const r of wr) for (const t of rt) { cnt++; if (hit(r, t)) bad.push('fenetre@' + h) }
      }
      // texte dans la fenêtre : chaque texte fixe est contenu dans le rect de la fenêtre
      const wr = [...d.querySelectorAll('rect')].filter(e => e.getAttribute('x') === '100' && e.getAttribute('width') === '100' && e.getBoundingClientRect().width > 0).pop().getBoundingClientRect();
      D.hdg = 221; D.cog = 136; T.hdg = T.cog = NOW(); up();
      const out = [...d.querySelectorAll('.cpV,.cpL,.cpR')].filter(e => e.textContent.trim()).filter(e => { const r = cap(e), xs = r.map(p => p[0]), ys = r.map(p => p[1]); return Math.min(...xs) < wr.left || Math.max(...xs) > wr.right || Math.min(...ys) < wr.top || Math.max(...ys) > wr.bottom }).map(e => e.className.baseVal);
      // le texte du cap et celui de la route fond ne se touchent pas entre eux
      const R = s => cap(d.querySelector(s)), pairs = [['.cpV', '.cpL'], ['.cpL', '.cpR.rl'], ['.cpR.rl', '.cd']], inter = pairs.filter(([a, b2]) => hit(R(a), R(b2)));
      return { bad, cnt, out, inter };
    });
    assert.deepStrictEqual(res.bad, [], th + look + ' ' + JSON.stringify(res.bad.slice(0, 8))); assert.deepStrictEqual(res.out, []); assert.deepStrictEqual(res.inter, []);
    ok(`compas ${W}×${H} ${th}/${look} : ${res.cnt} paires texte fixe / rose testées (caps 0-355° par 5°, 3 routes fond), aucune intersection, textes dans la fenêtre`);
    if (W === 1366 || th === 'red') for (const lg of ['nl', 'en', 'de', 'es']) {
      await P.evaluate(l => { I18N.setLang(l); D.hdg = 221; D.cog = 136; T.hdg = T.cog = NOW(); window.__up() }, lg); await new Promise(r => setTimeout(r, 900)); await P.evaluate(() => window.__up());
      const lr = await P.evaluate(() => { const d = window.__d, a = d.querySelector('.cpR.rl').getBoundingClientRect(), v = d.querySelector('.cd').getBoundingClientRect(), hl = d.querySelector('.hl').getBoundingClientRect(), w = [...d.querySelectorAll('rect')].filter(e => e.getAttribute('x') === '100' && e.getAttribute('width') === '100').pop().getBoundingClientRect(); return { lab: d.querySelector('.cpR.rl').textContent, gap: v.left - a.right, inWin: hl.left >= w.left - .5 && hl.right <= w.right + .5, l2: a.left >= w.left - .5 } });
      assert(lr.gap >= 2 && lr.inWin && lr.l2, th + ' ' + lg + ' ' + JSON.stringify(lr)); ok(`compas ${lg} : « ${lr.lab} » ne touche pas la valeur (écart ${lr.gap.toFixed(1)} px), libellé de la fenêtre contenu`);
    }
    assert.deepStrictEqual(errs, []); await c.close();
  }
  await b.close(); srv.close(); console.log(n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1) });
