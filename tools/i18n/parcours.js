'use strict';
/* Parcours des écrans de l'appli pour les outils et les tests de langues.
   Sert l'appli en local (aucune requête externe), démarre en mode démo avec une horloge figée et un hasard à graine fixe,
   visite les écrans principaux et relève tous les textes : nœuds de texte, attributs traduits, textes dessinés sur canvas.
   Utilisé par instantane.js (comparaison avant / après des langues existantes) et par test/langues.js. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');

const serve = www => new Promise(res => {
  const srv = http.createServer((q, r) => {
    const f = path.join(www, q.url === '/' ? 'index.html' : q.url.split('?')[0]);
    if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
    r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/plain'); fs.createReadStream(f).pipe(r);
  });
  srv.listen(0, '127.0.0.1', () => res({ srv, url: 'http://127.0.0.1:' + srv.address().port + '/' }));
});
const launch = () => chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

/* Script injecté avant l'appli : hasard à graine fixe, relevé des textes dessinés sur canvas. */
const INIT = `(()=>{let s=20261225;Math.random=()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  window.__CV=new Set();for(const f of['fillText','strokeText']){const o=CanvasRenderingContext2D.prototype[f];CanvasRenderingContext2D.prototype[f]=function(t,...a){try{if(window.__CVON&&typeof t==='string'&&/\\p{L}{2}/u.test(t))window.__CV.add(t)}catch(e){}return o.call(this,t,...a)}}})();`;

async function ouvrir(browser, url, lang, o = {}) {
  const c = await browser.newContext({ viewport: { width: o.width || 390, height: o.height || 844 }, serviceWorkers: 'block', locale: o.locale || 'fr-FR' });
  await c.route('**/*', r => r.request().url().startsWith(url) ? r.continue() : r.abort());
  const cfg = Object.assign({ src: 'demo', demoSpeed: 20 }, lang ? { lang } : {}, o.cfg || {});
  await c.addInitScript(INIT);
  if (!o.vierge) await c.addInitScript(`if(!localStorage.getItem('cfg')){localStorage.setItem('cfg',${JSON.stringify(JSON.stringify(cfg))});localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1')}`);
  const P = await c.newPage(); P.errs = [];
  P.on('pageerror', e => P.errs.push(String(e.message || e)));
  P.on('console', m => { if (m.type() === 'error' && !/net::ERR_|Failed to load resource|navigator\.vibrate/.test(m.text())) P.errs.push('console : ' + m.text()); });
  if (o.horloge !== false) await P.clock.install({ time: new Date('2026-06-15T10:00:00Z') });
  await P.goto(url);
  P.attendre = async ms => { if (o.horloge !== false) await P.clock.runFor(ms); else await P.waitForTimeout(ms); };
  await P.attendre(1500);
  return P;
}

/* Relevé des textes sous une racine : nœuds de texte, attributs traduits, options. Fonction exécutée dans la page. */
const RELEVE = sel => {
  try { I18N.sync && I18N.sync(); } catch (e) {}   // la traduction du DOM est différée d'une image : on la force avant de lire
  const out = [], seen = new Set(), ATTR = ['placeholder', 'title', 'aria-label', 'alt'];
  const add = (k, s) => { s = String(s).replace(/\s+/g, ' ').trim(); if (!s || !/\p{L}/u.test(s)) return; const key = k + '\u0001' + s; if (seen.has(key)) return; seen.add(key); out.push([k, s]); };
  for (const root of document.querySelectorAll(sel)) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT); let n = root;
    do {
      if (n.nodeType === 3) { const p = n.parentElement; if (p && !/^(SCRIPT|STYLE)$/.test(p.tagName)) add(p.closest('[data-notr]') ? 'n' : 't', n.data); }
      else if (n.nodeType === 1) for (const a of ATTR) if (n.hasAttribute(a)) add(n.closest('[data-notr]') ? 'n' : 'a', n.getAttribute(a));
    } while ((n = w.nextNode()));
  }
  return out;
};

/* Étapes du parcours : [nom, action dans la page (chaîne), sélecteur relevé, attente ms]. Les étapes « liste » déroulent toutes les fiches. */
const VUES = ['live', 'map', 'trips', 'energy', 'route', 'wx', 'notes', 'stats', 'boards', 'climat', 'radar', 'pilot', 'docs', 'formal', 'sugg'];
async function parcours(P, o = {}) {
  const R = {}, pas = async (nom, js, sel, ms) => {
    try { if (js) await P.evaluate(js); } catch (e) { R[nom] = [['!', 'ERREUR ' + String(e.message).split('\n')[0]]]; return; }
    await P.attendre(ms || 350);
    R[nom] = await P.evaluate(RELEVE, sel || 'body');
    if (o.apres) await o.apres(nom, P);
  };
  await P.evaluate(() => { window.__CVON = true; });
  await pas('demarrage', '', 'body', 300);
  for (const v of VUES) await pas('vue:' + v, `go(${JSON.stringify(v)})`, '#v-' + v + ',.modal:not(.hide)', 500);
  await pas('reglages', `go('set');document.querySelectorAll('#v-set details').forEach(d=>d.open=true)`, '#v-set', 700);
  await pas('aide:fonctions', `openHelp('help');document.querySelectorAll('#helpBody details').forEach(d=>d.open=true)`, '#v-help', 500);
  await pas('aide:responsable', `openHelp('resp');document.querySelectorAll('#helpBody details').forEach(d=>d.open=true)`, '#v-help', 500);
  const subs = await P.evaluate(() => HELP_SUBS.map(x => x[0]));
  for (const s of subs) {
    await pas('pense-bete:' + s, `openHelp('ref',${JSON.stringify(s)})`, '#v-help', 500);
    if (o.court && !['mob', 'nav', 'snd', 'light'].includes(s)) continue;
    const ids = await P.evaluate(() => [...document.querySelectorAll('#helpBody .pbf[data-id]')].map(e => e.dataset.id));
    for (const id of (o.court ? ids.slice(0, 3) : ids)) {
      await pas('fiche:' + id, `pbShow([...document.querySelectorAll('#helpBody .pbf[data-id]')].find(e=>e.dataset.id===${JSON.stringify(id)}))`, '.pb.open,.pb.one', 250);
      await P.evaluate(() => pbClose());
    }
  }
  await pas('mob', `document.getElementById('mobBtn')&&typeof mobShow==='function'&&mobShow()`, 'body', 400);
  await P.evaluate(() => { try { typeof mobHide === 'function' && mobHide(); } catch (e) {} });
  for (const t of ['mayday', 'panpan', 'securite', 'routine']) await pas('vhf:' + t, `VHF.open(${JSON.stringify(t)})`, '#v-vhf', 400);
  const mn = await P.evaluate(() => MNV.M.map(m => m.id));
  for (const id of (o.court ? mn.filter((x, i) => i % 12 === 0) : mn)) await pas('manoeuvre:' + id, `MNV.open(${JSON.stringify(id)})`, '#v-mnv', 250);
  await pas('manoeuvres', `go('mnv')`, '#v-mnv', 400);
  await pas('panneaux', `go('energy');EN.sub='pan';PNX.UI.det=true;PNX.UI.ouvert.mes=true;renderEnergy()`, '#v-energy', 700);
  await pas('nav-carte', `go('map');NAVMAP.open(true)`, '#v-map', 600);
  await pas('fin', `go('live')`, 'body', 400);
  R.canvas = (await P.evaluate(() => [...window.__CV])).map(s => ['c', s.replace(/\s+/g, ' ').trim()]);
  return R;
}

module.exports = { serve, launch, ouvrir, parcours, RELEVE, VUES };
