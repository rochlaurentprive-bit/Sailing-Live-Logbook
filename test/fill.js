'use strict';
/* Occupation de l'écran : pour chaque écran / sous-écran et chaque taille Mac-tablette, mesure la part de la zone disponible
   (fenêtre moins barre latérale et en-tête) réellement occupée par du contenu visible (texte, canvas, svg, champs, boutons ; un
   conteneur étiré mais vide ne compte pas), le défilement de page, les débordements et les chevauchements de textes.
   Usage : node test/fill.js              -> vérifie (seuils, aucune erreur JS) ; captures dans /tmp/fill/apres
           AUDIT=avant node test/fill.js  -> mesure seule, écrit /tmp/fill/audit-avant.json et les captures dans /tmp/fill/avant
   Variables : ONLY=radar,live (écrans), SIZES=1366x1024,1440x900, THEME=day|night|red */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'); const pause = ms => new Promise(r => setTimeout(r, ms));
const AUDIT = process.env.AUDIT || ''; const TAG = AUDIT || 'apres'; const OUT = '/tmp/fill/' + TAG; fs.mkdirSync(OUT, { recursive: true });
const SIZES = (process.env.SIZES || '1024x768,1180x820,1280x800,1366x1024,1440x900,1728x1117,1920x1080').split(',').map(s => s.split('x').map(Number));
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null; const THEME = process.env.THEME || 'night';
const SHOT = process.env.SHOTS || 'all';   // all | none | 3 (seulement 1366, 1440, 1920)

/* ---- scénarios : [id, libellé, fonction de mise en place (dans la page), corrigé ?] ---- */
const SCENES = [
  ['live', 'Direct', () => { go('live'); }, 1],
  ['boards', 'Écrans personnalisés', () => { go('boards'); BOARDS.cloneTpl('croisiere'); }, 1],
  ['map', 'Carte', () => { go('map'); }, 1],
  ['map-route', 'Carte : route en cours et laylines', () => { go('map'); WP.length = 0; const la = D.lat || 47.5, lo = D.lon || -3; WP.push({ lat: la, lon: lo }, { lat: la + 0.05, lon: lo + 0.04 }, { lat: la + 0.09, lon: lo - 0.02 }); wpRender(); }, 1],
  ['map-replay', 'Carte : relecture d’un trajet', async () => { go('trips'); await showTrip('synth1'); document.querySelector('#tRelire').click(); }, 1],
  ['radar', 'Radar', () => { go('radar'); const b = document.getElementById('rdDemoGo'); if (b && b.offsetParent) b.click(); }, 1],
  ['trips', 'Logbook : liste', () => { go('trips'); }, 1],
  ['trip', 'Logbook : trajet ouvert', async () => { go('trips'); await showTrip('synth1'); }, 1],
  ['trip-dep', 'Logbook : trajet avec fiche de départ', async () => { go('trips'); await showTrip('synth2'); }, 1],
  ['dep-dlg', 'Fiche de départ (dialogue)', () => { go('live'); depOpen('start', null); }, 1],
  ['route', 'Routage', () => { go('route'); }, 1],
  ['route-res', 'Routage : résultat calculé', async () => { go('route'); document.querySelector('#rA').value = '47.52, -3.05'; document.querySelector('#rB').value = '46.15, -1.17'; document.querySelector('#rWx').value = 'demo'; /* météo de démo : le test n'a pas de réseau */ document.querySelector('#rGo').click(); await new Promise(r => setTimeout(r, 6000)); }, 1],
  ['en-live', 'Énergie : synoptique', () => { EN.sub = 'live'; go('energy'); }, 1],
  ['en-ana', 'Énergie : analyse', () => { EN.sub = 'ana'; go('energy'); }, 1],
  ['en-pas', 'Énergie : passage', () => { EN.sub = 'pas'; go('energy'); }, 1],
  ['en-fuel', 'Énergie : carburant', () => { EN.sub = 'fuel'; go('energy'); }, 1],
  ['wx', 'Météo', () => { go('wx'); }, 1],
  ['stats', 'Stats', () => { STAT.mode = 'total'; go('stats'); }, 1],
  ['climat', 'Climat', () => { go('climat'); }, 1],
  ['sugg', 'Suggestions', () => { go('sugg'); }, 0],
  ['anchor', 'Mouillage (mesuré seulement : déplacé sur la Carte par un autre module)', () => { go('live'); ANCHOR.openUI(); }, 0],
  ['set', 'Réglages : Bateau et connexion', () => { localStorage.setItem('l2sel', 'boat'); go('set'); }, 1],
  ['set-map', 'Réglages : Carte', () => { localStorage.setItem('l2sel', 'map'); go('set'); document.querySelector('#setList [data-sg=map]').click(); }, 1],
  ['set-lang', 'Réglages : Langue', () => { go('set'); document.querySelector('#setList [data-sg=lang]').click(); }, 1],
  ['help', 'Aide : fonctionnalités', () => { go('help'); document.querySelector('[data-ht=help]').click(); }, 1],
  ['help-ref', 'Aide : pense-bête', () => { go('help'); document.querySelector('[data-ht=ref]').click(); }, 1],
  ['pilot', 'Pilote (non corrigé ici)', () => { go('pilot'); }, 0],
  ['notes', 'Notes (non corrigé ici)', () => { go('notes'); }, 0],
];

