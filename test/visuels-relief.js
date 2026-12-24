'use strict';
/* Test des illustrations en relief des écrans vides (journal, documents). Usage : NODE_PATH=$(npm root -g) node test/visuels-relief.js
   Chrome : /usr/bin/google-chrome. Hors ligne : toute requête non locale est coupée et comptée. */
const { chromium } = require('playwright'), path = require('path');
const URL = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
let ok = 0, ko = 0;
const t = (c, m) => { if (c) ok++; else { ko++; console.log('ECHEC : ' + m); } };
const ALT = { fr: 'Voilier sur la mer' };

async function mk(b, w, h, theme, lang, motion) {
  const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', reducedMotion: motion || 'no-preference' });
  await c.addInitScript(([cfg, th]) => { localStorage.setItem('cfg', JSON.stringify(cfg)); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('theme', th); }, [{ src: 'ydwg', ydHost: '127.0.0.1', ydPort: 9, lang }, theme]);
  const out = [];
  await c.route(u => /^https?:/.test(u.href), r => { out.push(r.request().url()); return r.abort(); });
  const p = await c.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load|net::|WebSocket/.test(m.text())) errs.push(m.text()); });
  await p.goto(URL); await p.waitForTimeout(1200);
  return { c, p, errs, out };
}
const SCR = { journal: ['notes', '#noteList .nempty'], docs: ['docs', '#v-docs .dempty'] };
/* mesure d'une illustration : présence, taille, débordement, ressources externes, dégradés résolus, couleurs, animations */
const measure = (p, sel) => p.evaluate(sel => {
  const box = document.querySelector(sel), s = box && box.querySelector('svg.rvi');
  if (!s) return null;
  const r = s.getBoundingClientRect(), all = [...s.querySelectorAll('*')];
  const refs = (s.outerHTML.match(/url\(#([\w-]+)\)/g) || []).map(x => x.slice(5, -1));
  const cols = [];
  for (const e of all) {
    if (e.closest('defs') && e.tagName !== 'stop') continue;
    const cs = getComputedStyle(e);
    if (e.tagName === 'stop') cols.push(cs.stopColor); else if (!/^(g|defs|.*Gradient)$/.test(e.tagName)) cols.push(cs.fill, cs.stroke);
  }
  const ids = [...document.querySelectorAll('[id^=rv]')].map(e => e.id);
  return {
    w: r.width, h: r.height, left: r.left, right: r.right, n: document.querySelectorAll(sel + ' svg.rvi').length,
    over: document.documentElement.scrollWidth - innerWidth,
    ext: /<image|<filter|<use|href=|url\((?!#)/.test(s.outerHTML),
    missing: refs.filter(i => !s.querySelector('#' + i)), dup: ids.length - new Set(ids).size,
    cols: [...new Set(cols.filter(c => /^rgb/.test(c)))],
    anim: all.filter(e => getComputedStyle(e).animationName !== 'none').length,
    label: s.getAttribute('aria-label'), hidden: s.getAttribute('aria-hidden'), bytes: s.outerHTML.length
  };
}, sel);
/* « rouge » : la composante rouge domine nettement ; le noir et le quasi noir sont admis */
const reddish = c => { const [r, g, b, a] = c.match(/[\d.]+/g).map(Number); return a === 0 || r < 30 && g < 12 && b < 12 || r >= g * 1.6 && r >= b * 1.6; };

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [w, h] of [[360, 740], [390, 844], [1024, 768], [1280, 800]]) for (const theme of ['day', 'night', 'red']) {
    const { c, p, errs, out } = await mk(b, w, h, theme, 'fr');
    for (const [kind, [view, sel]] of Object.entries(SCR)) {
      await p.evaluate(v => go(v), view); await p.waitForTimeout(500);
      const m = await measure(p, sel), at = `${kind} ${w}×${h} ${theme}`;
      t(m && m.n === 1, at + ' : illustration présente, une seule'); if (!m) continue;
      t(m.w >= 150 && m.h >= 120, at + ' : taille lisible ' + Math.round(m.w) + '×' + Math.round(m.h));
      t(m.left >= 0 && m.right <= w + 0.5 && m.over <= 0, at + ' : aucun débordement');
      t(!m.ext && !m.missing.length, at + ' : ni image, ni filtre, ni ressource externe ; dégradés trouvés');
      t(!m.dup, at + ' : identifiants uniques');
      t(m.anim >= 4, at + ' : houle et reflet animés (' + m.anim + ')');
      if (theme === 'red') { const bad = m.cols.filter(x => !reddish(x)); t(!bad.length, at + ' : couleurs hors du rouge ' + bad.join(' ')); }
      if (kind === 'docs') t(m.hidden === 'true', at + ' : décoratif, masqué aux lecteurs d’écran');
      else t(!!m.label, at + ' : description présente');
    }
    t(!errs.length, `${w} ${theme} : erreurs ${errs.join(' | ')}`);
    t(!out.filter(u => /rv|relief|\.svg|\.png|\.jpg/.test(u)).length, `${w} ${theme} : aucune image demandée au réseau`);
    await c.close();
  }
  /* animations coupées quand l'utilisateur les réduit */
  { const { c, p } = await mk(b, 390, 844, 'night', 'fr', 'reduce');
    for (const [kind, [view, sel]] of Object.entries(SCR)) { await p.evaluate(v => go(v), view); await p.waitForTimeout(400); const m = await measure(p, sel); t(m && m.anim === 0, kind + ' : aucune animation avec « réduire les animations »'); }
    await c.close(); }
  /* 5 langues : description traduite, pas de débordement à 360 px */
  for (const lang of ['fr', 'nl', 'en', 'de', 'es']) {
    const { c, p, errs } = await mk(b, 360, 740, 'day', lang);
    await p.evaluate(() => go('notes')); await p.waitForTimeout(600);
    const m = await measure(p, SCR.journal[1]);
    t(m && m.over <= 0 && !errs.length, lang + ' : journal sans débordement ni erreur');
    t(m && (lang === 'fr' ? m.label === ALT.fr : m.label && m.label !== ALT.fr), lang + ' : description traduite (' + (m && m.label) + ')');
    await c.close();
  }
  /* une note ajoutée : l'illustration laisse la place au journal */
  { const { c, p } = await mk(b, 390, 844, 'night', 'fr');
    await p.evaluate(() => go('notes')); await p.waitForTimeout(400);
    await p.evaluate(async () => { await db.put('notes', { id: 'x1', t: Date.now(), type: 'Événement', text: 'essai' }); await renderNotes(); });
    t(await p.$('#noteList svg.rvi') === null, 'journal rempli : plus d’illustration');
    await c.close(); }
  await b.close();
  console.log(`${ok} réussis, ${ko} échecs`); process.exit(ko ? 1 : 0);
})();
