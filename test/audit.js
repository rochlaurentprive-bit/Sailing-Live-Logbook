'use strict';
/* Audit de propreté des écrans : débordements, champs trop étroits, textes coupés, superpositions.
   Usage : node test/audit.js [--shots dossier]   → liste des défauts par écran (code de sortie 0 : c'est un rapport, pas un test bloquant). */
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const URL = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const ARG = n => process.argv.includes('--' + n) ? process.argv[process.argv.indexOf('--' + n) + 1] : null;
const VIEWS = (ARG('views') || 'live,map,trips,route,energy,wx,notes,stats,set,help').split(',');
const ONLY_SIZE = ARG('size');  // ex. 390 ou 1440 : un seul gabarit
const SEED = +(ARG('seed') || 0);   // --seed N : crée N trajets d'essai (liste du Logbook, détail, relecture)
const STATES = {
  trips: [['liste', '(document.querySelector("#tBack")||{click(){}}).click()'], ['détail', 'showTrip(' + JSON.stringify('seed0') + ')']],
  energy: [['direct', 'document.querySelector("[data-es=live]").click()'], ['analyse', 'document.querySelector("[data-es=ana]").click()'], ['passage', 'document.querySelector("[data-es=pas]").click()']],
  map: [['carte', '0'], ['veille mouillage', 'document.querySelector("#mAnc").click()'], ['route', 'document.querySelector("#wpToggle").click()'], ['relecture', 'go("trips"),showTrip("seed0").then(()=>document.querySelector("#tRelire").click())']]
};
async function seedTrips(n) {
  for (let k = 0; k < n; k++) { const t0 = Date.now() - (k + 2) * 86400e3, pts = [], log = [];
    for (let i = 0; i < 120; i++) pts.push({ t: t0 + i * 3e5, lat: 47.4 + i * 0.002 + Math.sin(i / 9) * 0.003, lon: -3.1 + i * 0.003, cog: 120 + i % 40, sog: 4 + Math.sin(i / 7) * 2, hdg: 118 + i % 40, tws: 12 + Math.sin(i / 11) * 5, twa: 70 + i % 30, aws: 14, awa: 50, depth: 8 + i % 25, rpm: i < 20 ? 2200 : null, soc: 90 - i * .1 });
    for (let i = 0; i < 14; i++) log.push({ id: 'l' + k + '_' + i, t: t0 + i * 2400e3, kind: i % 5 === 4 ? 'manual' : 'auto', note: i === 3 ? 'Ris pris, dauphins à tribord, mer formée' : '', sail: i > 4 ? 'Grand-voile + génois' : '', eng: i < 2, d: { lat: 47.4 + i * 0.01, lon: -3.1 + i * 0.015, cog: 120 + i, hdg: 121 + i, sog: 5.2, stw: 5.0, tws: 14, twa: 80, aws: 16, awa: 55, depth: 12, wTemp: 14, airT: 17, baro: 1016, roll: 6, pitch: 2, rpm: i < 2 ? 2200 : 0, twd: 200, trip: i * 3.1 } });
    await db.put('trips', { id: 'seed' + k, name: 'Lorient – Groix aller-retour ' + (k + 1), start: t0, end: t0 + 120 * 3e5, crew: 'Skipper Jean-Baptiste, équipiers Marie et Paul', open: false, auto: false, demo: false, points: pts, log }); }
}
const SIZES = [[390, 844, 'mobile'], [360, 740, 'petit mobile'], [1440, 900, 'Mac'], [1288, 725, 'Mac petit']];

