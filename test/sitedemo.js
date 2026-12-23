'use strict';
/* « Mode démo du site » (demo.norohe.com) : inactif partout ailleurs ; en démo : source forcée, langue par l'adresse,
   carte hors ligne bloquée, liaison postMessage à liste fermée avec la seule page parente autorisée. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const WWW = path.join(__dirname, '..', 'www');
const PARENT = src => `<!doctype html><meta charset="utf-8"><iframe id="f" style="width:420px;height:800px" src="${src}"></iframe><script>window.got=[];addEventListener('message',e=>got.push([e.origin,e.data]))</script>`;
const serve = (host) => new Promise(res => {
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/parent.html') { r.setHeader('Content-Type', 'text/html'); return r.end(PARENT(u.searchParams.get('src'))); }
    const f = path.join(WWW, u.pathname === '/' ? 'index.html' : u.pathname);
    if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
    r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/plain'); r.end(fs.readFileSync(f));
  });
  srv.listen(0, host, () => res({ srv, url: `http://${host}:${srv.address().port}/` }));
});

(async () => {
  const A = await serve('127.0.0.1'), B = await serve('127.0.0.1'), C = await serve('127.0.0.2');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [], outside = [];
  const mk = async (cfg, extra) => {
    const c = await browser.newContext({ viewport: { width: 900, height: 860 }, serviceWorkers: 'block' });
    await c.route(u => u.protocol === 'https:' && u.hostname !== 'demo.norohe.com', r => { outside.push(r.request().url()); r.abort(); });
    if (cfg) await c.addInitScript(x => { if (!sessionStorage.getItem('t')) { localStorage.setItem('cfg', x); localStorage.setItem('ackResp', '1'); sessionStorage.setItem('t', '1'); } }, JSON.stringify(cfg));
    if (extra) await c.addInitScript(extra);
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); return p;
  };
  const state = p => p.evaluate(() => ({ demo: window.SITE_DEMO, src: cfg.src, lang: I18N.lang, off: document.querySelector('#sSrc').disabled }));

  console.log('Inactif par défaut');
  let P = await mk({ src: 'signalk', host: '127.0.0.1:9', lang: 'fr' }); await P.goto(A.url + '?lang=de'); await pause(1500);
  assert.deepStrictEqual(await state(P), { demo: false, src: 'signalk', lang: 'fr', off: false }); ok('sans paramètre : rien ne change (source, langue, réglage)');
  await P.evaluate(() => go('map')); await pause(600); await P.evaluate(() => document.querySelector('#mOff').click()); await pause(400);
  assert(await P.evaluate(() => !document.querySelector('#offGo').disabled && !document.querySelector('#offDepth').disabled && !document.querySelector('#offWarn').textContent)); ok('sans paramètre : la carte hors ligne reste disponible');
  P = await mk({ src: 'signalk', host: '127.0.0.1:9', lang: 'fr' }); await P.goto(C.url + '?sitedemo=1&lang=de'); await pause(1200);
  assert.strictEqual((await state(P)).demo, false); ok('autre hôte : ?sitedemo=1 sans effet');
  P = await mk({ src: 'demo', lang: 'fr' }, 'window.Capacitor={isNativePlatform:()=>false,Plugins:{}}'); await P.goto(A.url + '?sitedemo=1'); await pause(1200);
  assert.strictEqual(await P.evaluate(() => window.SITE_DEMO), false); ok('appli Android (Capacitor) : jamais activé');

  console.log('Mode démo du site');
  P = await mk({ src: 'ydwg', lang: 'fr' }); await P.goto(A.url + '?sitedemo=1&lang=nl'); await pause(2000);
  assert.deepStrictEqual(await state(P), { demo: true, src: 'demo', lang: 'nl', off: true }); ok('source forcée sur la démo, langue prise dans l’adresse, réglage de source désactivé');
  assert(/demo op de website/.test(await P.evaluate(() => document.querySelector('#sSrcDemo').textContent))); ok('explication traduite');
  await P.evaluate(() => { cfg.src = 'ydwg'; startSource(); }); assert.strictEqual(await P.evaluate(() => cfg.src), 'demo'); ok('la source ne peut pas être changée');
  const before = outside.length;
  await P.evaluate(() => go('map')); await pause(800);
  await P.evaluate(() => document.querySelector('#mOff').click()); await pause(500);
  const off = await P.evaluate(() => ({ dis: document.querySelector('#offGo').disabled, dep: document.querySelector('#offDepth').disabled, warn: document.querySelector('#offWarn').textContent }));
  assert(off.dis && off.dep && /uitgeschakeld/.test(off.warn), JSON.stringify(off)); ok('carte hors ligne : bouton inactif et phrase traduite');
  const r = await P.evaluate(async () => { let asked = 0; const F = window.fetch; window.fetch = (...a) => { asked++; return F(...a); }; await offGo(); window.fetch = F; return { asked, keys: (await (await caches.open('tiles-v1')).keys()).length, busy: OFF.busy }; });
  assert.deepStrictEqual(r, { asked: 0, keys: 0, busy: false }); ok('appel direct de la fonction de téléchargement : aucune tuile demandée');

  console.log('Liaison avec la page parente');
  const app = encodeURIComponent('/?sitedemo=1&lang=en');
  P = await mk(null); await P.goto(A.url + 'parent.html?src=' + app);
  await P.waitForFunction(() => got.length === 1, null, { timeout: 15000 });
  assert.deepStrictEqual(await P.evaluate(() => got[0]), [A.url.slice(0, -1), { norohe: 1, evt: 'ready' }]); ok('« prêt » envoyé à la page parente');
  let F = P.frames()[1];
  const send = async m => { await P.evaluate(m => document.getElementById('f').contentWindow.postMessage(m, location.origin), m); await pause(500); };
  const on = () => F.evaluate(() => document.querySelector('section.on').id);
  await send({ norohe: 1, cmd: 'go', tab: 'map' }); assert.strictEqual(await on(), 'v-map');
  await send({ norohe: 1, cmd: 'go', tab: 'energy' }); assert.strictEqual(await on(), 'v-energy'); ok('go : change d’onglet');
  await send({ norohe: 1, cmd: 'go', tab: 'anchor' }); assert.strictEqual(await on(), 'v-map'); ok('go : assistant de mouillage');
  for (const m of [{ norohe: 1, cmd: 'go', tab: 'set' }, { norohe: 1, cmd: 'go', tab: '<img>' }, { cmd: 'go', tab: 'live' }, { norohe: 1, cmd: 'eval', code: 'window.X=1' }, { norohe: 1, cmd: 'lang', lang: '__proto__' }, 'go', null]) await send(m);
  assert.strictEqual(await on(), 'v-map'); assert.strictEqual(await F.evaluate(() => window.X), undefined); assert.strictEqual(await F.evaluate(() => I18N.lang), 'en'); ok('onglet hors liste, commande inconnue, langue inconnue : ignorés');
  await F.evaluate(() => postMessage({ norohe: 1, cmd: 'go', tab: 'live' }, location.origin)); await pause(400); assert.strictEqual(await on(), 'v-map'); ok('message qui ne vient pas de la page parente : ignoré');
  await send({ norohe: 1, cmd: 'lang', lang: 'de' }); assert.strictEqual(await F.evaluate(() => I18N.lang), 'de'); ok('lang : change la langue');
  await F.evaluate(async () => { localStorage.setItem('wp', '[1]'); await db.put('notes', { id: 'x1', text: 'essai', ts: 1 }); });
  await send({ norohe: 1, cmd: 'reset' });
  await P.waitForFunction(() => got.length === 2, null, { timeout: 15000 }); F = P.frames()[1]; await pause(600);
  const after = await F.evaluate(async () => ({ wp: localStorage.getItem('wp') === '[1]', note: (await db.all('notes')).some(x => x.id === 'x1'), ack: localStorage.getItem('ackResp'), lang: I18N.lang }));
  assert.deepStrictEqual(after, { wp: false, note: false, ack: null, lang: 'de' }); ok('reset : données de l’appli effacées, rechargée, de nouveau prête, même langue');

  console.log('Autre origine');
  P = await mk({ src: 'demo', lang: 'en' }); await P.goto(B.url + 'parent.html?src=' + encodeURIComponent(A.url + '?sitedemo=1&lang=en')); await pause(3500);
  F = P.frames()[1]; assert.strictEqual(await P.evaluate(() => got.length), 0); ok('aucun « prêt » pour une origine non autorisée');
  await P.evaluate(() => document.getElementById('f').contentWindow.postMessage({ norohe: 1, cmd: 'go', tab: 'map' }, '*')); await pause(600);
  assert.strictEqual(await F.evaluate(() => document.querySelector('section.on').id), 'v-live'); ok('commande d’une autre origine : refusée');

  console.log('Vrai nom d’hôte (simulé)');
  P = await mk({ src: 'ydwg', lang: 'fr' }); await P.context().route('https://demo.norohe.com/**', r => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(path.join(WWW, 'index.html')) }));
  await P.goto('https://demo.norohe.com/app/?lang=es'); await pause(2000);
  assert.deepStrictEqual(await state(P), { demo: true, src: 'demo', lang: 'es', off: true }); ok('demo.norohe.com : activé sans paramètre');

  assert.deepStrictEqual(errs, []); ok('aucune erreur JavaScript');
  await browser.close(); [A, B, C].forEach(x => x.srv.close()); console.log('OK sitedemo (' + n + ')');
})().catch(e => { console.error(e); process.exit(1); });
