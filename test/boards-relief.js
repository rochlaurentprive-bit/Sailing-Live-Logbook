'use strict';
/* Écrans personnalisés : toutes les formes de la bibliothèque en relief, sans superposition ni texte tronqué.
   Pour chaque forme × (avec donnée, sans donnée) × (taille minimale, taille par défaut, grande) × (nuit, jour, rouge, classique) :
   aucun texte ne déborde de la tuile, aucun texte tronqué par des points de suspension (sauf titre de page et noms saisis), aucun texte ne touche un autre texte
   (boîtes d'encre orientées, étiquettes pivotées comprises), valeur ≠ moyeu / aiguille (au repos et en bout de course), éléments de relief présents, thème rouge sans couleur interdite.
   Mêmes contrôles avec la grille réduite par le panneau d'édition ancré (1180×820, 1366×1024, 1440×900), sur téléphone 390×844,
   pour le titre de chaque mesure à la largeur minimale, et sur la performance d'un écran de 12 cadrans.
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
    await c.addInitScript(([th, lk, d]) => { localStorage.setItem('cfg', JSON.stringify({ src: d ? 'demo' : 'signalk', demoSpeed: 60, lang: 'fr', look: lk })); localStorage.setItem('theme', th); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, [theme, look, withData]);
    const P = await c.newPage(); P.errs = []; P.on('pageerror', e => P.errs.push(e.message)); await P.goto(U); await pause(2500);
    if (withData) { await pause(8000); await P.evaluate(() => { try { clearInterval(simT) } catch (e) { } setInterval(() => { for (const k in T) T[k] = NOW(); D.tanks = { 'fuel.0': { type: 'fuel', lvl: 77, t: NOW() }, 'freshWater.0': { type: 'freshWater', lvl: 51, t: NOW() }, 'blackWater.0': { type: 'blackWater', lvl: 32, t: NOW() } } }, 200) }) }
    await P.evaluate(() => go('boards')); await pause(600); P.c = c; return P;
  };
  /* planches : chaque forme à sa taille minimale et à sa taille par défaut */
  const plan = async P => await P.evaluate(only => { const items = []; for (const id of Object.keys(BOARDS.FORM)) { if (only && !only.split(',').includes(id)) continue; const f = BOARDS.FORM[id]; const big = [Math.min(12, Math.round(f.def[0] * 1.7)), Math.min(8, Math.round(f.def[1] * 1.7))]; items.push({ id, data: f.demo || null, sizes: [f.min, f.def, big] }) } return items }, process.env.FORMS || '');
  /* rangement des tuiles en planches de 12 × 8 cases : les plus grandes d'abord, première planche où elle tient */
  const pack = (items) => { const sheets = []; const mk = () => ({ g: Array.from({ length: 8 }, () => Array(12).fill(0)), w: [] });
    const place = (g, w, h) => { for (let y = 0; y + h <= 8; y++) for (let x = 0; x + w <= 12; x++) { let k = true; for (let j = y; j < y + h && k; j++) for (let i = x; i < x + w; i++) if (g[j][i]) { k = false; break } if (k) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j][i] = 1; return [x, y] } } return null };
    const tiles = []; for (const it of items) for (const [si, sz] of it.sizes.entries()) { if (si > 0 && it.sizes.slice(0, si).some(q => q[0] === sz[0] && q[1] === sz[1])) continue; tiles.push({ it, sz }) }
    tiles.sort((a, c) => c.sz[0] * c.sz[1] - a.sz[0] * a.sz[1]);
    for (const { it, sz } of tiles) { let sh = sheets.find(s => { const g = s.g.map(r => r.slice()); return place(g, sz[0], sz[1]) }); if (!sh) { sh = mk(); sheets.push(sh) } const p = place(sh.g, sz[0], sz[1]); sh.w.push({ id: 'w' + sh.w.length, type: it.id, data: it.data, x: p[0], y: p[1], w: sz[0], h: sz[1], opt: {} }) }
    return sheets };
  /* mesures dans la page : un compte rendu par tuile.
     Le texte est mesuré par sa boîte d'encre ORIENTÉE (texte HTML : rectangle de la ligne ; texte SVG : boîte du texte transformée par la matrice écran, donc exacte même pour une étiquette pivotée).
     Seule tolérance : la boîte de ligne dépasse l'encre des lettres (interligne) ; on la réduit à 0,8 × la taille de police, centrée, ce qui correspond à la hauteur réelle des capitales + jambages. */
  const MEASURE = () => {
    const INK = .8, out = [];
    const polyOf = (t, pe) => {
      const sv = pe.closest('svg') && !pe.closest('foreignObject');
      if (sv) { const te = pe.closest('text') || pe, bb = te.getBBox(), m = te.getScreenCTM(); if (!m) return null; const sc = Math.hypot(m.a, m.b), fs = (parseFloat(getComputedStyle(te).fontSize) || 12), ih = Math.min(bb.height, INK * fs), cy = bb.y + bb.height / 2;
        const P = [[bb.x, cy - ih / 2], [bb.x + bb.width, cy - ih / 2], [bb.x + bb.width, cy + ih / 2], [bb.x, cy + ih / 2]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]); return { P, fs: fs * sc } }
      const rg = document.createRange(); rg.selectNodeContents(t); const r = rg.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return null;
      const fs0 = parseFloat(getComputedStyle(pe).fontSize) || 12, sc = pe.offsetWidth ? pe.getBoundingClientRect().width / pe.offsetWidth : 1, fs = fs0 * (isFinite(sc) && sc > 0 ? sc : 1), ih = Math.min(r.height, INK * fs), cy = (r.top + r.bottom) / 2;
      return { P: [[r.left, cy - ih / 2], [r.right, cy - ih / 2], [r.right, cy + ih / 2], [r.left, cy + ih / 2]], fs };
    };
    const sat = (A, B, e = .6) => { for (const Q of [A, B]) for (let i = 0; i < 4; i++) { const p1 = Q[i], p2 = Q[(i + 1) % 4], nx = p2[1] - p1[1], ny = p1[0] - p2[0], n = Math.hypot(nx, ny) || 1, pr = R => R.map(q => (q[0] * nx + q[1] * ny) / n), a = pr(A), c = pr(B); if (Math.max(...a) <= Math.min(...c) + e || Math.max(...c) <= Math.min(...a) + e) return false } return true };
    document.querySelectorAll('#v-boards .bdgrid .bw').forEach(bw => {
      const type = bw.dataset.type, body = bw.querySelector('.bw-b'), br = body.getBoundingClientRect(), rep = { type, w: Math.round(br.width), h: Math.round(br.height), bad: [], small: [] };
      const tn = []; const wk = document.createTreeWalker(body, NodeFilter.SHOW_TEXT); let t;
      while (t = wk.nextNode()) { if (!t.data.trim()) continue; const pe = t.parentElement; if (pe.closest('.bw-t,.bhd')) continue;
        let hid = false; for (let q = pe; q && q !== body.parentElement; q = q.parentElement) { const c = getComputedStyle(q); if (+c.opacity === 0 || c.display === 'none' || c.visibility === 'hidden') { hid = true; break } } if (hid) continue;
        const o = polyOf(t, pe); if (!o) continue; const bb = o.P; if (Math.max(...bb.map(p => p[0])) - Math.min(...bb.map(p => p[0])) < 1) continue; tn.push({ t: t.data.trim().slice(0, 24), P: o.P, fs: o.fs, pe }) }
      /* 1. texte tronqué par points de suspension ou rogné : ÉCHEC, sauf titre de page / noms saisis (titre de tuile saisi, texte libre) et lignes de liste alimentées par des données externes (noms AIS, messages d'alarme) */
      const exempt = e => e.closest('.bwt') || (e.closest('.bwn') && !e.closest('.bwn').dataset.k) || e.closest('.bwl .r');
      body.querySelectorAll('*').forEach(e => { if (e.namespaceURI.includes('svg') || exempt(e)) return; const cs = getComputedStyle(e); if (cs.display === 'none' || !e.firstChild || ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) return;
        if (e.scrollWidth > e.clientWidth + 1 && (cs.overflowX !== 'visible') && e.clientWidth > 0) rep.bad.push((/ellipsis/.test(cs.textOverflow) ? 'tronqué (…) : ' : 'rogné : ') + e.textContent.trim().slice(0, 28)) });
      /* 2. débordement de la tuile (boîte d'encre) */
      for (const x of tn) { const xs = x.P.map(p => p[0]), ys = x.P.map(p => p[1]); if (Math.min(...xs) < br.left - 1.5 || Math.max(...xs) > br.right + 1.5 || Math.min(...ys) < br.top - 1.5 || Math.max(...ys) > br.bottom + 1.5) rep.bad.push('déborde: ' + x.t) }
      /* 3. superposition de deux textes (orientée) */
      for (let i = 0; i < tn.length; i++) for (let j = i + 1; j < tn.length; j++) { const a = tn[i], c2 = tn[j]; if ((a.pe.closest('text') || a.pe) === (c2.pe.closest('text') || c2.pe)) continue; /* morceaux (tspan) d'un même <text> : mis en page l'un après l'autre par le navigateur */ if (sat(a.P, c2.P)) rep.bad.push('touche: ' + a.t + ' / ' + c2.t) }
      /* 4. tailles lisibles : le texte effectif sous 10,5 px est signalé (compte rendu, vérifié pour les cadrans riches) */
      rep.small = type !== 'dial:wind' ? [] : tn.filter(x => x.fs < 10.5).map(x => x.t + ' ' + x.fs.toFixed(1)); /* exigence de lisibilité (≥ 10,5 px effectifs, soit ≥ 11 px à l'arrondi près) : cadran de vent, seul concerné par la demande ; le compas, lui, masque ses libellés secondaires sous une taille seuil */
      /* aiguille / moyeu / fenêtre des cadrans SVG */
      if (['needle', 'half'].includes(type)) {
        const nd = body.querySelector('.ndl'), svg = nd.closest('svg'), a0 = type === 'half' ? -90 : -120, a1 = -a0;
        const poly = e => { const bb = e.getBBox(), m = e.getScreenCTM(); return [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x + bb.width, bb.y + bb.height], [bb.x, bb.y + bb.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]) };
        const rl = [...svg.querySelectorAll('.rl-only')].filter(g => g.getBoundingClientRect().width > 0), vis = rl.length > 0, txt = svg.querySelector('.gvt');
        if (vis && txt) { const prev = nd.style.transform, np = nd.querySelector('path:last-child'); const hub = svg.querySelector('.hubg circle:nth-child(2)') || svg.querySelector('.hubg circle');
          const win = [...svg.querySelectorAll('rect')].filter(e => e.getAttribute('fill') === 'url(#gHubR)' && e.getBoundingClientRect().width > 0)[0];
          for (const ang of [a0, -60, 0, 60, a1]) { nd.style.transition = 'none'; nd.style.transform = 'rotate(' + ang + 'deg)'; if (sat(poly(np), poly(win), .3)) rep.bad.push('aiguille sur la fenêtre @' + ang); if (sat(poly(np), poly(txt), .3)) rep.bad.push('aiguille sur la valeur @' + ang) }
          if (sat(poly(hub), poly(win), .3)) rep.bad.push('moyeu sur la fenêtre'); nd.style.transform = prev; rep.dial = 1 }
      }
      out.push(rep);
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
  const results = [], smalls = new Set(); let tiles = 0, cmbs = 0;
  /* planches complètes d'un contexte (une page par planche) ; edit = panneau d'édition ancré ouvert (grille réduite) */
  const runSheets = async (P, tag, { theme, look, withData, edit, shots }) => {
    const items = await plan(P), sheets = pack(items); let redBad = [], reliefBad = [];
    for (let i = 0; i < sheets.length; i++) {
      await P.evaluate(ws => { BOARDS.newBoard('planche', ws) }, sheets[i].w); if (edit) { await P.evaluate(() => BOARDS.setEdit(true)); await pause(500) } await pause(1700);
      const rep = await P.evaluate(MEASURE); tiles += rep.length;
      for (const r of rep) { if (r.bad.length) results.push(`${tag} ${r.type} ${r.w}×${r.h} : ${[...new Set(r.bad)].join(' ; ')}`); if (r.small.length) smalls.add(`${tag} ${r.type} ${r.w}×${r.h} : ${r.small.join(', ')}`) }
      if (look === 'relief') reliefBad = reliefBad.concat(await reliefCheck(P));
      if (theme === 'red') redBad = redBad.concat(await REDCHK(P));
      if (shots) await P.screenshot({ path: `${OUT}/${tag.replace(/[ /×]+/g, '_')}-${i + 1}.png`, clip: edit ? undefined : undefined });
      if (edit) await P.evaluate(() => BOARDS.setEdit(false));
    }
    assert.deepStrictEqual(P.errs, []); cmbs++;
    if (look === 'relief') assert.deepStrictEqual([...new Set(reliefBad)], [], 'relief : ' + [...new Set(reliefBad)].join(' / '));
    if (theme === 'red') assert.deepStrictEqual([...new Set(redBad)], [], 'thème rouge : ' + [...new Set(redBad)].join(' / '));
  };
  const ONLY = process.env.ONLY || '', want = t => !ONLY || t.includes(ONLY);
  const report = t0 => { const k = results.length; console.log('    ' + (k - t0) + ' défaut(s) ; ' + tiles + ' tuiles'); for (const r of results.slice(t0)) console.log('      ' + r) };
  for (const [theme, look] of [['night', 'relief'], ['day', 'relief'], ['red', 'relief'], ['night', 'classic']]) for (const withData of [true, false]) {
    const tag = `${theme}/${look}/${withData ? 'données' : 'sans donnée'}`; if (!want(tag)) continue; const t0 = results.length;
    const P = await mkCtx(theme, look, withData); await runSheets(P, tag, { theme, look, withData, shots: false });
    /* grille réduite par le panneau d'édition ancré : mêmes planches, viewport plus petits, panneau ouvert (nuit, relief) */
    if (theme === 'night' && look === 'relief') for (const [W, H] of [[1180, 820], [1366, 1024], [1440, 900]]) { await P.setViewportSize({ width: W, height: H }); await pause(600); await runSheets(P, `panneau ${W}×${H}/${withData ? 'données' : 'sans donnée'}`, { theme, look, withData, edit: true, shots: false }) }
    await P.c.close(); report(t0);
  }
  /* titre de chaque mesure à la largeur minimale (grille normale et grille réduite par le panneau) : jamais de points de suspension */
  if (want('titres')) {
    const t0 = results.length; const P = await mkCtx('night', 'relief', true);
    const mkSheets = () => P.evaluate(() => { const ids = BOARDS.MORD.filter(id => BOARDS.allowedForms(BOARDS.MEAS[id]).some(f => (f.id || f) === 'big')); const sh = []; for (let i = 0; i < ids.length; i += 48) sh.push(ids.slice(i, i + 48).map((id, k) => ({ id: 'm' + k, type: 'big', data: id, x: (k % 6) * 2, y: Math.floor(k / 6), w: 2, h: 1, opt: {} }))); return sh });
    for (const [W, H, edit] of [[1366, 1024, false], [1180, 820, true]]) { await P.setViewportSize({ width: W, height: H }); await pause(500);
      for (const ws of await mkSheets()) { await P.evaluate(w => { BOARDS.newBoard('mesures', w) }, ws); if (edit) await P.evaluate(() => BOARDS.setEdit(true)); await pause(1800);
        const rep = await P.evaluate(MEASURE); tiles += rep.length; for (const r of rep) if (r.bad.length) results.push(`titres ${W}×${H} ${r.type} ${r.w}×${r.h} : ${[...new Set(r.bad)].join(' ; ')}`); if (edit) await P.evaluate(() => BOARDS.setEdit(false)) } }
    assert.deepStrictEqual(P.errs, []); await P.c.close(); report(t0);
    ok('titre de chaque mesure à la largeur minimale (2 colonnes), grille normale et grille réduite par le panneau : abrégé ou masqué avec infobulle, jamais tronqué');
  }
  /* téléphone 390×844 : toutes les formes à la taille donnée par la page, mêmes contrôles */
  if (want('téléphone')) { const t0 = results.length; const P = await mkCtx('night', 'relief', true, 390, 844); await runSheets(P, 'téléphone 390×844', { theme: 'night', look: 'relief', withData: true, shots: false }); await P.c.close(); report(t0) }
  /* performance : écran de 12 cadrans (modèle Croisière) */
  if (want('perf')) { const P = await mkCtx('night', 'relief', true); await P.evaluate(() => { BOARDS.cloneTpl('croisiere'); BOARDS.perfReset() }); await pause(4000); const pf = await P.evaluate(() => ({ n: BOARDS.board().widgets.length, p: BOARDS.perf() }));
    assert(pf.n >= 12 && pf.p.avg < 15, 'performance : ' + JSON.stringify(pf)); ok(`écran de ${pf.n} cadrans : mise à jour moyenne ${pf.p.avg.toFixed(2)} ms par cadran (max ${pf.p.max.toFixed(0)} ms), ajustement des textes compris`); await P.c.close() }
  assert.deepStrictEqual(results.slice(0, 60), [], results.length + ' défauts :\n' + results.slice(0, 60).join('\n'));
  ok(`34 formes × (taille minimale, par défaut, grande) × (avec, sans donnée) × (nuit, jour, rouge, classique) + grille réduite par le panneau ancré (1180×820, 1366×1024, 1440×900) : ${tiles} tuiles, aucun texte débordant, tronqué ni superposé (boîtes d'encre orientées), aiguilles / moyeux hors des fenêtres de valeur, relief présent, thème rouge sans couleur interdite`);
  assert.deepStrictEqual([...smalls].slice(0, 20), [], 'texte effectif < 10,5 px dans le cadran de vent : ' + [...smalls].slice(0, 20).join(' | ')); ok('cadran de vent riche, toutes tailles et grilles réduites comprises : aucun texte effectif sous 10,5 px');
  await b.close(); srv.close(); console.log('OK boards-relief — ' + n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1) });
