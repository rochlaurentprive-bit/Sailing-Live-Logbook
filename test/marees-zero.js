'use strict';
/* Module MARÉES-ZÉRO, version « estimation seule » : les 25 ports au zéro calculé, aucune fenêtre de passage, aucune valeur d'une
   administration ; valeurs comparées aux prévisions Rijkswaterstaat ; hors couverture, péremption, 5 langues, 390 et 360 px, hors ligne.
   La réactivation (port marqué officiel par simple ajout de données) est éprouvée avec des valeurs FICTIVES injectées par le serveur du test. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const WWW = path.join(__dirname, '..', 'www'), CAP = process.env.CAPTURES || '';
/* hauteurs de référence (m), UTC : écart au niveau moyen 2027 de l'astronomisch getij de Rijkswaterstaat + zéro calculé de l'appli */
const REF = {"vlissingen":[["2026-12-28T06:00:00Z",3.93],["2027-03-09T14:10:00Z",5.08],["2027-06-01T00:00:00Z",3.25],["2027-09-18T19:40:00Z",1.13],["2027-12-30T11:20:00Z",1.81]],"terneuzen":[["2026-12-28T06:00:00Z",4.51],["2027-03-09T14:10:00Z",5.52],["2027-06-01T00:00:00Z",3.77],["2027-09-18T19:40:00Z",1.63],["2027-12-30T11:20:00Z",1.74]],"hansweert":[["2026-12-28T06:00:00Z",5.11],["2027-03-09T14:10:00Z",5.59],["2027-06-01T00:00:00Z",4.32],["2027-09-18T19:40:00Z",2.12],["2027-12-30T11:20:00Z",1.63]],"rilland.bath":[["2026-12-28T06:00:00Z",5.8],["2027-03-09T14:10:00Z",5.46],["2027-06-01T00:00:00Z",4.99],["2027-09-18T19:40:00Z",2.77],["2027-12-30T11:20:00Z",1.43]],"cadzand.2":[["2026-12-28T06:00:00Z",3.42],["2027-03-09T14:10:00Z",4.72],["2027-06-01T00:00:00Z",2.87],["2027-09-18T19:40:00Z",0.84],["2027-12-30T11:20:00Z",1.95]],"hoekvanholland":[["2026-12-28T06:00:00Z",1.9],["2027-03-09T14:10:00Z",2.26],["2027-06-01T00:00:00Z",1.52],["2027-09-18T19:40:00Z",0.41],["2027-12-30T11:20:00Z",0.37]],"harlingen.waddenzee":[["2026-12-28T06:00:00Z",0.61],["2027-03-09T14:10:00Z",1.02],["2027-06-01T00:00:00Z",0.45],["2027-09-18T19:40:00Z",1.82],["2027-12-30T11:20:00Z",2.14]]};
const HTML = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const BLOC = HTML.slice(HTML.indexOf('/* ---------- MARÉES-ZÉRO'), HTML.indexOf('/* ---------- fin MARÉES-ZÉRO'));
/* valeurs d'essai inventées pour le test seulement : Vlissingen marqué officiel, marge 0,40 m */
const essai = () => { const h = HTML.replace(/(\["vlissingen","Vlissingen",[\d.]+,[\d.]+,\d+,)0,0,/, '$11,40,').replace('"creditZero":""', '"creditZero":"Source d’essai"'); assert(h !== HTML); return h; };
(async () => {
  const srv = http.createServer((q, r) => { if (q.url === '/essai.html') { r.setHeader('content-type', 'text/html'); return r.end(essai()); } const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (place, extra, w, h, page) => {
    const c = await browser.newContext({ viewport: { width: w || 390, height: h || 844 }, serviceWorkers: 'block', timezoneId: 'Europe/Brussels' });
    await c.route(u => !u.href.startsWith(U), r => r.abort());
    await c.addInitScript(([cfg, wxv]) => { if (!sessionStorage.getItem('pret')) { localStorage.setItem('cfg', cfg); localStorage.setItem('wxv', wxv); sessionStorage.setItem('pret', '1'); } localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); },
      [JSON.stringify(Object.assign({ src: 'signalk', host: '127.0.0.1:9', lang: 'fr', draft: 1.8 }, extra || {})), JSON.stringify({ mode: 'else', place })]);
    const p = await c.newPage(); p.ctx = c; p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load|WebSocket/.test(m.text())) p.errs.push(m.text()); });
    await p.goto(U + (page || '')); await pause(1500); await p.evaluate(() => go('wx')); await pause(1200);
    await p.evaluate(() => { const b = document.querySelector('#wSub [data-s=tide]'); if (b && b.offsetParent) b.click(); }); await pause(400);
    return p;
  };
  const texte = p => p.evaluate(() => (document.querySelector('#tideBox>.card, #tideBox .card') || {}).innerText || '');
  const large = p => p.evaluate(() => { const b = document.getElementById('tideBox').getBoundingClientRect(); const dehors = [...document.querySelectorAll('#tideBox *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('svg'); }).length; return { doc: document.documentElement.scrollWidth, vue: innerWidth, dehors, box: b.width }; });
  const saisir = async (p, id, v) => { await p.fill('#' + id, String(v)); await p.dispatchEvent('#' + id, 'change'); await pause(200); };
  const VLI = { name: 'Vlissingen', lat: 51.442, lon: 3.600 }, HVH = { name: 'Hoek van Holland', lat: 51.977, lon: 4.120 };

  console.log('Valeurs et références officielles');
  let P = await mk(VLI);
  const ecarts = await P.evaluate(REF => { const o = []; for (const [port, l] of Object.entries(REF)) for (const [d, h] of l) o.push([port, d, MZERO.hauteur(port, Date.parse(d)) - h, MZERO.ports().find(x => x.id === port)]); return o; }, REF);
  for (const [port, d, e, s] of ecarts) assert(Math.abs(e) <= s.trop / 100 + 0.02, port + ' ' + d + ' écart ' + e.toFixed(2));
  const abs = ecarts.map(x => Math.abs(x[2])); ok(ecarts.length + ' valeurs comparées : écart moyen ' + (abs.reduce((a, b) => a + b) / abs.length * 100).toFixed(1) + ' cm, maximum ' + (Math.max(...abs) * 100).toFixed(1) + ' cm');
  const ports = await P.evaluate(() => MZERO.ports());
  assert.strictEqual(ports.length, 25); assert(ports.every(x => !x.officiel && x.marge === 0)); ok('les 25 ports néerlandais présents, tous au zéro calculé, aucun avec fenêtre');
  assert(!ports.some(x => /zeebrugge|oostende|nieuwpoort|blankenberge|antwerpen|wintam|prosper/.test(x.id))); assert(BLOC.length > 1000 && !/Vlaamse|MDK|NLLAT|Waterbouwkundig/.test(BLOC) && BLOC.includes('"creditZero":""')); ok('aucune station belge, aucune valeur ni mention MDK ou NLLAT dans le bloc');
  assert(await P.evaluate(() => MZERO.ports().every(x => { try { MZERO.fenetre(x.id, NOW(), 0, 1, 0); return false; } catch (e) { return /non confirmé/.test(e.message); } }))); ok('fenêtre refusée par le calcul pour les 25 ports');

  console.log('Carte Marée à Vlissingen (hors ligne, sans aucun réseau)');
  let t = await texte(P);
  assert(/Zéro calculé \(estimation\)/.test(t) && /Niveau moyen/.test(t) && /Vlissingen/.test(t) && /Pleine mer/.test(t) && /Basse mer/.test(t)); assert(await P.evaluate(() => !!document.querySelector('#mzBox svg') && document.querySelectorAll('#mzBox .mzEx').length >= 6)); ok('choix de référence, courbe 48 h, pleines et basses mers, sans Internet');
  assert(/ESTIMATION/.test(t) && /calculé par NOROHE/.test(t) && /ni l’annuaire officiel des marées ni la carte à jour/.test(t) && /plusieurs dizaines de centimètres/.test(t)); assert(/trop d’eau : jusqu’à \d+ cm/.test(t) && /jusqu’à environ 25 cm/.test(t) && /prévisions 2027/.test(t) && /Bron: Rijkswaterstaat/.test(t) && /CC0/.test(t) && !/Vlaamse/.test(t)); ok('estimation, zéro calculé, trop d’eau avec son ordre de grandeur, pas un annuaire, attribution');
  assert(/Pas de fenêtre de passage/.test(t) && await P.evaluate(() => !document.querySelector('#mzSonde, #mzTirant, #mzPied, #mzCreneaux, #mzResume, .mzSeuil'))); ok('aucune saisie de seuil ni créneau à l’écran');
  assert((await large(P)).dehors === 0 && (await large(P)).doc <= 390); ok('390 px : aucun débordement');
  assert(await P.evaluate(() => [...document.querySelectorAll('#mzRef button')].every(e => e.getBoundingClientRect().height >= 43.5))); ok('cibles tactiles de 44 px');
  if (CAP) { await P.evaluate(() => scrollTo(0, 0)); await P.screenshot({ path: CAP + '/apres-390.png', fullPage: true }); }
  await P.click('#mzRef [data-r=msl]'); await pause(300);
  t = await texte(P); assert(await P.evaluate(() => !document.getElementById('mzBox') && cfg.mzRef === 'msl')); assert(/MSL|niveau moyen/i.test(t)); ok('« Niveau moyen » : l’affichage d’origine revient, choix mémorisé');
  await P.click('#mzRef [data-r=zero]'); await pause(300); assert(await P.evaluate(() => !!document.getElementById('mzBox')));
  await P.ctx.newCDPSession(P).then(s => s.send('Emulation.setCPUThrottlingRate', { rate: 6 }));
  const ms = await P.evaluate(() => { const l = []; for (let i = 0; i < 5; i++) { const a = performance.now(); renderWx(); l.push(performance.now() - a); } return { rendu: l.sort((x, y) => x - y)[2] }; });
  assert(ms.rendu < 700, JSON.stringify(ms)); ok('processeur bridé 6 fois : onglet Météo entier redessiné en ' + ms.rendu.toFixed(0) + ' ms');
  assert.deepStrictEqual(P.errs, []); ok('aucune erreur console'); await P.ctx.close();

  console.log('5 langues, 360 px');
  const MOTS = { fr: 'Zéro calculé (estimation)', nl: 'Berekend nulvlak', en: 'Computed datum', de: 'Berechnetes Null', es: 'Cero calculado' };
  for (const [lang, mot] of Object.entries(MOTS)) {
    P = await mk(VLI, { lang, mzPied: 0.5 }, 360, 780);
    t = await texte(P); assert(t.includes(mot) && /25 cm/.test(t), lang + ' ' + mot);
    if (lang !== 'fr') assert(!/(annuaire|Saisis|Pleine mer|Basse mer|Tirant|Le calcul|Créneaux|maintenant)/.test(await P.evaluate(() => document.getElementById('mzBox').innerText)), lang + ' : reste du français');
    const l = await large(P); assert(l.dehors === 0 && l.doc <= 360, lang + ' ' + JSON.stringify(l)); assert.deepStrictEqual(P.errs, []);
    if (CAP && lang === 'nl') await P.screenshot({ path: CAP + '/apres-360-nl.png', fullPage: true });
    ok(lang + ' : textes traduits, 360 px sans débordement'); await P.ctx.close();
  }

  console.log('Hoek van Holland');
  P = await mk(HVH);
  const h = await P.evaluate(() => [...document.querySelectorAll('#mzBox .mzEx')].map(e => [e.children[0].textContent, parseFloat(e.children[2].textContent.replace(',', '.'))]));
  assert(h.length >= 6 && h.length <= 9 && h.every((x, i) => !i || (x[0] !== h[i - 1][0] && Math.abs(x[1] - h[i - 1][1]) >= 0.3)), JSON.stringify(h)); ok('double basse mer de Hoek van Holland : pas de fausses marées dans la liste');
  if (CAP) await P.screenshot({ path: CAP + '/estimation-390.png', fullPage: true });
  assert.deepStrictEqual(P.errs, []); await P.ctx.close();

  console.log('Péremption');
  P = await mk(VLI);
  await P.evaluate(() => { CLK.v = Date.UTC(2029, 5, 1); CLK.base = Date.now(); renderWx(); }); await pause(500); t = await texte(P);
  assert(/Constantes périmées/.test(t)); ok('au-delà de 2028 : le dit');
  assert.deepStrictEqual(P.errs, []); await P.ctx.close();

  console.log('Réactivation par ajout de données (valeurs fictives)');
  P = await mk(VLI, { mzPied: 0.5 }, 390, 844, 'essai.html'); await saisir(P, 'mzSonde', 0.4); t = await texte(P);
  const r = await P.evaluate(() => ({ t: (document.getElementById('mzCalc') || {}).innerText || '', f: MZERO.fenetre('vlissingen', NOW(), 0.4, 1.8, 0.5), n: document.querySelectorAll('#mzBox .mzCr').length }));
  assert(Math.abs(r.f.seuil - 2.3) < 1e-9 && /2,30 m/.test(r.t) && r.n === r.f.creneaux.length && r.n >= 3 && /Source d’essai/.test(t)); ok('un port marqué officiel dans les données rallume la fenêtre, les créneaux, le détail et l’attribution');
  assert(await P.evaluate(() => { try { MZERO.fenetre('vlissingen', Date.UTC(2029, 5, 1), 0, 1, 0); return false; } catch (e) { return /périmées/.test(e.message); } })); ok('même rallumée, refusée une fois les constantes périmées');
  assert.deepStrictEqual(P.errs, []); await P.ctx.close();

  console.log('Hors couverture');
  let q;
  for (const place of [{ name: 'Brest', lat: 48.38, lon: -4.49 }, { name: 'Zeebrugge', lat: 51.346, lon: 3.200 }, { name: 'Amsterdam', lat: 52.37, lon: 4.90 }]) {
    P = await mk(place); q = await P.evaluate(() => ({ p: MZERO.proche(wxPlace()), seg: !!document.getElementById('mzRef'), box: !!document.getElementById('mzBox'), t: (document.getElementById('mzAilleurs') || {}).textContent || '' }));
    assert(q.p === null && !q.seg && !q.box && /Zéro des cartes non disponible ici/.test(q.t)); assert.deepStrictEqual(P.errs, []); ok(place.name + ' : affichage d’origine + phrase d’explication'); await P.ctx.close();
  }

  console.log('Bureau 1280 px');
  P = await mk(VLI, {}, 1280, 800);
  assert(await P.evaluate(() => !!document.querySelector('#mzBox svg') && document.documentElement.scrollWidth <= 1280));
  if (CAP) { await P.screenshot({ path: CAP + '/apres-1280.png' }); }
  assert.deepStrictEqual(P.errs, []); ok('tablette / bureau : carte affichée sans débordement'); await P.ctx.close();
  console.log(n + ' vérifications réussies'); await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
