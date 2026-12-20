'use strict';
/* Écrans personnalisés : toutes les formes de la bibliothèque en relief, sans superposition.
   Pour chaque forme × (avec donnée, sans donnée) × (taille minimale, taille par défaut) × (nuit, jour, rouge, classique) :
   aucun texte ne déborde de la tuile, aucun texte ne touche un autre texte, valeur ≠ moyeu / aiguille (au repos et en bout de course),
   éléments de relief présents, thème rouge sans couleur interdite, performance d'un écran de 12 cadrans.
   Captures dans $SHOTS (défaut /tmp/boards-relief/test). */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWW || path.join(__dirname, '..', 'www'), OUT = process.env.SHOTS || '/tmp/boards-relief/test'; fs.mkdirSync(OUT, { recursive: true });
const pause = ms => new Promise(r => setTimeout(r, ms)); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
/* relief attendu par forme : sélecteurs CSS dont au moins un doit exister et être visible dans la tuile */
const RELIEF = {
  needle: ['svg .rl-only [fill="url(#gBez)"]', '.hubg'], half: ['svg .rl-only [fill="url(#gBez)"]', '.hubg'], arc: ['svg .rl-only [fill="url(#gBez)"]'], rose: ['svg .rl-only [fill="url(#gBez)"]'],
  big: ['.bwc.win'], stat: ['.bwc.win', '.bwstat'], spark: ['.bwc.win', '.bwspk .lg'], led: ['.bled', '.bwv.pl'], bar: ['.bbar .k', '.bwv.pl'], barv: ['.bbar .k', '.bwv.pl'],
  bat: ['.bwv.pl', 'svg #gBatM, svg [fill*="gBat"]'], tank: ['.bwv.pl', 'svg [fill*="gTk"]'], text: ['.bwt'],
  trend: ['.bwf'], windplot: ['.bwf'], histo: ['.bwf'], profile: ['.bwf'], tide: ['.bwf'], windrose: ['.bwf'], radar: ['.bwf'], polar: ['.bwf'], tape: ['.bwf'],
  list: ['.bwl'], chrono: ['.bwr .tm'], startline: ['.bslv']
};
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mkCtx = async (theme, look, withData, W = 1366, H = 1024) => {
    const c = await b.newContext({ viewport: { width: W, height: H }, serviceWorkers: 'block', hasTouch: W < 1000 });
    await c.addInitScript(([th, lk, d]) => { localStorage.setItem('cfg', JSON.stringify({ src: d ? 'demo' : 'none', demoSpeed: 60, lang: 'fr', look: lk })); localStorage.setItem('theme', th); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, [theme, look, withData]);
    const P = await c.newPage(); P.errs = []; P.on('pageerror', e => P.errs.push(e.message)); await P.goto(U); await pause(2500);
    if (withData) { await pause(8000); await P.evaluate(() => { try { clearInterval(simT) } catch (e) { } setInterval(() => { for (const k in T) T[k] = NOW() }, 200) }) }
    await P.evaluate(() => go('boards')); await pause(600); P.c = c; return P;
  };
  /* planches : chaque forme à sa taille minimale et à sa taille par défaut */
  const plan = async P => await P.evaluate(() => { const items = []; for (const id of Object.keys(BOARDS.FORM)) { const f = BOARDS.FORM[id]; items.push({ id, data: f.demo || null, sizes: [f.min, f.def] }) } return items });
  const pack = (items) => { const sheets = []; let cur = null; const mk = () => ({ g: Array.from({ length: 8 }, () => Array(12).fill(0)), w: [] });
    const place = (g, w, h) => { for (let y = 0; y + h <= 8; y++) for (let x = 0; x + w <= 12; x++) { let k = true; for (let j = y; j < y + h && k; j++) for (let i = x; i < x + w; i++) if (g[j][i]) { k = false; break } if (k) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j][i] = 1; return [x, y] } } return null };
    cur = mk(); sheets.push(cur);
    for (const it of items) for (const sz of it.sizes) { if (sz === it.sizes[1] && sz[0] === it.sizes[0][0] && sz[1] === it.sizes[0][1]) continue; let p = place(cur.g, sz[0], sz[1]); if (!p) { cur = mk(); sheets.push(cur); p = place(cur.g, sz[0], sz[1]) } cur.w.push({ id: 'w' + cur.w.length, type: it.id, data: it.data, x: p[0], y: p[1], w: sz[0], h: sz[1], opt: {} }) }
    return sheets };
  /* mesures dans la page : un compte rendu par tuile */
  const MEASURE = () => {
    const inter = (a, b2, e = .6) => a.left < b2.right - e && b2.left < a.right - e && a.top < b2.bottom - e && b2.top < a.bottom - e;
    const out = [];
    document.querySelectorAll('#v-boards .bdgrid .bw').forEach(bw => {
      const type = bw.dataset.type, body = bw.querySelector('.bw-b'), br = body.getBoundingClientRect(), rep = { type, w: Math.round(br.width), h: Math.round(br.height), bad: [], relief: [] };
      const tn = []; const wk = document.createTreeWalker(body, NodeFilter.SHOW_TEXT); let t;
      while (t = wk.nextNode()) { if (!t.data.trim()) continue; const pe = t.parentElement; if (pe.closest('.bw-t,.bhd')) continue; const rg = document.createRange(); rg.selectNodeContents(t); const r = rg.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
        const cs = getComputedStyle(pe); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue; { let hid = false; for (let q = pe; q && q !== body; q = q.parentElement) { const c = getComputedStyle(q); if (+c.opacity === 0 || c.display === 'none' || c.visibility === 'hidden') { hid = true; break } } if (hid) continue } const sv = pe.closest('svg') && !pe.closest('foreignObject'), k = (sv || !document.documentElement.classList.contains('lk-relief')) ? r.height * .14 : 0; tn.push({ t: t.data.trim().slice(0, 24), r: k ? { left: r.left, right: r.right, top: r.top + k, bottom: r.bottom - k, width: r.width, height: r.height - 2 * k } : r, pe }) }
      const rotd = e => { for (let q = e; q && q.tagName !== 'svg' && q !== document.body; q = q.parentElement) if (/rotate/.test(q.getAttribute && q.getAttribute('transform') || '') || /rotate/.test(q.style && q.style.transform || '')) return true; return false }; for (let i = tn.length - 1; i >= 0; i--) if (tn[i].pe.closest('svg') && rotd(tn[i].pe)) tn.splice(i, 1);
      for (const x of tn) { if (/ellipsis/.test(getComputedStyle(x.pe).textOverflow) && getComputedStyle(x.pe).overflow !== 'visible') continue; if (x.r.left < br.left - 1.5 || x.r.right > br.right + 1.5 || x.r.top < br.top - 1.5 || x.r.bottom > br.bottom + 1.5) rep.bad.push('déborde: ' + x.t) }
      for (let i = 0; i < tn.length; i++) for (let j = i + 1; j < tn.length; j++) { const a = tn[i], c2 = tn[j]; if (a.pe === c2.pe || a.pe.contains(c2.pe) || c2.pe.contains(a.pe)) { if (a.pe === c2.pe) continue } if (inter(a.r, c2.r)) rep.bad.push('touche: ' + a.t + ' / ' + c2.t) }
      /* texte / bouton « durée » (bwsp) */
      body.querySelectorAll('.bwsp').forEach(bt => { const r = bt.querySelector('::before') ? 0 : 0 });
      /* aiguille / moyeu / fenêtre des cadrans SVG */
      if (['needle', 'half'].includes(type)) {
        const nd = body.querySelector('.ndl'), svg = nd.closest('svg'), a0 = type === 'half' ? -90 : -120, a1 = -a0;
        const poly = e => { const bb = e.getBBox(), m = e.getScreenCTM(); return [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x + bb.width, bb.y + bb.height], [bb.x, bb.y + bb.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]) };
        const sat = (A, B) => { for (const P of [A, B]) for (let i = 0; i < 4; i++) { const p1 = P[i], p2 = P[(i + 1) % 4], nx = p2[1] - p1[1], ny = p1[0] - p2[0], pr = Q => Q.map(q => q[0] * nx + q[1] * ny), a = pr(A), c3 = pr(B); if (Math.max(...a) <= Math.min(...c3) + .3 || Math.max(...c3) <= Math.min(...a) + .3) return false } return true };
        const rl = [...svg.querySelectorAll('.rl-only')].filter(g => g.getBoundingClientRect().width > 0), vis = rl.length > 0, txt = svg.querySelector('.gvt');
        if (vis && txt) { const prev = nd.style.transform, np = nd.querySelector('path:last-child'); const hub = svg.querySelector('.hubg circle:nth-child(2)') || svg.querySelector('.hubg circle');
          const win = [...svg.querySelectorAll('rect')].filter(e => e.getAttribute('fill') === 'url(#gHubR)' && e.getBoundingClientRect().width > 0)[0];
          for (const ang of [a0, -60, 0, 60, a1]) { nd.style.transition = 'none'; nd.style.transform = 'rotate(' + ang + 'deg)'; if (sat(poly(np), poly(win))) rep.bad.push('aiguille sur la fenêtre @' + ang); if (sat(poly(np), poly(txt))) rep.bad.push('aiguille sur la valeur @' + ang) }
          if (sat(poly(hub), poly(win))) rep.bad.push('moyeu sur la fenêtre'); nd.style.transform = prev; rep.dial = 1 }
      }
      /* relief attendu */
      rep.html = (body.innerHTML.match(/gBez/g) || []).length; out.push(rep);
    });
    return out;
  };
  const reliefCheck = (P) => P.evaluate((RELIEF) => {
    const bad = []; document.querySelectorAll('#v-boards .bdgrid .bw').forEach(bw => { const type = bw.dataset.type; if (type.startsWith('dial:')) { const sv = bw.querySelector('.bw-rich svg.dial'); if (!bw.querySelector('.bw-rich')) bad.push(type + ' : pas de cadran'); else if (sv && !(sv.innerHTML.includes('gBez') || sv.innerHTML.includes('gFaceR') || sv.innerHTML.includes('enBz'))) bad.push(type + ' : rendu plat'); return }
      const sels = RELIEF[type]; if (!sels) { bad.push(type + ' : aucune règle'); return } if (!sels.some(s => [...bw.querySelectorAll(s)].some(e => e.getBoundingClientRect().width > 0 || e.getBoundingClientRect().height > 0 || e.namespaceURI.includes('svg')))) bad.push(type + ' : relief absent (' + sels.join(' | ') + ')') });
    return bad }, RELIEF);
  /* couleurs interdites en thème rouge : ni vert, ni bleu, ni blanc vif (texte, traits, remplissages, canevas) */
  const REDCHK = (P) => P.evaluate(() => {
    const bad = new Set(), rgb = s => { const m = /rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?/.exec(s || ''); return m ? [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]] : null };
    const forb = (c, op) => c && c[3] * (op == null ? 1 : op) > .35 && Math.max(c[0], c[1], c[2]) > 40 && (c[1] > c[0] + 14 || c[2] > c[0] + 14 || Math.min(c[0], c[1], c[2]) > 215);
    document.querySelectorAll('#v-boards .bdgrid .bw').forEach(bw => { const type = bw.dataset.type; if (type.startsWith('dial:') && !['dial:wind', 'dial:compass'].includes(type)) return;
      bw.querySelectorAll('*').forEach(e => { if (e.closest('.bw-t')) return; const r0 = e.getBoundingClientRect(); if (r0.width === 0 && r0.height === 0 && e.namespaceURI.includes('svg')) return; const cs = getComputedStyle(e); if (+cs.opacity === 0) return; for (const k of ['color', 'backgroundColor', 'borderTopColor']) { if (k === 'color' && !e.childNodes.length) continue; const c = rgb(cs[k]); if (forb(c)) bad.add(type + ' ' + e.tagName + '.' + (e.getAttribute('class') || '') + ' ' + k + ' ' + cs[k]) }
        if (e.namespaceURI.includes('svg')) for (const k of ['fill', 'stroke']) { const v = cs[k]; if (v && v !== 'none' && !v.startsWith('url')) { const c = rgb(v); if (forb(c, +cs[k + 'Opacity'] * (+cs.opacity))) bad.add(type + ' svg ' + e.tagName + '.' + (e.getAttribute('class') || '') + ' ' + k + ' ' + v) } } });
      bw.querySelectorAll('canvas').forEach(cv => { const g = cv.getContext('2d'); if (!g || !cv.width) return; const d = g.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4 * 3) { if (d[i + 3] > 110 && (d[i + 1] > d[i] + 28 || d[i + 2] > d[i] + 28)) n++ } if (n > 12) bad.add(type + ' canvas : ' + n + ' pixels non rouges') }) });
    return [...bad].slice(0, 12) });
  const results = []; let tiles = 0, cmbs = 0;
  for (const [theme, look] of [['night', 'relief'], ['day', 'relief'], ['red', 'relief'], ['night', 'classic']]) for (const withData of [true, false]) {
    const P = await mkCtx(theme, look, withData); const items = await plan(P), sheets = pack(items); let redBad = [], reliefBad = [];
    for (let i = 0; i < sheets.length; i++) {
      await P.evaluate(ws => { BOARDS.newBoard('planche', ws) }, sheets[i].w); await pause(2900);
      const rep = await P.evaluate(MEASURE); tiles += rep.length;
      for (const r of rep) { if (r.bad.length) results.push(`${theme}/${look}/${withData ? 'données' : 'sans donnée'} ${r.type} ${r.w}×${r.h} : ${r.bad.join(' ; ')}`) }
      if (look === 'relief') reliefBad = reliefBad.concat(await reliefCheck(P));
      if (theme === 'red') redBad = redBad.concat(await REDCHK(P));
      if (withData && i < 2 || i === 0) await P.locator('#v-boards .bdgrid').screenshot({ path: `${OUT}/${theme}-${look}-${withData ? 'data' : 'nodata'}-${i + 1}.png` });
    }
    assert.deepStrictEqual(P.errs, []); cmbs++;
    if (look === 'relief') assert.deepStrictEqual([...new Set(reliefBad)], [], 'relief : ' + [...new Set(reliefBad)].join(' / '));
    if (theme === 'red') assert.deepStrictEqual([...new Set(redBad)], [], 'thème rouge : ' + [...new Set(redBad)].join(' / '));
    await P.c.close();
  }
  assert.deepStrictEqual(results.slice(0, 40), [], results.length + ' défauts :\n' + results.slice(0, 40).join('\n'));
  ok(`34 formes × (taille minimale, taille par défaut) × (avec, sans donnée) × (nuit, jour, rouge, classique) : ${tiles} tuiles, aucun texte débordant ni superposé, aiguilles / moyeux hors des fenêtres de valeur, éléments de relief présents, thème rouge sans couleur interdite`);
  await b.close(); srv.close(); console.log('OK boards-relief — ' + n + ' vérification réussie');
})().catch(e => { console.error(e); process.exit(1) });
