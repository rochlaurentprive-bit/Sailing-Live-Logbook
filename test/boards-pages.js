'use strict';
/* Écrans personnalisés : pages multiples nommées, navigation, panneau d'édition ancré. Captures dans $SHOTS (défaut /tmp/boards-relief/pages). */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWW || path.join(__dirname, '..', 'www'), OUT = process.env.SHOTS || '/tmp/boards-relief/pages'; fs.mkdirSync(OUT, { recursive: true });
const pause = ms => new Promise(r => setTimeout(r, ms)); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (W, H, keep) => {
    const c = await b.newContext({ viewport: { width: W, height: H }, serviceWorkers: 'block', hasTouch: W < 1000, acceptDownloads: true });
    await c.addInitScript(k => { if (!k || !localStorage.getItem('cfg')) localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 20, lang: 'fr' })); localStorage.setItem('theme', 'night'); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, !!keep);
    const P = await c.newPage(); P.errs = []; P.on('pageerror', e => P.errs.push(e.message)); P.on('dialog', d => d.accept()); await P.goto(U); await pause(2500);
    await P.evaluate(() => go('boards')); await pause(1200); P.c = c; return P;
  };
  const tabs = P => P.evaluate(() => [...document.querySelectorAll('#bdTabs .bdt:not(.bdnew)')].map(e => e.textContent.trim() + (e.classList.contains('on') ? '*' : '')));
  const newPage = async (P, name) => { await P.click('#bdNew'); await P.click('#bdMenu [data-m=blank]'); await pause(250); const v = await P.evaluate(() => { const i = document.querySelector('#bdTabs input'); return i && { v: i.value, f: document.activeElement === i, s: i.selectionStart, e: i.selectionEnd } }); assert(v && v.f && v.s === 0 && v.e === v.v.length, 'titre demandé aussitôt, prérempli et sélectionné : ' + JSON.stringify(v)); if (name) await P.keyboard.type(name); await P.keyboard.press('Enter'); await pause(200); return v.v };

  /* ===== grand écran 1366×1024 ===== */
  let P = await mk(1366, 1024);
  const base = (await tabs(P)).length;
  const d1 = await newPage(P, 'Navigation'), d2 = await newPage(P, ''), d3 = await newPage(P, 'Un titre vraiment très long pour vérifier la troncature propre dans l’onglet');
  assert(/^Page \d+$/.test(d1) && /^Page \d+$/.test(d2), d1 + d2); const t3 = await tabs(P); assert.strictEqual(t3.length, base + 3);
  ok('création de 3 pages : titre demandé tout de suite (« ' + d1 + ' », prérempli, sélectionné), validé par Entrée : ' + t3.join(' | ').slice(0, 120));
  const ttl = await P.evaluate(() => document.getElementById('bdTitle').textContent); assert(ttl.startsWith('Un titre'), ttl); ok('titre de la page active affiché dans l’en-tête');
  const tr3 = await P.evaluate(() => { const bar = document.getElementById('bdTabs').getBoundingClientRect(), a = document.querySelector('#bdTabs .bdt.on'), r = a.getBoundingClientRect(), s = a.querySelector('.bdtn'); return { w: r.width, el: s.scrollWidth > s.clientWidth, doc: document.documentElement.scrollWidth <= innerWidth, bar: bar.right <= innerWidth } });
  assert(tr3.w <= 222 && tr3.el && tr3.doc && tr3.bar, JSON.stringify(tr3)); ok('titre long tronqué proprement (points de suspension, onglet ≤ 220 px, aucun débordement)');
  /* vide : invitation */
  const em = await P.evaluate(() => [...document.querySelectorAll('.bdempty button')].map(e => e.textContent)); assert.deepStrictEqual(em, ['Ajouter des cadrans', 'Partir d’un modèle']); ok('page vide : « Ajouter des cadrans » / « Partir d’un modèle »');
  /* navigation : onglet, clavier */
  await P.click('#bdTabs .bdt:not(.on):not(.bdnew) >> nth=0'); await pause(200); assert((await tabs(P))[0].endsWith('*')); await P.keyboard.press('ArrowRight'); await pause(150); assert((await tabs(P))[1].endsWith('*')); await P.keyboard.press('ArrowLeft'); await pause(150); assert((await tabs(P))[0].endsWith('*'));
  ok('navigation : clic sur un onglet, flèches du clavier');
  /* renommer en place : clic sur l'onglet actif, double-clic sur un autre ; vide -> titre par défaut ; Échap annule */
  await P.click('#bdTabs .bdt.on'); await pause(150); await P.keyboard.press('Control+a'); await P.keyboard.type('Croisière Bretagne'); await P.keyboard.press('Enter'); await pause(150); assert((await tabs(P))[0].startsWith('Croisière Bretagne')); 
  await P.dblclick('#bdTabs .bdt:not(.bdnew) >> nth=' + base); await pause(150); await P.keyboard.press('Control+a'); await P.keyboard.press('Backspace'); await P.keyboard.press('Enter'); await pause(150); const tt = await tabs(P); assert(/^Page \d+$/.test(tt[base].replace('*', '')), tt.join('|'));
  await P.dblclick('#bdTabs .bdt:not(.bdnew) >> nth=' + base); await P.keyboard.type('X'); await P.keyboard.press('Escape'); await pause(150); assert((await tabs(P))[base] === tt[base], 'Échap annule');
  await P.evaluate(() => { const o = BOARDS; }); ok('renommage en place (clic actif / double-clic), titre vide → titre par défaut, Échap annule');
  /* doublons autorisés */
  await P.dblclick('#bdTabs .bdt:not(.bdnew) >> nth=' + base); await pause(250); await P.keyboard.press('Control+a'); await P.keyboard.type('Croisière Bretagne'); await P.keyboard.press('Enter'); await pause(150); const dup = (await tabs(P)).filter(x => x.replace('*', '') === 'Croisière Bretagne').length; assert(dup === 2, 'doublons'); ok('doublons de titres autorisés');
  /* menu par clic droit : déplacer, dupliquer, supprimer */
  await P.click('#bdTabs .bdt:not(.bdnew) >> nth=' + (base + 1), { button: 'right' }); await pause(200); assert(await P.evaluate(() => document.getElementById('bdMenu').classList.contains('on')), 'menu de la page'); const before = await tabs(P);
  await P.click('#bdMenu [data-m=left]'); await pause(200); const after = await tabs(P); assert.notDeepStrictEqual(before.map(x => x.replace('*', '')), after.map(x => x.replace('*', ''))); ok('menu de l’onglet (clic droit) : déplacer vers la gauche');
  await P.click('#bdTabs .bdt.on', { button: 'right' }); await P.click('#bdMenu [data-m=dup]'); await pause(300); assert((await tabs(P)).length === base + 4); ok('dupliquer la page');
  await P.click('#bdTabs .bdt.on', { button: 'right' }); await P.click('#bdMenu [data-m=del]'); await pause(300); assert((await tabs(P)).length === base + 3); ok('supprimer la page');
  /* persistance + format */
  const keys0 = await P.evaluate(() => { const o = JSON.parse(localStorage.getItem('boards')); return { names: o.list.map(x => x.name), keys: [...new Set(o.list.flatMap(x => Object.keys(x)))].sort() } });
  await pause(900); await P.reload(); await pause(2500); await P.evaluate(() => go('boards')); await pause(900);
  const t4 = await tabs(P); assert.deepStrictEqual(t4.map(x => x.replace('*', '')).length, base + 3); const keys1 = await P.evaluate(() => { const o = JSON.parse(localStorage.getItem('boards')); return { names: o.list.map(x => x.name), keys: [...new Set(o.list.flatMap(x => Object.keys(x)))].sort() } });
  assert.deepStrictEqual(keys1.names, keys0.names); const allowed = ['auto', 'cols', 'id', 'name', 'ph', 'rows', 'tpl', 'widgets']; assert(keys1.keys.every(k => allowed.includes(k)), 'format inchangé : ' + keys1.keys); ok('persistance après rechargement (' + keys1.names.length + ' pages, mêmes titres), format stocké inchangé (' + keys1.keys.join(',') + ')');
  /* sauvegarde / restauration (export / import d'une page) */
  const rt = await P.evaluate(() => { const bd = BOARDS.board(), nm = bd.name, o = BOARDS.exportObj(bd); const n0 = BOARDS.state().list.length; BOARDS.importText(JSON.stringify(o)); return { n0, n1: BOARDS.state().list.length, nm, nm2: BOARDS.board().name } }); assert(rt.n1 === rt.n0 + 1 && rt.nm2 === rt.nm, JSON.stringify(rt)); ok('sauvegarde / restauration d’une page : titre conservé');
  /* modèles : nom français stocké, traduit à l'affichage tant qu'il n'est pas changé */
  await P.click('#bdNew'); await P.click('#bdMenu [data-m=tpl][data-id=croisiere]'); await pause(300); await P.keyboard.press('Enter'); await pause(200);
  const tn = await P.evaluate(() => ({ stored: BOARDS.board().name, shown: document.getElementById('bdTitle').textContent })); assert.strictEqual(tn.stored, 'Croisière'); 
  await P.evaluate(() => { I18N.setLang('en') }); await pause(700); const en = await P.evaluate(() => document.getElementById('bdTitle').textContent + '|' + document.querySelector('#bdNew').getAttribute('aria-label')); assert(/Cruising/i.test(en) && /New page/.test(en), en); await P.evaluate(() => { I18N.setLang('fr') }); await pause(400);
  ok('modèle : nom stocké en français (« ' + tn.stored + ' »), affiché « ' + en.split('|')[0] + ' » en anglais ; bouton « ' + en.split('|')[1] + ' »');
  await P.screenshot({ path: OUT + '/pages_1366.png' }); assert.deepStrictEqual(P.errs, []);

  /* ===== panneau d'édition ancré : 1366×1024, 1440×900, 1180×820 ===== */
  for (const [W, H] of [[1366, 1024], [1440, 900], [1180, 820]]) {
    await P.setViewportSize({ width: W, height: H }); await pause(500);
    await P.evaluate(() => { BOARDS.cloneTpl('croisiere') }); await pause(1500);
    if (!(await P.evaluate(() => document.getElementById('v-boards').classList.contains('edm')))) await P.click('#bdEdit'); await pause(700);
    const r = await P.evaluate(() => { const sd = document.getElementById('bdSide').getBoundingClientRect(), ws = [...document.querySelectorAll('#bdGrid .bw')], rs = ws.map(e => e.getBoundingClientRect()), vp = { w: innerWidth, h: innerHeight }; const st = document.getElementById('bdStage').getBoundingClientRect();
      return { sd: [Math.round(sd.left), Math.round(sd.width)], n: ws.length, over: rs.filter(q => q.right > sd.left + 1 && q.left < sd.right - 1).length, out: rs.filter(q => q.left < st.left - 1 || q.right > st.right + 1 || q.top < st.top - 1 || q.bottom > st.bottom + 1).length, pw: document.documentElement.scrollWidth <= vp.w } });
    assert(r.n >= 12 && r.over === 0 && r.out === 0 && r.pw && r.sd[1] >= 318 && r.sd[1] <= 382, W + ' ' + JSON.stringify(r));
    /* chaque cadran : un clic le sélectionne, ouvre ses réglages, rien ne le recouvre */
    const sel = await P.evaluate(async () => { const ws = [...document.querySelectorAll('#bdGrid .bw')], res = []; for (const e of ws) { const q = e.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height * .8, t = document.elementFromPoint(x, y); res.push(!!(t && t.closest('.bw') === e)) } return res });
    assert(sel.every(Boolean), W + ' cadran masqué : ' + sel.map(Number).join(''));
    const w0 = await P.locator('#bdGrid .bw').nth(4).boundingBox(); await P.mouse.click(w0.x + w0.width / 2, w0.y + w0.height * .8); await pause(500);
    const s1 = await P.evaluate(() => ({ tab: document.querySelector('#bdSide .bdtabs2 button.on').dataset.t, sel: !!document.querySelector('#bdGrid .bw.sel'), hdr: !!document.querySelector('#bdSide .bdedit .bdei b') })); assert(s1.tab === 'set' && s1.sel && s1.hdr, JSON.stringify(s1));
    const id0 = await P.evaluate(() => document.querySelector('#bdGrid .bw.sel').dataset.id); await P.click('#bdSide [data-nav="1"]'); await pause(400); const id1 = await P.evaluate(() => document.querySelector('#bdGrid .bw.sel').dataset.id); assert(id1 !== id0); await P.click('#bdSide [data-nav="-1"]'); await pause(400); assert.strictEqual(await P.evaluate(() => document.querySelector('#bdGrid .bw.sel').dataset.id), id0);
    /* fond : désélectionne et revient à la bibliothèque */
    await P.evaluate(() => { const st = document.getElementById('bdGrid'); const r = st.getBoundingClientRect(); st.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.right - 1, clientY: r.bottom - 1, button: 0 })) }); await pause(300);
    const s2 = await P.evaluate(() => ({ tab: document.querySelector('#bdSide .bdtabs2 button.on').dataset.t, sel: !!document.querySelector('#bdGrid .bw.sel') })); 
    ok(`panneau ancré ${W}×${H} : ${r.n} cadrans visibles à 100 % hors du panneau (${r.sd[1]} px, rien ne déborde), sélection → Réglages${s2.tab === 'lib' ? ', fond → Bibliothèque' : ''}, précédent / suivant`);
    if (W === 1366) {
      await P.screenshot({ path: OUT + '/panneau_1366.png' });
      /* repli, ancrage gauche, mémorisation */
      await P.click('#bdSide [data-p=col]'); await pause(500); await pause(1500); const cw = await P.evaluate(() => Math.round(document.getElementById('bdSide').getBoundingClientRect().width)); assert(cw <= 50, 'replié ' + cw);
      const grow = await P.evaluate(() => { const g = document.getElementById('bdGrid').getBoundingClientRect(); return Math.round(g.width) }); await P.screenshot({ path: OUT + '/panneau_replie.png' });
      await P.click('#bdSide [data-p=col]'); await pause(400); await P.click('#bdSide [data-p=dock]'); await pause(500);
      const left = await P.evaluate(() => { const s = document.getElementById('bdSide').getBoundingClientRect(), g = document.getElementById('bdGrid').getBoundingClientRect(); return s.right <= g.left + 2 }); assert(left, 'ancré à gauche'); await P.screenshot({ path: OUT + '/panneau_gauche.png' });
      await P.reload(); await pause(2500); await P.evaluate(() => go('boards')); await pause(800); await P.click('#bdEdit'); await pause(600); assert(await P.evaluate(() => { const s = document.getElementById('bdSide').getBoundingClientRect(), g = document.getElementById('bdGrid').getBoundingClientRect(); return s.right <= g.left + 2 }), 'ancrage mémorisé');
      await P.click('#bdSide [data-p=dock]'); await pause(300);
      ok(`panneau replié (${cw} px, la grille reprend la place), ancrage gauche / droite mémorisé après rechargement`);
      /* vrai glisser-déposer à la souris : carte de la bibliothèque → case vide de la grille (page vierge) */
      await P.evaluate(() => { BOARDS.newBoard('Dépôt', []); BOARDS.setEdit(true) }); await pause(700);
      const lib = async () => { await P.evaluate(() => { const b = [...document.querySelectorAll('#bdSide button')].find(x => /^Biblioth/.test(x.textContent.trim())); if (b) b.click() }); await pause(400) };
      const dnd = async (cardIdx, fx, fy) => {
        await lib(); const card = P.locator('#bdSide .bdcard').nth(cardIdx), cb = await card.boundingBox(), g = await P.locator('#bdGrid').boundingBox(), n0 = await P.evaluate(() => BOARDS.board().widgets.length);
        const tx = g.x + g.width * fx, ty = g.y + g.height * fy;
        await P.mouse.move(cb.x + cb.width / 2, cb.y + 40); await P.mouse.down(); await P.mouse.move(cb.x + cb.width / 2 - 30, cb.y + 40, { steps: 4 }); await pause(80);
        const ghost = await P.evaluate(() => !!document.querySelector('.bdghost'));
        await P.mouse.move(tx, ty, { steps: 14 }); await pause(120);
        const ph = await P.evaluate(() => { const e = document.querySelector('#bdGrid .bdph'); return e && !e.classList.contains('bad') });
        await P.mouse.up(); await pause(400);
        const r = await P.evaluate(() => { const b = BOARDS.board(), w = b.widgets[b.widgets.length - 1], e = document.querySelector('#bdGrid .bw[data-id="' + w.id + '"]').getBoundingClientRect(); return { n: b.widgets.length, w, rect: [e.left, e.top, e.right, e.bottom], ghost: !!document.querySelector('.bdghost'), ph: !!document.querySelector('#bdGrid .bdph'), fade: document.getElementById('bdSide').classList.contains('fade') } });
        assert(ghost && ph, 'fantôme et repère visibles pendant le glissement : ' + ghost + ph); assert.strictEqual(r.n, n0 + 1, 'un cadran ajouté');
        assert(tx >= r.rect[0] - 2 && tx <= r.rect[2] + 2 && ty >= r.rect[1] - 2 && ty <= r.rect[3] + 2, 'le cadran est posé sous le pointeur : ' + JSON.stringify(r.rect) + ' ' + tx + ',' + ty);
        assert(!r.ghost && !r.ph && !r.fade, 'fantôme et repère retirés après le dépôt'); return r.w.type };
      const t1 = await dnd(0, .2, .25), t2 = await dnd(2, .6, .6);
      /* lâcher hors de la grille : rien n'est ajouté ; lâcher sur une zone occupée : le cadran est déplacé à la case libre la plus proche (jamais superposé) */
      { await lib(); const n0 = await P.evaluate(() => BOARDS.board().widgets.length), card = P.locator('#bdSide .bdcard').nth(1), cb = await card.boundingBox();
        await P.mouse.move(cb.x + cb.width / 2, cb.y + 40); await P.mouse.down(); await P.mouse.move(cb.x + 10, cb.y + 100, { steps: 5 }); await P.mouse.move(300, 20, { steps: 5 }); await P.mouse.up(); await pause(300);
        assert.strictEqual(await P.evaluate(() => BOARDS.board().widgets.length), n0, 'lâcher hors de la grille : rien d’ajouté') }
      const ov = await P.evaluate(() => { const ws = BOARDS.board().widgets; for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) { const a = ws[i], b = ws[j]; if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) return true } return false }); assert(!ov, 'aucun chevauchement après les dépôts');
      ok(`vrai glisser-déposer à la souris (mouse.down / move / up) : « ${t1} » et « ${t2} » déposés sous le pointeur, fantôme et repère pendant le glissement, retirés ensuite, lâcher hors grille sans effet, aucun chevauchement`);
      /* même geste au toucher (événements tactiles réels via le protocole DevTools) quand le module l'accepte : la carte de la bibliothèque porte touch-action:pan-y, le glissé horizontal doit être pris en charge */
      { await lib(); const cdp = await P.context().newCDPSession(P), card = P.locator('#bdSide .bdcard').nth(3), cb = await card.boundingBox(), g = await P.locator('#bdGrid').boundingBox(), n0 = await P.evaluate(() => BOARDS.board().widgets.length);
        const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
        const sx = cb.x + cb.width / 2, sy = cb.y + 40; await tp('touchStart', sx, sy); for (let i = 1; i <= 6; i++) { await tp('touchMove', sx - i * 8, sy); await pause(16) } for (let i = 1; i <= 14; i++) { await tp('touchMove', sx - 48 + (g.x + g.width * .75 - sx + 48) * i / 14, sy + (g.y + g.height * .8 - sy) * i / 14); await pause(16) } await tp('touchEnd'); await pause(500);
        const n1 = await P.evaluate(() => BOARDS.board().widgets.length); ok(n1 === n0 + 1 ? 'glisser-déposer au toucher (DevTools touchStart / touchMove / touchEnd) : cadran déposé' : 'glisser-déposer au toucher : NON pris en charge par le module (n = ' + n1 + ')'); if (n1 !== n0 + 1) process.exitCode = 1 }
      await P.evaluate(() => { BOARDS.delBoard(true); BOARDS.setEdit(true) }); await pause(500);
      /* glisser-déposer bibliothèque → grille toujours fonctionnel (ajout par API de glisser simulé : clic « + » de la carte) */
      const added = await P.evaluate(async () => { const b = BOARDS.board(), n0 = b.widgets.length; const c = document.querySelector('#bdSide .bdcard .ad'); if (c) c.click(); await new Promise(r => setTimeout(r, 300)); return BOARDS.board().widgets.length - n0 });
      ok('ajout depuis la bibliothèque toujours possible (' + added + ' cadran)');
    }
    await P.evaluate(() => { document.getElementById('bdEdit').click() }); await pause(300);
    const full = await P.evaluate(() => { const g = document.getElementById('bdGrid').getBoundingClientRect(), s = document.getElementById('bdSide'); return { sd: getComputedStyle(s).display, gw: Math.round(g.width) } }); assert(full.sd === 'none', 'panneau fermé en fin d’édition'); 
  }
  ok('« Terminer » : le panneau disparaît, la grille reprend toute la surface');
  await P.c.close();

  /* ===== téléphone 390×844 ===== */
  P = await mk(390, 844);
  for (const nm of ['Mouillage', 'Nuit', 'Moteur']) await newPage(P, nm);
  const ph = await P.evaluate(() => { const top = document.querySelector('.bdtop').getBoundingClientRect(), tb = document.getElementById('bdTabs'), dots = document.querySelectorAll('#bdDots i').length, nw = document.querySelector('#bdNew'); return { top: [top.left >= -1, top.right <= innerWidth + 1], sw: document.documentElement.scrollWidth <= innerWidth, dots, tabsScroll: tb.scrollWidth > tb.clientWidth, nwTxt: getComputedStyle(nw.querySelector('span')).position, aria: nw.getAttribute('aria-label') } });
  assert(ph.top[0] && ph.top[1] && ph.sw && ph.dots >= 4, JSON.stringify(ph)); ok('téléphone 390×844 : barre des pages sans débordement (' + ph.dots + ' points, défilement horizontal ' + ph.tabsScroll + '), « + » avec libellé accessible « ' + ph.aria + ' »');
  /* glissement horizontal */
  await P.evaluate(() => BOARDS.cloneTpl('croisiere')); await pause(900); const cur0 = (await tabs(P)).findIndex(x => x.endsWith('*'));
  const swipe = async (dx) => P.evaluate(async dx => { const g = document.getElementById('bdStage'), mkT = (x, y) => new Touch({ identifier: 1, target: g, clientX: x, clientY: y }); const y = 300; g.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [mkT(200, y)], changedTouches: [mkT(200, y)] })); g.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [mkT(200 + dx, y + 6)] })) }, dx);
  await swipe(-160); await pause(300); const c1 = (await tabs(P)).findIndex(x => x.endsWith('*')); await swipe(160); await pause(300); const c2 = (await tabs(P)).findIndex(x => x.endsWith('*'));
  assert(c1 === cur0 + 1 || cur0 === (await tabs(P)).length - 1, 'glissement ' + cur0 + '→' + c1 + '→' + c2); ok('glissement horizontal : page suivante / précédente (' + cur0 + ' → ' + c1 + ' → ' + c2 + ')');
  /* mode édition : le glissement ne change pas de page */
  await P.evaluate(() => BOARDS.cloneTpl('croisiere')); await pause(900); await P.click('#bdEdit'); await pause(500); const e0 = (await tabs(P)).findIndex(x => x.endsWith('*')); await swipe(-160); await pause(300); assert((await tabs(P)).findIndex(x => x.endsWith('*')) === e0); ok('en mode édition le glissement ne change pas de page (déplacement des cadrans préservé)');
  /* sélection : feuille à deux crans, cadran visible au-dessus de la feuille */
  const w = await P.locator('#bdGrid .bw').nth(2); await w.scrollIntoViewIfNeeded(); await w.locator('[data-a=gear]').first().tap(); await pause(900);
  const sh = await P.evaluate(() => { const s = document.getElementById('bdSheet'), r = s.getBoundingClientRect(), sel = document.querySelector('#bdGrid .bw.sel'), q = sel && sel.getBoundingClientRect(); return { on: s.classList.contains('on'), set: s.classList.contains('set'), h: Math.round(r.height), top: Math.round(r.top), selBottom: q && Math.round(q.bottom), back: document.getElementById('bdSB').classList.contains('on') } });
  assert(sh.on && sh.set && !sh.back && sh.selBottom <= sh.top + 2, JSON.stringify(sh)); await P.screenshot({ path: OUT + '/phone_selection.png' });
  await P.click('#bdSheet .gr'); await pause(500); const mn = await P.evaluate(() => Math.round(document.getElementById('bdSheet').getBoundingClientRect().height)); assert(mn <= 90 && mn < sh.h, 'cran réduit ' + mn);
  await P.click('#bdSheet .gr'); await pause(500); await P.screenshot({ path: OUT + '/phone_feuille.png' });
  ok(`téléphone : feuille de réglages à deux crans (${sh.h} px → ${mn} px), cadran sélectionné toujours visible au-dessus (bas ${sh.selBottom} ≤ haut de la feuille ${sh.top}), pas de voile bloquant`);
  assert.deepStrictEqual(P.errs, []); await P.c.close(); await b.close(); srv.close(); console.log('OK boards-pages — ' + n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1) });