const probe = () => {
  const out = [], vw = innerWidth, sec = document.querySelector('section.on'); if (!sec) return out;
  // visible = affiché, non masqué (details fermé, content-visibility), et non rogné hors de la zone visible d'un ancêtre qui coupe (carrousel, cadre défilant, section)
  const clippedOut = e => { const r = e.getBoundingClientRect(); for (let p = e.parentElement; p && p !== document.documentElement; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue; const pr = p.getBoundingClientRect(); if (r.right <= pr.left + 1 || r.left >= pr.right - 1 || r.bottom <= pr.top + 1 || r.top >= pr.bottom - 1) return true; } return false; };
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (!(r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && e.offsetParent !== null)) return false; if (e.checkVisibility && !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; return !clippedOut(e); };
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + ' « ' + (e.getAttribute('aria-label') || e.placeholder || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40) + ' »';
  const scrollsX = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth + 1) return true; } return false; };
  const all = [...sec.querySelectorAll('*')].filter(vis);
  if (document.documentElement.scrollWidth > vw + 1) out.push('PAGE déborde en largeur : ' + document.documentElement.scrollWidth + ' > ' + vw);
  for (const e of all) {
    const r = e.getBoundingClientRect(), tag = e.tagName;
    if ((r.right > vw + 1 || r.left < -1) && !scrollsX(e) && !e.closest('svg') && !e.closest('canvas')) out.push('HORS ÉCRAN ' + name(e) + ' [' + Math.round(r.left) + '→' + Math.round(r.right) + ']');
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(tag) && !/checkbox|radio|range|file|hidden|color/.test(e.type)) {
      const cs = getComputedStyle(e), cv = document.createElement('canvas').getContext('2d'); cv.font = cs.font;
      const txt = tag === 'SELECT' ? [...e.options].reduce((a, o) => o.text.length > a.length ? o.text : a, '') : (e.value || e.placeholder || '');
      const need = cv.measureText(txt).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + (tag === 'SELECT' ? 26 : e.type === 'number' ? 22 : 6);
      if (txt && tag !== 'TEXTAREA' && need > r.width + 2) out.push('CHAMP TROP ÉTROIT ' + name(e) + ' : ' + Math.round(r.width) + ' px pour « ' + txt.slice(0, 30) + ' » (' + Math.round(need) + ' px nécessaires)');
      if (r.height < 40) out.push('CHAMP TROP BAS ' + name(e) + ' : ' + Math.round(r.height) + ' px');
      const lab = e.labels && e.labels[0] || (e.previousElementSibling && e.previousElementSibling.tagName === 'LABEL' ? e.previousElementSibling : null);
      if (!lab && !e.getAttribute('aria-label') && !e.placeholder && !e.closest('label')) out.push('CHAMP SANS NOM ' + name(e));
    }
    if (/^(BUTTON|A)$/.test(tag) && !e.closest('svg') && (r.width < 40 || r.height < 40) && !e.closest('#dialDots')) out.push('CIBLE TROP PETITE ' + name(e) + ' : ' + Math.round(r.width) + '×' + Math.round(r.height));
    const kids = e.children.length;
    if (!kids && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible' && e.textContent.trim() && !/INPUT|SELECT|TEXTAREA/.test(tag) && !(getComputedStyle(e).textOverflow === 'ellipsis' && (e.title || e.closest('[title]')))) out.push('TEXTE COUPÉ ' + name(e));
    if (/^(BUTTON|LABEL|SPAN|B|DIV)$/.test(tag) && !kids && e.textContent.trim()) { const p = e.parentElement, pr = p.getBoundingClientRect(), po = getComputedStyle(p); if ((r.right > pr.right + 3 || r.bottom > pr.bottom + 3) && po.overflow === 'visible' && !e.closest('svg') && po.position !== 'static' === false && getComputedStyle(e).position === 'static') out.push('DÉPASSE SON CADRE ' + name(e) + ' (parent ' + name(p).slice(0, 40) + ')'); }
  }
  // éléments utiles rognés par un cadre « overflow:hidden » (contenu coupé sans possibilité de défiler)
  for (const e of all) { if (!/^(BUTTON|INPUT|SELECT|TEXTAREA|A|LABEL|H1|H2|H3|B|P|SMALL|TD|TH)$/.test(e.tagName) && !(e.children.length === 0 && e.textContent.trim())) continue; if (e.closest('svg') || e.closest('canvas') || e.closest('.ill')) continue; const r = e.getBoundingClientRect();
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.position === 'fixed') break; if (/auto|scroll/.test(s.overflowX + s.overflowY)) break; if (!/hidden|clip/.test(s.overflowX + s.overflowY)) continue; const pr = p.getBoundingClientRect(); if (/hidden|clip/.test(s.overflowY) && (r.bottom > pr.bottom + 3 || r.top < pr.top - 3) && r.top < pr.bottom && r.bottom > pr.top) { out.push('COUPÉ VERTICALEMENT ' + name(e) + ' par ' + name(p).slice(0, 36)); break; } if (/hidden|clip/.test(s.overflowX) && (r.right > pr.right + 3 || r.left < pr.left - 3) && r.left < pr.right && r.right > pr.left) { out.push('COUPÉ HORIZONTALEMENT ' + name(e) + ' par ' + name(p).slice(0, 36)); break; } } }
  if (vw >= 1000 && document.documentElement.scrollHeight > innerHeight + 1) out.push('PAGE défile en hauteur : ' + document.documentElement.scrollHeight + ' > ' + innerHeight);
  // superpositions entre éléments interactifs ou textes frères de même parent
  const inter = all.filter(e => /^(BUTTON|INPUT|SELECT|TEXTAREA|A|LABEL)$/.test(e.tagName) && !e.closest('svg'));
  for (let i = 0; i < inter.length; i++) for (let j = i + 1; j < inter.length; j++) {
    const a = inter[i], b = inter[j]; if (a.contains(b) || b.contains(a)) continue;
    const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(), ox = Math.min(x.right, y.right) - Math.max(x.left, y.left), oy = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
    if (ox > 4 && oy > 4) { const pa = getComputedStyle(a).position, pb = getComputedStyle(b).position; if (pa === 'fixed' || pb === 'fixed') continue; out.push('SUPERPOSITION ' + name(a) + ' ↔ ' + name(b) + ' (' + Math.round(ox) + '×' + Math.round(oy) + ' px)'); }
  }
  // alignement : champs d'une même rangée (.row) de hauteurs différentes
  for (const row of sec.querySelectorAll('.row')) { if (!vis(row)) continue; const f = [...row.children].flatMap(c => /INPUT|SELECT|BUTTON/.test(c.tagName) ? [c] : [...c.querySelectorAll(':scope > input, :scope > select')]).filter(vis).filter(e => !/checkbox|radio/.test(e.type)); const hs = [...new Set(f.map(e => Math.round(e.getBoundingClientRect().height)))]; if (hs.length > 1 && Math.max(...hs) - Math.min(...hs) > 3) out.push('RANGÉE MAL ALIGNÉE (hauteurs ' + hs.join('/') + ' px) : ' + name(f[0])); }
  return [...new Set(out)];
};

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); let total = 0;
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  for (const [w, h, label] of SIZES.filter(z => !ONLY_SIZE || String(z[0]) === ONLY_SIZE)) for (const theme of (w === 390 || w === 1440) ? ['day', 'night'] : ['day']) {
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
    await c.addInitScript(th => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 5, lang: 'fr', dashProf: 'pres' })); localStorage.setItem('ackResp', '1'); localStorage.setItem('theme', th); }, theme);
    const p = await c.newPage(); await p.goto(URL); await p.waitForTimeout(2500);
    await p.evaluate(() => { try { document.querySelector('#btnRec').click(); } catch (e) {} }); await p.waitForTimeout(600);
    if (SEED) await p.evaluate(seedTrips, SEED);
    for (const v of VIEWS) {
      const groups = v === 'set' ? await p.evaluate(() => [...document.querySelectorAll('#v-set details.sg')].map((d, i) => i)) : (STATES[v] || [null]);
      for (const gi of groups) {
        await p.evaluate(v => { try { go(v); } catch (e) {} }, v); await p.waitForTimeout(700);
        await p.evaluate(() => { try { if (typeof RP !== 'undefined' && RP.st && RP.st.on) RP.close(); } catch (e) {} });
        await p.evaluate(() => { try { for (const q of ['#ancX', '#rwX']) { const e = document.querySelector(q); if (e && e.offsetParent) e.click(); } if (typeof WPE !== 'undefined' && WPE.on) document.querySelector('#wpToggle').click(); } catch (e) {} });
        let gname = '';
        if (v === 'set' && gi != null) { await p.evaluate(i => { document.querySelectorAll('#v-set details').forEach((d, k) => d.open = false); const d = document.querySelectorAll('#v-set details.sg')[i]; d.open = true; d.querySelectorAll('details').forEach(x => x.open = true); d.scrollIntoView(); }, gi); gname = await p.evaluate(i => document.querySelectorAll('#v-set details.sg')[i].querySelector('summary').textContent.trim().slice(0, 40), gi); }
        else if (gi != null) { gname = gi[0]; await p.evaluate(gi[1]).catch(e => console.log('  (état « ' + gi[0] + ' » : ' + e.message.slice(0, 80) + ')')); }
        await p.waitForTimeout(500);
        const iss = await p.evaluate(probe), scr = await p.evaluate(() => Math.round(document.documentElement.scrollHeight / innerHeight * 100) / 100);
        if (theme === 'day' || iss.length) { const key = `${label} ${w}×${h} ${theme} · ${v}${gname ? ' › ' + gname : ''}`; if (iss.length || (scr > 1.02 && theme === 'day')) { console.log('\n== ' + key + ' (hauteur ' + scr + ' écran)'); iss.slice(0, 25).forEach(x => console.log('  - ' + x)); if (iss.length > 25) console.log('  … +' + (iss.length - 25)); total += iss.length; } }
        if (SHOTS && theme === 'day') await p.screenshot({ path: path.join(SHOTS, `${w}_${v}${gname ? '_' + gname.replace(/[^a-z0-9]+/gi, '') : ''}.png`), fullPage: true });
      }
    }
    await c.close();
  }
  await b.close(); console.log('\n' + total + ' défauts relevés');
})().catch(e => { console.error('✗ ' + e.message); process.exit(1); });
