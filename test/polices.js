'use strict';
/* Polices de marque (Unbounded, Manrope) : embarquées et chargées sans réseau, métriques, chiffres tabulaires, « -- » intact,
   aucun débordement à 360 px dans les cinq langues, valeurs d'instruments extrêmes entièrement visibles,
   Unbounded réservée au nom et aux titres d'écran, titres en grec en Manrope, fenêtre « Polices et licences ». */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.POL_WWW || path.join(__dirname, '..', 'www'), SEUL6 = !!process.env.POL_SEUL6;   /* POL_WWW et POL_SEUL6 : rejouer le contrôle des valeurs extrêmes sur une autre version (comparaison avant / après) */ const pause = ms => new Promise(r => setTimeout(r, ms));
const VUES = ['live', 'boards', 'map', 'energy', 'trips', 'pilot', 'radar', 'climat', 'wx', 'route', 'notes', 'stats', 'set', 'docs', 'formal', 'sugg', 'vhf', 'mnv', 'help'];
const TITRES = '#v-climat .cl-top h2,#v-radar .rdTop>b,#helpHead>b,.mnvHd h2,#sgTitle,.fmh h2,#dcSum>b,.pbf>b';
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ouvre = async (width, lang, look) => {
    const c = await b.newContext({ viewport: { width, height: 800 }, serviceWorkers: 'block' });
    const hors = []; await c.route('**/*', r => { const u = r.request().url(); if (u.startsWith(U) || u.startsWith('data:')) return r.continue(); hors.push(u); return r.abort(); });   // aucun réseau : tout ce qui n'est pas local est refusé
    await c.addInitScript(([lang, look]) => { if (!localStorage.getItem('cfg')) { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 20, lang, look })); localStorage.setItem('theme', 'night'); } localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, [lang, look || 'relief']);
    const P = await c.newPage(); const errs = []; P.on('pageerror', e => errs.push(e.message)); await P.goto(U); await pause(2200);
    return { P, c, errs, hors };
  };

  let S, P;
  if (!SEUL6) {
  /* ---------- 1. Polices embarquées, chargées sans réseau ---------- */
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const faces = html.match(/@font-face\{[^}]*\}/g) || [];
  assert(faces.length >= 5, 'cinq @font-face au moins');
  faces.forEach(f => assert(/src:url\(data:font\/woff2;base64,/.test(f) || /src:local\(/.test(f), 'une police pointe hors du fichier : ' + f.slice(0, 80)));
  assert(!/fonts\.googleapis|fonts\.gstatic|use\.typekit/.test(html), 'aucun serveur de polices');
  const poids = Buffer.byteLength(html.slice(html.indexOf('<!--POLICES:DEBUT'), html.indexOf('<!--POLICES:FIN-->')));
  assert(poids > 60000 && poids < 200000, 'poids du bloc de polices : ' + poids);
  S = await ouvre(390, 'fr'); P = S.P;
  const ch = await P.evaluate(async () => { await document.fonts.ready; await Promise.all([document.fonts.load('450 16px Manrope', 'ł'), document.fonts.load('450 16px Manrope', 'α')]);
    return { man: document.fonts.check('450 16px Manrope'), unb: document.fonts.check('500 16px Unbounded'), chf: document.fonts.check('700 16px "Manrope Chiffres"', '0'), ext: document.fonts.check('450 16px Manrope', 'ł'), grec: document.fonts.check('450 16px Manrope', 'α'),
      etats: [...document.fonts].filter(f => !/Repli/.test(f.family)).map(f => f.family.replace(/"/g, '') + ':' + f.status), body: getComputedStyle(document.body).fontFamily, num: getComputedStyle(document.documentElement).getPropertyValue('--num').trim(), ftxt: typeof FTXT, fnum: typeof FNUM }; });
  assert(ch.man && ch.unb && ch.chf && ch.ext && ch.grec, 'polices non chargées : ' + JSON.stringify(ch));
  assert(ch.etats.every(e => /:loaded$/.test(e)), 'une police embarquée n’est pas chargée : ' + ch.etats.join(' '));
  assert(/^"?Manrope/.test(ch.body), 'police du texte : ' + ch.body); assert(/Manrope/.test(ch.num)); assert(ch.ftxt === 'string' && ch.fnum === 'string');
  assert.strictEqual(S.hors.length, 0, 'requêtes hors de l’appareil : ' + S.hors.join(' '));
  /* la police réellement utilisée par le navigateur (pas seulement la famille demandée) */
  const cdp = await S.c.newCDPSession(P); await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  const reelle = async sel => { const { root } = await cdp.send('DOM.getDocument'); const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel }); assert(nodeId, 'absent : ' + sel); return (await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts.map(f => f.familyName).join(','); };
  await P.evaluate(() => { const d = document.createElement('div'); d.id = 'tPol'; d.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#000;color:#fff'; d.innerHTML = '<p id="tTxt">Vitesse fond æøå ñ ß</p><p id="tGr" lang="el">Ακολούθησε τα στοιχεία</p><p id="tExt">Świnoujście Šibenik</p><p id="tNum" style="font:700 30px var(--num);font-variant-numeric:tabular-nums">0123456789</p><p id="tTit" style="font:500 20px var(--f-tit)">Climat à bord</p>'; document.body.appendChild(d); }); await pause(300);
  for (const [sel, fam] of [['#tTxt', 'Manrope'], ['#tGr', 'Manrope'], ['#tExt', 'Manrope'], ['#tNum', 'Manrope'], ['#tTit', 'Unbounded'], ['header h1 #boat', 'Manrope']]) { const r = await reelle(sel); assert(new RegExp('^' + fam).test(r) && !/,/.test(r), sel + ' rendu avec ' + r); }
  console.log('polices chargées sans réseau ok · bloc ' + Math.round(poids / 1024) + ' Ko · ' + ch.etats.length + ' faces');

  /* ---------- 2. Métriques, chiffres tabulaires, ligatures, graisse plancher ---------- */
  const m = await P.evaluate(() => { const d = document.getElementById('tPol'); const mk = (css, t) => { const s = document.createElement('span'); s.style.cssText = 'display:inline-block;white-space:nowrap;' + css; s.textContent = t; d.appendChild(s); const r = s.getBoundingClientRect(); s.remove(); return [r.width, r.height]; };
    const g = document.createElement('canvas').getContext('2d'); const cw = (f, t) => { g.font = f; return g.measureText(t).width; };
    return { hTxt: mk('font:450 20px var(--f-txt)', 'Ég')[1], hTit: mk('font:500 20px var(--f-tit)', 'Ég')[1], tab: [...'0123456789'].map(c => mk('font:700 40px var(--num);font-variant-numeric:tabular-nums', c)[0]), prop: [mk('font:700 40px var(--num)', '1')[0], mk('font:700 40px var(--num)', '0')[0]],
      cvTab: [...'0123456789'].map(c => cw('700 40px ' + FNUM, c)), tiret: [mk('font:450 40px var(--f-txt)', '-')[0], mk('font:450 40px var(--f-txt)', '--')[0], cw('450 40px ' + FTXT, '-'), cw('450 40px ' + FTXT, '--'), mk('font:450 40px var(--f-txt)', '->')[0], mk('font:450 40px var(--f-txt)', '>')[0]],
      gr: [300, 400, 450, 600, 800].map(w => mk('font:' + w + ' 40px var(--f-txt)', 'Hamburgefons')[0]), unb: [mk('font:500 20px Unbounded', 'Climat')[0], mk('font:700 20px var(--f-txt)', 'Climat')[0]] }; });
  assert(Math.abs(m.hTxt - 20 * 1.171) < 1 && Math.abs(m.hTit - 20 * 1.171) < 1,   /* le navigateur arrondit montante et descendante au pixel */ 'hauteur de ligne naturelle (attendu 1,17 comme Roboto) : ' + m.hTxt + ' / ' + m.hTit);
  assert(m.tab.every(w => Math.abs(w - m.tab[0]) < 0.05), 'chiffres tabulaires de largeurs inégales : ' + m.tab.map(x => x.toFixed(1)));
  assert(m.prop[0] < m.prop[1] - 3, 'hors valeurs d’instruments, les chiffres restent proportionnels');
  assert(m.cvTab.every(w => Math.abs(w - m.cvTab[0]) < 0.05), 'chiffres de canvas (FNUM) de largeurs inégales');
  assert(Math.abs(m.tiret[1] - 2 * m.tiret[0]) < 0.5 && Math.abs(m.tiret[3] - 2 * m.tiret[2]) < 0.5, '« -- » doit rester deux tirets (page et canvas) : ' + m.tiret.map(x => x.toFixed(1)));
  assert(Math.abs(m.tiret[4] - m.tiret[0] - m.tiret[5]) < 0.5, '« -> » ne doit pas devenir une flèche');
  assert(m.gr[0] === m.gr[1] && m.gr[1] === m.gr[2] && m.gr[3] > m.gr[2] && m.gr[4] > m.gr[3], 'graisses : 300 et 400 rendues en 450, puis croissantes : ' + m.gr.map(x => x.toFixed(1)));
  assert(m.unb[0] < m.unb[1] * 1.25, 'Unbounded rendue à 85 % : un titre ne s’élargit pas de plus d’un quart (' + (m.unb[0] / m.unb[1]).toFixed(2) + ')');
  await P.evaluate(() => document.getElementById('tPol').remove());
  console.log('métriques ok · ligne ' + (m.hTxt / 20).toFixed(3) + ' · chiffre tabulaire ' + (m.tab[0] / 40).toFixed(3) + ' em · titre Unbounded ×' + (m.unb[0] / m.unb[1]).toFixed(2));

  /* ---------- 3. Unbounded : seulement le nom et les titres d'écran ; jamais un bouton, un libellé, une valeur ---------- */
  const parcours = async (P, f) => { const out = []; for (const v of VUES) { await P.evaluate(v => { if (v === 'help') openHelp('ref', 'wind'); else go(v); }, v); await pause(v === 'boards' || v === 'help' ? 500 : 280); if (v === 'help') { await P.evaluate(() => { const o = document.querySelector('#helpBody [data-pbo]'); if (o) o.click(); }); await pause(500); } out.push([v, await P.evaluate(f, TITRES)]); if (v === 'help') await P.evaluate(() => { const x = document.querySelector('.pbf.on .pbx'); if (x) x.click(); }); } return out; };
  const scan = TITRES => { const unb = [], autres = new Set(); let n = 0; const ok = new Set(document.querySelectorAll(TITRES + ',header h1 small,.nrhNom,#polLic .polEx b'));
    for (const e of document.querySelectorAll('body *')) { if (!e.getClientRects().length) continue; if (![...e.childNodes].some(x => x.nodeType === 3 && x.data.trim())) continue; n++; const cs = getComputedStyle(e), f = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
      if (f === 'Unbounded') { if (!ok.has(e)) unb.push(e.tagName + '.' + e.className + ' « ' + e.textContent.trim().slice(0, 30) + ' »'); } else if (!/^Manrope/.test(f) && !/mono/i.test(cs.fontFamily)) autres.add(f + ' ← ' + e.tagName + '.' + (typeof e.className === 'string' ? e.className : '') + '#' + e.id); }
    const ctl = [...document.querySelectorAll('button,.b,input,select,textarea,summary,label,.tile b,.tile small,.dkc b,.bwv b,.bwn,nav *')].filter(e => e.getClientRects().length && getComputedStyle(e).fontFamily.split(',')[0].includes('Unbounded')).map(e => e.tagName + '.' + e.className);
    return { n, unb, autres: [...autres].slice(0, 8), ctl, tit: [...document.querySelectorAll(TITRES)].filter(e => e.getClientRects().length).map(e => getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '') + '/' + getComputedStyle(e).fontWeight) }; };
  let vus = 0, titres = 0;
  for (const [v, r] of await parcours(P, scan)) { vus += r.n; titres += r.tit.length; assert.strictEqual(r.unb.length, 0, v + ' : Unbounded hors des titres : ' + r.unb.join(' ; ')); assert.strictEqual(r.ctl.length, 0, v + ' : Unbounded sur un bouton ou une valeur : ' + r.ctl.join(' ')); assert.strictEqual(r.autres.length, 0, v + ' : texte ni en Manrope ni en Unbounded : ' + r.autres.join(' ; ')); r.tit.forEach(t => assert.strictEqual(t, 'Unbounded/500', v + ' : titre d’écran en ' + t)); }
  assert(titres >= 7, 'titres d’écran vus : ' + titres);
  console.log('Unbounded réservée aux titres ok · ' + vus + ' éléments de texte vus sur ' + VUES.length + ' écrans, ' + titres + ' titres d’écran');
  /* en grec : titres en Manrope 800, le nom reste en Unbounded */
  await P.evaluate(() => { document.documentElement.lang = 'el'; go('climat'); }); await pause(300);
  const el = await P.evaluate(() => { const cs = getComputedStyle(document.querySelector('#v-climat .cl-top h2')); const n = document.querySelector('.nrhNom'); return { f: cs.fontFamily.split(',')[0].replace(/["']/g, ''), w: cs.fontWeight, ls: cs.letterSpacing, nom: n ? getComputedStyle(n).fontFamily.split(',')[0].replace(/["']/g, '') : '' }; });
  assert.deepStrictEqual([el.f, el.w, el.nom], ['Manrope', '800', 'Unbounded'], 'grec : ' + JSON.stringify(el));
  await P.evaluate(() => { document.documentElement.lang = 'fr'; });
  console.log('titres en grec : Manrope 800, sans mélange ok');

  /* ---------- 4. Fenêtre « Polices et licences » ---------- */
  await P.evaluate(() => { go('set'); document.getElementById('polLicGo').scrollIntoView({ block: 'center' }); }); await pause(200);
  const lien = await P.evaluate(() => { const r = document.getElementById('polLicGo').getBoundingClientRect(); return { h: r.height, vis: r.width > 0 }; }); assert(lien.vis && lien.h >= 44, 'lien « Polices et licences » : ' + JSON.stringify(lien));
  await P.click('#polLicGo'); await pause(300);
  const lic = await P.evaluate(() => { const d = document.getElementById('polLic'); const t = d.textContent; const r = d.closest('[role=dialog]').getBoundingClientRect(); return { ofl: /SIL OPEN FONT LICENSE Version 1\.1/.test(t) && /PERMISSION & CONDITIONS/.test(t) && /TERMINATION/.test(t), man: /Copyright 2019 The Manrope Project Authors/.test(t), unb: /Copyright 2022 The Unbounded Project Authors/.test(t), lien: !!d.querySelector('a[href="https://openfontlicense.org"]'), larg: r.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 }; });
  assert(lic.ofl && lic.man && lic.unb && lic.lien && lic.larg, 'fenêtre des licences : ' + JSON.stringify(lic));
  await P.click('#plX'); assert(!await P.evaluate(() => document.getElementById('polLic')));
  assert.strictEqual(S.errs.length, 0, S.errs.join('|')); await S.c.close();
  console.log('fenêtre « Polices et licences » ok (texte complet de la licence, hors ligne)');

  /* ---------- 5. 360 px, cinq langues : aucun débordement, titres sur une largeur d'écran ---------- */
  const debord = TITRES => { const de = document.documentElement; const tit = [...document.querySelectorAll(TITRES)].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); const rg = document.createRange(); rg.selectNodeContents(e); const rr = rg.getBoundingClientRect(); return { t: e.textContent.trim().slice(0, 34), d: Math.round(rr.right), coupe: e.scrollWidth > e.clientWidth + 1 }; });
    const nav = [...document.querySelectorAll('nav button')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect()); const navD = nav.length ? Math.max(...nav.map(r => r.right)) : 0;
    return { sw: de.scrollWidth, iw: innerWidth, tit, navD }; };
  for (const lang of ['fr', 'nl', 'en', 'de', 'es']) {
    S = await ouvre(360, lang); P = S.P; let nt = 0;
    assert.strictEqual(await P.evaluate(() => I18N.lang), lang);
    for (const [v, r] of await parcours(P, debord)) { assert(r.sw <= r.iw + 1, lang + ' ' + v + ' : page plus large que l’écran (' + r.sw + ' > ' + r.iw + ')'); assert(r.navD <= r.iw + 1, lang + ' ' + v + ' : barre du bas qui déborde (' + r.navD + ')'); r.tit.forEach(t => { nt++; assert(t.d <= r.iw && !t.coupe, lang + ' ' + v + ' : titre « ' + t.t + ' » trop large (' + t.d + ' px)'); }); }
    await P.evaluate(() => { go('set'); document.getElementById('polLicGo').click(); }); await pause(250);
    const tl = await P.evaluate(() => document.querySelector('#polLic').closest('[role=dialog]').querySelector('b').textContent); assert.strictEqual(tl, { fr: 'Polices et licences', nl: 'Lettertypen en licenties', en: 'Fonts and licences', de: 'Schriften und Lizenzen', es: 'Fuentes y licencias' }[lang]);
    assert.strictEqual(S.errs.length, 0, lang + ' : ' + S.errs.join('|')); await S.c.close();
    console.log(lang + ' · 360 px : ' + VUES.length + ' écrans sans débordement, ' + nt + ' titres tenus dans la largeur');
  }

  }
  /* ---------- 6. Valeurs extrêmes : entièrement visibles (359°, 12,34 nd, -12,5 °C, 14,25 V, 1013,2 hPa…) ---------- */
  const extremes = () => { try { clearInterval(simT); } catch (e) {} const a = Math.PI / 180, kn = 0.514444; const f = () => { const S = skValue;
      S('navigation.speedOverGround', 12.34 * kn); S('navigation.speedThroughWater', 12.34 * kn); S('navigation.courseOverGroundTrue', 359 * a); S('navigation.headingMagnetic', 359 * a); S('navigation.magneticVariation', 0);
      S('environment.wind.speedApparent', 45.6 * kn); S('environment.wind.angleApparent', -179 * a); S('environment.depth.belowTransducer', 123.4); S('environment.water.temperature', 273.15 - 1.5); S('environment.outside.temperature', 273.15 - 12.5); S('environment.outside.pressure', 101320);
      S('propulsion.0.revolutions', 3650 / 60); S('propulsion.0.temperature', 273.15 + 104.5); S('propulsion.0.oilPressure', 5.25e5); S('electrical.batteries.Servitude.voltage', 14.25); S('electrical.batteries.Servitude.capacity.stateOfCharge', 1); S('electrical.batteries.Servitude.current', -123.4); S('electrical.batteries.Démarrage.voltage', 14.25);
      S('tanks.fuel.0.currentLevel', 1); S('tanks.freshWater.0.currentLevel', 1); S('steering.rudderAngle', -35 * a); S('navigation.attitude', { roll: -32.5 * a, pitch: -12.5 * a, yaw: 359 * a }); S('electrical.solar.MPPT Pont.panelPower', 1234); S('electrical.system.consumption', 1234); };
    f(); simT = setInterval(f, 250); };
  const visibles = () => { const out = []; let n = 0; const txt = []; const SEL = '.tile b,.dkc b,.bwv b,.bwr .tm,.stats b,.cl-tile .v b,.cl-big,#v-pilot .apv b,.lv b,#posTxt,.enNet b,.enBr b,.fu-k b';
    for (const e of document.querySelectorAll(SEL)) { if (!e.getClientRects().length) continue; const t = e.textContent.trim(); if (!t) continue; const box = e.closest('.tile,.dkc,.bw,.cl-tile,.apv,.lv,.card,.stats div') || e.parentElement; const br = box.getBoundingClientRect(); const rg = document.createRange(); rg.selectNodeContents(e); const r = rg.getBoundingClientRect(); if (r.width < 1) continue; n++; txt.push(t);
      let coupe = false, p = e; while (p && p !== box.parentElement) { const cs = getComputedStyle(p); if ((cs.overflowX !== 'visible' || cs.textOverflow === 'ellipsis') && p.scrollWidth > p.clientWidth + 1 && !p.matches('.bw,.bwc')) coupe = true; p = p.parentElement; }
      if (coupe || r.left < br.left - 1 || r.right > br.right + 1 || r.right > innerWidth + 1 || r.left < -1) out.push('« ' + t + ' » dans ' + box.className + ' : ' + Math.round(r.left) + '…' + Math.round(r.right) + ' pour ' + Math.round(br.left) + '…' + Math.round(br.right) + (coupe ? ' (coupé)' : '')); }
    /* cadrans en SVG : aucun texte ne sort de son dessin */
    for (const s of document.querySelectorAll('svg.dial,#enSvg,#apSvg')) { if (!s.getClientRects().length) continue; const sr = s.getBoundingClientRect(); if (sr.left < -2 || sr.right > innerWidth + 2) continue;   /* cadran d'une autre page du carrousel */ for (const t of s.querySelectorAll('text')) { if (!t.getClientRects().length || !t.textContent.trim() || getComputedStyle(t).opacity === '0') continue; const r = t.getBoundingClientRect(); if (r.width < 1) continue; n++; if (r.right > innerWidth + 1 || r.left < -1) out.push('SVG « ' + t.textContent.trim() + ' » hors écran : ' + Math.round(r.left) + '…' + Math.round(r.right)); } }
    return { n, out, txt }; };
  let nv = 0; const exemples = new Set();
  for (const [width, look] of [[360, 'relief'], [390, 'relief'], [360, 'classic'], [768, 'relief'], [1280, 'relief'], [1280, 'classic']]) {
    S = await ouvre(width, 'de', look); P = S.P; await P.evaluate(extremes); await pause(1500);
    const etapes = [];
    for (const id of ['std', 'pres', 'portant', 'moteur', 'mouillage', 'nuit']) etapes.push(['direct ' + id, id => { go('live'); const x = document.querySelector('#dashBar button[data-id=' + id + ']'); if (x) x.click(); const d = document.getElementById('lvDown'); if (d && d.offsetParent) d.click(); }, id]);
    for (const i of [0, 1]) etapes.push(['tableau ' + (i + 1), i => { go('boards'); const t = document.querySelectorAll('#bdTabs .bdt:not(.bdnew)')[i]; if (t && !t.classList.contains('on')) t.click(); }, i]);
    for (const v of ['energy', 'pilot', 'climat', 'trips', 'stats', 'map']) etapes.push([v, v => go(v), v]);
    for (const [nom, f, a] of etapes) { await P.evaluate(f, a); await pause(700); const r = await P.evaluate(visibles); nv += r.n; r.txt.forEach(t => exemples.add(t)); if (SEUL6) { if (r.out.length) console.log('  ' + width + ' px ' + look + ' · ' + nom + ' : ' + r.out.slice(0, 4).join(' | ')); } else assert.strictEqual(r.out.length, 0, width + ' px ' + look + ' · ' + nom + ' : valeur coupée ou débordante : ' + r.out.slice(0, 4).join(' | ')); const sw = await P.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert(sw[0] <= sw[1] + 1, width + ' px ' + look + ' · ' + nom + ' : page plus large que l’écran'); }
    assert.strictEqual(S.errs.length, 0, S.errs.join('|')); await S.c.close();
    console.log(width + ' px ' + look + ' (allemand) : valeurs extrêmes entièrement visibles sur ' + etapes.length + ' écrans');
  }
  const ex = [...exemples]; for (const re of [/359/, /12[.,]3/, /14[.,]25?/, /1013/, /123[.,]4/]) assert(ex.some(t => re.test(t)), 'valeur extrême non affichée : ' + re + ' parmi ' + ex.slice(0, 40).join(' / '));
  console.log(nv + ' valeurs contrôlées · exemples : ' + ex.filter(t => /359|12[.,]3|14[.,]2|1013|123[.,]4|-1[.,]5|3650|-12/.test(t)).slice(0, 10).join(' / '));
  await b.close(); srv.close(); console.log('OK polices');
})().catch(e => { console.error(e); process.exit(1); });