/* ---- mesure, exécutée dans la page ---- */
const MEASURE = () => {
  const W = innerWidth, H = innerHeight;
  const nav = document.querySelector('nav'), hd = document.querySelector('header');
  const nr = nav ? nav.getBoundingClientRect() : { right: 0 }, hr = hd ? hd.getBoundingClientRect() : { bottom: 0 };
  const bs = getComputedStyle(document.body), pl = parseFloat(bs.paddingLeft) || 0, pb = parseFloat(bs.paddingBottom) || 0; const side = nr.right > 0 && nr.right < W / 2;
  const zone = { x: Math.round(side ? Math.max(nr.right, pl) : 0), y: Math.round(hr.bottom), w: 0, h: 0 }; zone.w = W - zone.x; zone.h = H - zone.y - (side ? Math.min(pb, 28) : 0);
  const over = document.querySelector('#ancScr:not(.hide), #depDlg'); const sec = document.querySelector('section.on');
  const root = over || sec; const full = !!over;
  const Z = full ? { x: 0, y: 0, w: W, h: H } : zone;
  const vis = e => { for (let n = e; n && n !== document.body; n = n.parentElement) { if (n.parentElement && n.parentElement.tagName === 'DETAILS' && !n.parentElement.open && n.tagName !== 'SUMMARY') return false; const s = getComputedStyle(n); if (s.contentVisibility === 'hidden') return false; if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0 || n.hidden) return false; } return true; };
  const clip = (r, e, self) => { let x1 = r.left, y1 = r.top, x2 = r.right, y2 = r.bottom;
    for (let n = self ? e : e.parentElement; n && n !== document.documentElement; n = n.parentElement) { const s = getComputedStyle(n); if (/(hidden|auto|scroll|clip)/.test(s.overflowX + s.overflowY)) { const b = n.getBoundingClientRect(); if (/(hidden|auto|scroll|clip)/.test(s.overflowX)) { x1 = Math.max(x1, b.left); x2 = Math.min(x2, b.right); } if (/(hidden|auto|scroll|clip)/.test(s.overflowY)) { y1 = Math.max(y1, b.top); y2 = Math.min(y2, b.bottom); } } }
    x1 = Math.max(x1, Z.x); y1 = Math.max(y1, Z.y); x2 = Math.min(x2, Z.x + Z.w); y2 = Math.min(y2, Z.y + Z.h); return x2 - x1 > 1 && y2 - y1 > 1 ? { x1, y1, x2, y2 } : null; };
  root.querySelectorAll('*').forEach(e => { const p = getComputedStyle(e).position; if (p === 'sticky' || p === 'fixed') e.setAttribute('data-stk', '1'); });
  const rects = [], texts = [];
  const GRAPH = 'canvas,svg,img,video,input,select,textarea,button,iframe';
  const walk = el => {
    for (const n of el.childNodes) {
      if (n.nodeType === 3) { if (!n.nodeValue.trim()) continue; const p = n.parentElement; if (!p || !vis(p) || p.closest('svg,script,style')) continue;
        const rg = document.createRange(); rg.selectNodeContents(n); for (const r of rg.getClientRects()) { if (r.width < 2 || r.height < 2) continue; const c = clip(r, p, true); if (c) { rects.push(c); texts.push({ ...c, el: p }); } } }
      else if (n.nodeType === 1) { if (/^(SCRIPT|STYLE|OPTION)$/.test(n.tagName)) continue; if (n.matches(GRAPH)) { if (!vis(n)) continue; const r = n.getBoundingClientRect(); const c = r.width > 1 && r.height > 1 ? clip(r, n) : null; if (c && !(n.tagName === 'INPUT' && n.type === 'hidden')) { if (!(n.closest('svg') && n.tagName !== 'svg')) rects.push(c); } if (!/^(BUTTON|SELECT|TEXTAREA)$/.test(n.tagName) && n.tagName !== 'svg') walk(n); else if (n.tagName === 'BUTTON') walk(n); } else walk(n); }
    } };
  walk(root);
  let bx1 = 1e9, by1 = 1e9, bx2 = -1, by2 = -1; for (const r of rects) { bx1 = Math.min(bx1, r.x1); by1 = Math.min(by1, r.y1); bx2 = Math.max(bx2, r.x2); by2 = Math.max(by2, r.y2); }
  const bb = rects.length ? { x: bx1, y: by1, w: bx2 - bx1, h: by2 - by1 } : { x: 0, y: 0, w: 0, h: 0 };
  /* occupation en largeur : la plus grande partie de la zone couverte par le contenu, tolérance sur les marges de la page */
  const NX = 20, NY = 12, cells = new Set(); for (const r of rects) { const i1 = Math.floor((r.x1 - Z.x) / Z.w * NX), i2 = Math.ceil((r.x2 - Z.x) / Z.w * NX) - 1, j1 = Math.floor((r.y1 - Z.y) / Z.h * NY), j2 = Math.ceil((r.y2 - Z.y) / Z.h * NY) - 1; for (let i = Math.max(0, i1); i <= Math.min(NX - 1, i2); i++) for (let j = Math.max(0, j1); j <= Math.min(NY - 1, j2); j++) cells.add(i + ',' + j); }
  /* plus grande bande verticale / horizontale vide (aucun contenu) */
  const colEmpty = [], rowEmpty = []; for (let i = 0; i < NX; i++) { let e = true; for (let j = 0; j < NY; j++) if (cells.has(i + ',' + j)) { e = false; break; } colEmpty.push(e); }
  for (let j = 0; j < NY; j++) { let e = true; for (let i = 0; i < NX; i++) if (cells.has(i + ',' + j)) { e = false; break; } rowEmpty.push(e); }
  /* plus grand rectangle vide (grille fine) */
  const GX = 40, GY = 24, fc = new Set(); for (const r of rects) { const i1 = Math.floor((r.x1 - Z.x) / Z.w * GX), i2 = Math.ceil((r.x2 - Z.x) / Z.w * GX) - 1, j1 = Math.floor((r.y1 - Z.y) / Z.h * GY), j2 = Math.ceil((r.y2 - Z.y) / Z.h * GY) - 1; for (let i = Math.max(0, i1); i <= Math.min(GX - 1, i2); i++) for (let j = Math.max(0, j1); j <= Math.min(GY - 1, j2); j++) fc.add(i + ',' + j); }
  let best = 0; { const hh = new Array(GX).fill(0); for (let j = 0; j < GY; j++) { for (let i = 0; i < GX; i++) hh[i] = fc.has(i + ',' + j) ? 0 : hh[i] + 1; for (let i = 0; i < GX; i++) { let mn = 1e9; for (let k = i; k < GX; k++) { mn = Math.min(mn, hh[k]); if (!mn) break; best = Math.max(best, mn * (k - i + 1)); } } } }
  const run = a => { let m = 0, c = 0; for (const v of a) { c = v ? c + 1 : 0; m = Math.max(m, c); } return m; };
  /* chevauchements de textes */
  let ov = 0; const ovl = [];
  for (let i = 0; i < texts.length && i < 1500; i++) for (let j = i + 1; j < texts.length && j < 1500; j++) { const a = texts[i], b = texts[j]; if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el) || a.el.closest('[data-stk]') || b.el.closest('[data-stk]')) continue;
    const w = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1), h = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1); if (w > 3 && h > 4 && w * h > 40) { ov++; if (ovl.length < 3) ovl.push((a.el.textContent || '').trim().slice(0, 20) + ' / ' + (b.el.textContent || '').trim().slice(0, 20)); } }
  const de = document.documentElement;
  const pageScroll = de.scrollHeight > H + 1 || de.scrollWidth > W + 1 || document.body.scrollHeight > H + 1;
  let outc = 0; for (const t of texts) { if (t.x2 > W + 1 || t.y2 > H + 1) outc++; }
  const sc = []; for (const e of root.querySelectorAll('*')) { if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 40 && /(hidden|clip)/.test(getComputedStyle(e).overflowX) && vis(e) && !/(A|SPAN|B|SMALL|LABEL|BUTTON|SUMMARY|H\d|OPTION|SELECT|I|EM|P|TD|TH|OUTPUT)/.test(e.tagName) && e.getBoundingClientRect().height > 20) sc.push(e.id || e.className.toString().slice(0, 20)); if (sc.length > 3) break; }
  return { zone: Z, bb: { x: Math.round(bb.x), y: Math.round(bb.y), w: Math.round(bb.w), h: Math.round(bb.h) }, pw: Math.round(100 * bb.w / Z.w), ph: Math.round(100 * bb.h / Z.h),
    cov: Math.round(100 * cells.size / (NX * NY)), hole: Math.round(100 * best / (GX * GY)), emptyCol: run(colEmpty) / NX, emptyRow: run(rowEmpty) / NY, pageScroll, overlap: ov, overlapEx: ovl, textOut: outc, clipped: sc, n: rects.length, full };
};

