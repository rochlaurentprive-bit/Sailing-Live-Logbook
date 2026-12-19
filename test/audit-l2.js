'use strict';
/* Audit de propreté des écrans — périmètre L2 : Routage, Météo, Notes, Stats, Aide, Réglages (chaque groupe).
   Copie fiabilisée de test/audit.js. Usage : node test/audit-l2.js [--shots dossier] [--size 1440x900] [--theme day|night]
   Rapport (code de sortie 0). Une page qui défile sur grand écran, un contenu masqué ou un champ trop étroit est un défaut. */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const URL = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
const arg = k => process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null;
const SHOTS = arg('--shots'), ONLY = arg('--size'), THEME = arg('--theme');
const SIZES = [[1440, 900], [1288, 725], [390, 844], [360, 740]].filter(s => !ONLY || ONLY === s[0] + 'x' + s[1]);
const CFG = { src: 'demo', demoSpeed: 20, lang: 'fr', dashProf: 'pres', boat: 'Voilier Nom Très Long 24c', host: '192.168.100.100:65535', ydHost: '192.168.100.100', ydPort: 65535, cerbo: '192.168.100.100:9001', alSoc: 25,
  eq: { b: { house: { n: 'Service moteur longue 24c', l: 30, lv: 11.8, s: true }, start: { n: 'Démarrage', s: false } }, t: { fuel: { n: 'Gasoil principal bâbord', cap: 350, l: 20 }, water: { n: 'Eau douce', cap: 600 } } } };