(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const rows = [], errs = []; const only = ONLY;
  const sizes = SIZES.concat(AUDIT ? [] : (process.env.NOPORTRAIT ? [] : [[820, 1180, 'portrait'], [390, 844, 'phone']]));
  for (const [w, h, tag] of sizes) {
    const mob = w < 1000;
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: w < 1000 });
    await c.addInitScript(th => { if (!localStorage.getItem('cfg')) localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 20, lang: 'fr', loa: 11.5, bowGps: 9, davit: 1, chainMax: 60, ancBoatOk: true })); localStorage.setItem('theme', th); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); }, THEME);
    const P = await c.newPage(); P.on('pageerror', e => errs.push(w + 'x' + h + ' : ' + e.message)); await P.goto(U); await pause(2500);
    await P.evaluate(async () => { for (let k = 4; k < 14; k++) await db.put('trips', { id: 'synth' + k, name: 'Sortie ' + k, auto: true, open: false, start: Date.now() - k * 86400000, end: Date.now() - k * 86400000 + 4000000, crew: 'Anne', points: [{ t: Date.now() - k * 86400000, lat: 47.5, lon: -3, sog: 4 }, { t: Date.now() - k * 86400000 + 4000000, lat: 47.55, lon: -2.95, sog: 5 }], log: [], demo: false }); const t0 = Date.now() - 7200000, pts = [], log = [];
      for (let i = 0; i <= 60; i++) pts.push({ t: t0 + i * 60000, lat: 47.5 + i * 0.0008, lon: -3 + i * 0.0012 + Math.sin(i / 6) * 0.002, sog: 4 + Math.sin(i / 8) * 2, stw: 3.8, cog: 55 + Math.sin(i / 6) * 20, tws: 10 + i / 5 + Math.sin(i / 4) * 3, twa: 60 + i / 3, aws: 12, awa: 50, hdg: 55, depth: 12 + Math.sin(i / 7) * 4 });
      [10, 30, 50].forEach((m, k) => log.push({ id: 'l' + k, t: t0 + m * 60000, kind: k === 1 ? 'event' : 'auto', note: 'Remarque ' + k, sail: 'GV + génois', d: {} }));
      await db.put('trips', { id: 'synth1', name: 'Trajet synthétique', auto: false, open: false, start: t0, end: t0 + 3600000, crew: '', points: pts, log, demo: true });
      await db.put('trips', { id: 'synth2', name: 'Trajet avec fiche', auto: false, open: false, start: t0 - 86400000, end: t0 - 86400000 + 3600000, crew: 'Marc', points: pts.map(p => ({ ...p, t: p.t - 86400000 })), log: log.map(l => ({ ...l, id: 'm' + l.id, t: l.t - 86400000 })), demo: false,
        dep: { chef: 'Marc Dupont', n: 4, names: ['Anne', 'Luc'], from: 'Veere', to: 'Breskens', zone: 'z60', wx: true, wxSrc: 'coast', wxTxt: 'SW 4 à 5', sec: { vest: true, brief: true }, ts: t0 } });
      await db.put('trips', { id: 'synth3', name: 'Autre sortie', auto: true, open: false, start: t0 - 3 * 86400000, end: t0 - 3 * 86400000 + 5400000, crew: 'Anne', points: pts.map(p => ({ ...p, t: p.t - 3 * 86400000 })), log: [], demo: false }); });
    for (const [id, label, fn, fixed] of SCENES) {
      if (only && !only.includes(id)) continue;
      if (mob && !AUDIT && id !== 'live' && !/^(radar|map|trips|set|en-live|climat)$/.test(id)) continue;   // téléphone / portrait : un échantillon seulement
      try {
        await P.evaluate(() => { try { if (window.ANCHOR && ANCHOR.closeUI) ANCHOR.closeUI(); } catch (e) { } try { if (window.RP && RP.st && RP.st.on) RP.close ? RP.close() : 0; } catch (e) { } document.querySelectorAll('#depDlg').forEach(e => e.remove()); try { openTrip = null; document.querySelector('#tripDetail').classList.add('hide'); document.querySelector('#tripList').classList.remove('hide'); } catch (e) { } go('live'); });
        await pause(150);
        await P.evaluate(fn); await pause(1800);
        const m = await P.evaluate(MEASURE);
        const row = { id, label, size: w + 'x' + h, fixed, ...m }; rows.push(row);
        const doShot = SHOT === 'all' || (SHOT === '3' && [1366, 1440, 1920].includes(w)) || tag === 'portrait' || mob;
        if (doShot && SHOT !== 'none') await P.screenshot({ path: OUT + '/' + id + '-' + w + 'x' + h + (THEME !== 'night' ? '-' + THEME : '') + '.png' });
      } catch (e) { rows.push({ id, label, size: w + 'x' + h, fixed, error: e.message.slice(0, 120) }); }
    }
    await c.close();
  }
  await b.close(); srv.close();
  const jf = '/tmp/fill/audit-' + (AUDIT || 'apres') + '.json'; fs.writeFileSync(jf, JSON.stringify({ rows, errs }, null, 1));
  /* tableau : pire taille par écran */
  const by = {}; for (const r of rows) { if (r.error) { (by[r.id] = by[r.id] || []).push(r); continue; } (by[r.id] = by[r.id] || []).push(r); }
  console.log('écran'.padEnd(40) + 'pire L%  pire H%  couv%  trou%  défil  chev  (taille de la pire)');
  for (const [id, a] of Object.entries(by)) { const ok = a.filter(r => !r.error); if (!ok.length) { console.log(id.padEnd(40) + 'ERREUR ' + a[0].error); continue; }
    const wst = ok.filter(r => !/^(820|390)x/.test(r.size)).sort((x, y) => Math.min(x.pw, x.ph) - Math.min(y.pw, y.ph))[0] || ok[0];
    console.log((id + ' ' + (wst.fixed ? '' : '(non corrigé)')).padEnd(40) + String(Math.min(...ok.filter(r => !/^(820|390)x/.test(r.size)).map(r => r.pw))).padStart(6) + String(Math.min(...ok.filter(r => !/^(820|390)x/.test(r.size)).map(r => r.ph))).padStart(9) + String(Math.min(...ok.map(r => r.cov))).padStart(8) + String(Math.max(...ok.map(r => r.hole))).padStart(7) + (ok.some(r => r.pageScroll) ? '   OUI ' : '   non ') + String(Math.max(...ok.map(r => r.overlap))).padStart(5) + '   ' + wst.size); }
  console.log('erreurs JS : ' + errs.length + (errs.length ? ' ' + errs.slice(0, 3).join(' | ') : ''));
  if (AUDIT) return;
  /* ---- vérification ---- */
  const EXC = JSON.parse(fs.existsSync(path.join(__dirname, 'fill-exceptions.json')) ? fs.readFileSync(path.join(__dirname, 'fill-exceptions.json'), 'utf8') : '{}');
  const bad = [];
  for (const r of rows) {
    if (r.error) { bad.push(r.id + ' ' + r.size + ' : ' + r.error); continue; }
    if (!r.fixed) continue; const wide = r.zone && r.size.split('x')[0] >= 1000;
    const ex = EXC[r.id] || {}; const minW = ex.w != null ? ex.w : 90, minH = ex.h != null ? ex.h : 90;
    if (/^(820|390)x/.test(r.size)) continue;   // portrait tablette (820 px) et téléphone : disposition mobile inchangée, la page peut défiler
    if (r.pw < minW) bad.push(r.id + ' ' + r.size + ' : largeur ' + r.pw + ' % < ' + minW);
    if (r.ph < minH) bad.push(r.id + ' ' + r.size + ' : hauteur ' + r.ph + ' % < ' + minH);
    if (r.hole > (ex.hole != null ? ex.hole : 40)) bad.push(r.id + ' ' + r.size + ' : plus grand vide ' + r.hole + ' %');
    if (r.pageScroll && !ex.scroll) bad.push(r.id + ' ' + r.size + ' : défilement de page');
    if (r.overlap > (ex.overlap || 0)) bad.push(r.id + ' ' + r.size + ' : chevauchement de textes ' + r.overlapEx.join(' ; '));
    if (r.textOut) bad.push(r.id + ' ' + r.size + ' : texte hors fenêtre');
  }
  if (errs.length) bad.push('erreurs JS : ' + errs.join(' | '));
  if (bad.length) { console.error('ÉCHECS (' + bad.length + ')\n' + bad.join('\n')); process.exit(1); }
  console.log('OK fill : ' + rows.filter(r => r.fixed && !r.error).length + ' mesures');
})().catch(e => { console.error(e); process.exit(1); });