const probe = () => {
  const out = [], vw = innerWidth, vh = innerHeight, wide = vw >= 1000, sec = document.querySelector('section.on'); if (!sec) return out;
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && e.offsetParent !== null; };
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + ' « ' + (e.getAttribute('aria-label') || e.placeholder || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 36) + ' »';
  const scroller = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p); if (/(auto|scroll)/.test(o.overflowY) && p.scrollHeight > p.clientHeight + 1) return p; } return null; };
  const clipX = e => { for (let p = e.parentElement; p && p !== document.documentElement; p = p.parentElement) { const o = getComputedStyle(p); if (o.overflowX !== 'visible') return p; } return null; };
  const inClosed = e => { for (let q = e.parentElement; q && q !== sec; q = q.parentElement) if (q.tagName === 'DETAILS' && !q.open) { const sm = e.closest('summary'); if (!(sm && sm.parentElement === q)) return true; } return false; };
  const all = [...sec.querySelectorAll('*')].filter(vis).filter(e => !inClosed(e)).filter(e => !e.closest('svg') && !e.closest('canvas') && !e.closest('.hide'));
  const D = document.documentElement;
  if (D.scrollWidth > vw + 1) out.push('PAGE déborde en largeur : ' + D.scrollWidth + ' > ' + vw);
  if (wide && D.scrollHeight > vh + 1) out.push('PAGE défile en hauteur sur grand écran : ' + D.scrollHeight + ' > ' + vh);
  for (const e of all) {
    const r = e.getBoundingClientRect(), tag = e.tagName;
    if ((r.right > vw + 1 || r.left < -1)) { const c = clipX(e); if (!c || c.scrollWidth <= c.clientWidth + 1) out.push('HORS ÉCRAN ' + name(e) + ' [' + Math.round(r.left) + '→' + Math.round(r.right) + ']'); }
    // contenu masqué par un parent à overflow:hidden (grand écran)
    if (wide) { const sc = scroller(e); const sr = sec.getBoundingClientRect(); if (!sc && r.bottom > sr.bottom + 2 && getComputedStyle(sec).overflow === 'hidden' && !e.closest('[hidden]')) out.push('CONTENU MASQUÉ (sous le bas de l\'onglet) ' + name(e)); }
    const cp = clipX(e); if (cp && cp !== sec && getComputedStyle(cp).overflowX === 'hidden') { const pr = cp.getBoundingClientRect(); if (r.right > pr.right + 2 || r.left < pr.left - 2) out.push('COUPÉ PAR SON CADRE ' + name(e) + ' dans ' + name(cp).slice(0, 30)); }
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(tag) && !/checkbox|radio|range|file|hidden|color/.test(e.type)) {
      const cs = getComputedStyle(e), cv = document.createElement('canvas').getContext('2d'); cv.font = cs.font;
      const txt = tag === 'SELECT' ? [...e.options].reduce((a, o) => o.text.length > a.length ? o.text : a, '') : (e.value || e.placeholder || '');
      const need = cv.measureText(txt).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + (tag === 'SELECT' ? 26 : e.type === 'number' ? 22 : 6);
      const pw = e.parentElement ? e.parentElement.clientWidth : 0, fullW = r.width >= pw * 0.9;
      if (txt && need > r.width + 2 && tag !== 'TEXTAREA' && !(tag === 'SELECT' && fullW && txt === [...e.options].reduce((a, o) => o.text.length > a.length ? o.text : a, '') && need < r.width + 120)) out.push('CHAMP TROP ÉTROIT ' + name(e) + ' : ' + Math.round(r.width) + ' px pour « ' + txt.slice(0, 30) + ' » (' + Math.round(need) + ' px)');
      if (r.height < 43) out.push('CHAMP TROP BAS ' + name(e) + ' : ' + Math.round(r.height) + ' px');
      const lab = e.labels && e.labels[0] || e.closest('label') || (e.parentElement && e.parentElement.querySelector(':scope > label')) || (e.previousElementSibling && e.previousElementSibling.tagName === 'LABEL' ? e.previousElementSibling : null);
      if (!lab && !e.getAttribute('aria-label') && !e.placeholder && !e.closest('.row,.r2,.pair')) out.push('CHAMP SANS NOM ' + name(e));
    }
    if (/^(BUTTON|A)$/.test(tag) && !(tag === 'A' && e.closest('.mut,p,li')) && (r.width < 40 || r.height < 40) && !e.closest('#dialDots')) out.push('CIBLE TROP PETITE ' + name(e) + ' : ' + Math.round(r.width) + '×' + Math.round(r.height));
    if (!e.children.length && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible' && e.textContent.trim() && !/INPUT|SELECT|TEXTAREA/.test(tag)) out.push('TEXTE COUPÉ ' + name(e));
    if (getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1 && !/INPUT|SELECT/.test(tag)) out.push('TEXTE TRONQUÉ (…) ' + name(e));
  }
  const inter = all.filter(e => /^(BUTTON|SELECT|TEXTAREA|A)$/.test(e.tagName) || (e.tagName === 'INPUT' && !/checkbox|radio|range|file/.test(e.type)));
  for (let i = 0; i < inter.length; i++) for (let j = i + 1; j < inter.length; j++) {
    const a = inter[i], b = inter[j]; if (a.contains(b) || b.contains(a)) continue;
    const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(), ox = Math.min(x.right, y.right) - Math.max(x.left, y.left), oy = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
    if (ox > 4 && oy > 4 && getComputedStyle(a).position !== 'fixed' && getComputedStyle(b).position !== 'fixed') out.push('SUPERPOSITION ' + name(a) + ' ↔ ' + name(b) + ' (' + Math.round(ox) + '×' + Math.round(oy) + ' px)');
  }
  for (const row of sec.querySelectorAll('.row,.btns,.r2')) { if (!vis(row)) continue; const f = [...row.querySelectorAll(':scope > input,:scope > select,:scope > button,:scope > div > input,:scope > div > select')].filter(vis).filter(e => !/checkbox|radio/.test(e.type)); const rs = f.map(e => e.getBoundingClientRect()); if (rs.length < 2) continue; const same = rs.every(r => Math.abs(r.top - rs[0].top) < 4); if (!same) continue; const hs = [...new Set(rs.map(r => Math.round(r.height)))]; if (hs.length > 1 && Math.max(...hs) - Math.min(...hs) > 3) out.push('RANGÉE MAL ALIGNÉE (hauteurs ' + hs.join('/') + ' px) : ' + name(f[0])); }
  return [...new Set(out)];
};

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); let total = 0;
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  for (const [w, h] of SIZES) for (const theme of THEME ? [THEME] : (w === 390 || w === 1440) ? ['day', 'night'] : ['day']) {
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await c.addInitScript(([cfg, th]) => { localStorage.setItem('cfg', JSON.stringify(cfg)); localStorage.setItem('ackResp', '1'); localStorage.setItem('theme', th); }, [CFG, theme]);
    const p = await c.newPage(); await p.goto(URL); await p.waitForTimeout(2000);
    await p.evaluate(() => { try { document.querySelector('#btnRec').click(); } catch (e) {} }); await p.waitForTimeout(3500);
    await p.evaluate(() => { try { document.querySelector('#btnRec').click(); } catch (e) {} }); await p.waitForTimeout(600);
    await p.evaluate(() => { go('notes'); document.querySelector('#nText').value = 'Ris pris à 14h, vent 22 nœuds'; document.querySelector('#nAdd').click(); }); await p.waitForTimeout(400);
    const steps = [];
    for (const v of ['route', 'wx', 'notes', 'stats', 'help']) {
      if (w < 1000 && v === 'route') steps.push(['route', 'Préparer', "go('route');L2sub('route','prep')"], ['route', 'Résultat', "go('route');L2sub('route','res')"]);
      else if (w < 1000 && v === 'wx') for (const s of ['now', 'tide', 'cur', 'fc']) steps.push(['wx', s, `go('wx');L2sub('wx','${s}')`]);
      else if (v === 'stats') steps.push(['stats', '', "go('stats');STAT.mode='total';STAT.f.demo=true;renderStats()"]);
      else if (v === 'notes') steps.push(['notes', '', "go('notes');noteTab('notes')"], ['notes', 'check-lists', "go('notes');noteTab('chk')"], ['notes', 'entretien', "go('notes');noteTab('mnt')"]);
      else steps.push([v, '', `go('${v}')`]);
    }
    const groups = await p.evaluate(() => [...document.querySelectorAll('#v-set>details.sg')].map(d => d.dataset.g));
    for (const g of groups) steps.push(['set', g, `go('set');L2.select('${g}')`]);
    await p.evaluate(() => { window.L2sub = (v, s) => document.querySelector(v === 'route' ? '#rSub button[data-s=' + s + ']' : '#wSub button[data-s=' + s + ']').click(); });
    for (const [v, sub, fn] of steps) {
      await p.evaluate(fn); await p.waitForTimeout(v === 'wx' ? 1200 : 700);
      if (v === 'wx') await p.waitForTimeout(300);
      if (v === 'set') await p.evaluate(() => { document.querySelectorAll('#v-set>details[open] details').forEach(x => x.open = true); });
      const iss = await p.evaluate(probe), H = await p.evaluate(() => Math.round(document.documentElement.scrollHeight / innerHeight * 100) / 100);
      const key = `${w}×${h} ${theme} · ${v}${sub ? ' › ' + sub : ''}`;
      console.log((iss.length ? '✗ ' : '✓ ') + key + ' (page ' + H + ' écran)'); iss.slice(0, 20).forEach(x => console.log('    - ' + x)); if (iss.length > 20) console.log('    … +' + (iss.length - 20)); total += iss.length;
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${w}x${h}_${theme}_${v}${sub ? '_' + sub : ''}.png`) });
    }
    await c.close();
  }
  await b.close(); console.log('\n' + total + ' défauts relevés');
})().catch(e => { console.error('✗ ' + e.message); process.exit(1); });
