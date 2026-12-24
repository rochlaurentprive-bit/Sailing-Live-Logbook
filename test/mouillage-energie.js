'use strict';
/* Mouillage sur plusieurs jours (Énergie › Passage) : simulation de la charge, rien d'inventé sans données, saisie manuelle hors ligne, prévision déjà récupérée par
   l'appli, historique au mouillage, conseil de recharge, mode traversée intact, 5 langues, 390 et 360 px, aucune erreur JavaScript.
   Captures dans $SHOTS (défaut /tmp/mouillage-energie/shots). */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'), OUT = process.env.SHOTS || '/tmp/mouillage-energie/shots'; fs.mkdirSync(OUT, { recursive: true });
const pause = ms => new Promise(r => setTimeout(r, ms)); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const near = (a, b, e, m) => assert(Math.abs(a - b) <= e, (m || '') + ' ' + a + ' ≠ ' + b);
const RAW = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const KEYS = RAW.slice(RAW.indexOf('@@PANNEAUX-RAW-START\n') + 21, RAW.indexOf('@@PANNEAUX-RAW-END')).trim().split('\n').map(l => l.split('|'));
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'); r.end(fs.readFileSync(f)) });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const mk = async (cfg, vp) => { const c = await b.newContext({ viewport: vp || { width: 390, height: 844 }, serviceWorkers: 'block' });
    await c.clock.install({ time: new Date('2026-06-18T13:10:00Z') }); await c.clock.resume();
    await c.addInitScript('localStorage.getItem("cfg")||localStorage.setItem("cfg",' + JSON.stringify(JSON.stringify(cfg)) + ');localStorage.setItem("ackResp","1");localStorage.setItem("piInit","1");');
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.route('**/*', r => r.request().url().startsWith(U) ? r.continue() : r.abort()); await p.goto(U); await pause(1800); return p; };
  const open = async p => { await p.evaluate(() => { go('energy'); EN.sub = 'pas'; renderEnergy() }); await pause(900) };
  const demo = { src: 'demo', lang: 'fr', demoSpeed: 1 }, real = { src: 'signalk', host: '127.0.0.1:9', lang: 'fr' };
  const txt = p => p.evaluate(() => $('#enBox').innerText);
  const fill = async (p, id, v) => { await p.fill(`#enBox [data-mou="${id}"]`, String(v)); await p.dispatchEvent(`#enBox [data-mou="${id}"]`, 'change'); await pause(350) };
  const overflow = p => p.evaluate(() => ({ doc: document.documentElement.scrollWidth - innerWidth, out: [...document.querySelectorAll('#enBox *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) }).slice(0, 4).map(e => e.tagName + '.' + e.getAttribute('class')) }));

  console.log('Simulation');
  let P = await mk(real);
  const s = await P.evaluate(() => { const o = { soc: 80, capWh: 2560, cons: 64, thr: 50, t0: 0, sol: Array(48).fill(0) }, a = MOU.simulate(o), c = MOU.simulate({ ...o, sol: Array(48).fill(64) }), d = MOU.simulate(o, { t: 10 * 3600e3, h: 2, w: 512 }), f = MOU.simulate({ ...o, soc: 100, sol: Array(48).fill(500) });
    return { a: [a.end, a.min, a.cross / 3600e3], c: [c.end, c.cross], d: [d.tr[10], d.tr[12], d.end], f: f.end } });
  near(s.a[0], -0 + 0, 100); near(s.a[2], 12, 0.01); near(s.a[1], 0, 0.01, 'vide'); ok('sans soleil, 64 W sur 2560 Wh : 2,5 % par heure, seuil de 50 % franchi à 12 h, jamais sous 0 %');
  assert.deepStrictEqual(s.c, [80, null]); assert.strictEqual(s.f, 100); ok('production égale à la consommation : charge stable ; jamais au-dessus de 100 %');
  near(s.d[1] - s.d[0], (512 - 64) * 2 / 2560 * 100, 0.01); ok('recharge au moteur ajoutée à l’heure prévue');

  console.log('Mode réel sans données : rien d’inventé');
  await open(P); assert(/Mon passage/.test(await txt(P))); ok('le mode « Traversée » reste l’écran par défaut');
  await P.click('[data-mou-mode=mou]'); await pause(800);
  let t = await txt(P); assert(/Il manque : la charge actuelle, la consommation moyenne, la capacité des batteries/.test(t) && !/Batteries à \d/.test(t)); ok('sans mesure ni saisie : ce qui manque est dit, aucun verdict');
  await fill(P, 'soc', 80); await fill(P, 'cons', 70); await fill(P, 'ah', 200);
  t = await txt(P); assert(/Batteries (à|au-dessus de) 50 %/.test(t) && /Estimation/.test(t) && /saisis le solaire attendu/.test(t) && /compte pour zéro/.test(t)); ok('saisie manuelle hors ligne : verdict ; solaire à saisir, jour vide compté pour zéro et dit');
  assert(/Batteries à 50 % (vendredi|jeudi) vers \d+ h/.test(t), t); assert(/Indique la puissance de recharge du moteur/.test(t)); ok('sans puissance moteur connue : besoin en Wh, pas d’heures inventées');
  await fill(P, 'alt', 500); t = await txt(P); assert(/Une recharge de [\d,]+ h \S+ vers \d+ h te ramène à \d+ % et te fait tenir jusqu’à \S+ vers \d+ h/.test(t), t); ok('sans soleil : une recharge ne couvre pas trois jours, on dit jusqu’à quand elle mène');
  const days = await P.evaluate(() => $$('#enBox [data-mou^="sol:"]').map(e => e.dataset.mou)); assert.strictEqual(days.length, 3);
  await fill(P, 'soc', 60); for (const d of days) await fill(P, d, 1200); t = await txt(P); assert(/Environ [\d,]+ h de moteur \S+ vers \d+ h te ramène à \d+ % et te garde au-dessus de 50 %/.test(t), t); ok('conseil de recharge chiffré : ' + /Environ.*?soir\./.exec(t)[0]);
  await fill(P, 'soc', 80); for (const d of days) await fill(P, d, 2500); t = await txt(P); assert(/Batteries au-dessus de 50 %/.test(t) && !/de moteur/.test(t)); ok('solaire suffisant : la réserve tient, aucune recharge conseillée');
  await P.context().close();

  console.log('Avec panneaux, historique et prévision');
  P = await mk(real); await open(P);
  await P.evaluate(async () => { const tick = () => { skValue('navigation.position', { latitude: 51.6, longitude: 3.9 }); skValue('electrical.batteries.s.voltage', 12.8); skValue('electrical.batteries.s.capacity.stateOfCharge', 0.9) }; tick(); setInterval(tick, 300);
    cfg.batAh = 200; const d = enMid(NOW()) - 3 * 864e5, h = Array(24).fill(null); for (let i = 0; i < 14; i++) h[i] = { dt: 3600, n: 360, sol: 0, cons: 60, alt: 0, shore: 0, ahIn: 0, ahOut: 0, socMin: 60, socMax: 70, socS: 0, vS: 0, mot: 0, nav: 0, cl: 0, clN: 0, tw: 0, twN: 0 };
    await db.put('energy', { id: enDay(d), day: d, h });
    PNX.data().panels.push(PNX.newPanel(1, 'ab', 110), PNX.newPanel(2, 'at', 110)); cfg.mou = { mode: 'mou' };
    renderEnergy() }); await pause(1500);
  assert(/50 % supposés : à régler/.test(await txt(P))); ok('sans prévision ni observation : ciel à 50 %, dit « supposé »');
  await P.waitForFunction(() => !WXS.busy, null, { timeout: 40000 });
  await P.evaluate(() => { const ts = []; for (let k = -4; k < 40; k++) ts.push(Math.floor(NOW() / 10800e3) * 10800e3 + k * 10800e3);
    WXS.raw = { ts, 'lclouds-surface': ts.map(() => 90), 'mclouds-surface': ts.map(() => 0), 'hclouds-surface': ts.map(() => 0) }; WXS.at = Date.now(); renderEnergy() }); await pause(2000);
  t = await txt(P); assert(/ton historique au mouillage \(14 h\)/.test(t) && /prévision météo du lieu/.test(t) && /tes panneaux \(rendement supposé de 80 %\)/.test(t), t); ok('consommation de l’historique, ciel de la prévision déjà récupérée, panneaux décrits');
  const i = await P.evaluate(async () => { const I = await MOU.inputs(); return [I.soc, I.cons, $$('#enBox [data-mou^="cl:"]').map(e => +e.value)] }); assert.deepStrictEqual(i, [90, 60, [90, 90, 90]]); ok('90 % mesurés, 60 W, 90 % de nuages les trois jours');
  // l'angle choisi entre dans la prévision
  const prev = async ang => P.evaluate(async a => { PNX.data().panels.forEach(p => p.ang = a); const I = await MOU.inputs(); await renderEnergy(); return $$('#enBox .mou-bars div').filter((e, i) => i % 2 === 0).map(e => e.title).join() }, ang);
  const p90 = await prev(90), p40 = await prev(40), p0 = await prev(0); assert(new Set([p90, p40, p0]).size === 3, [p90, p40, p0].join(' | ')); ok('le solaire prévu suit l’angle choisi : 90° → ' + p90 + ' ; 40° → ' + p40);
  await P.context().close();

  console.log('Démo, langues, largeurs');
  for (const [lg, w] of [['fr', 390], ['nl', 360], ['en', 360], ['de', 360], ['es', 360]]) {
    P = await mk({ ...demo, lang: lg, mou: { mode: 'mou' } }, { width: w, height: 800 }); await open(P); await pause(600);
    const all = await P.evaluate(() => { const o = []; const w = document.createTreeWalker($('#enBox'), NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) o.push(n.data.trim()); return o });
    if (lg !== 'fr') { const i = { nl: 1, en: 2, de: 3, es: 4 }[lg];
      const left = KEYS.filter(k => k[0] !== k[i] && !/\{\d\}/.test(k[0]) && all.includes(k[0])).map(k => k[0]);
      const pats = KEYS.filter(k => /\{\d\}/.test(k[0]) && k[0] !== k[i] && k[0].replace(/\{\d\}/g, '').length > 8).filter(k => { const re = new RegExp('^' + k[0].split(/\{\d\}/).map(x => x.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&')).join('.+') + '$'); return all.some(s => re.test(s)) }).map(k => k[0]);
      assert.deepStrictEqual(left.concat(pats), [], lg + ' : resté en français'); }
    const o = await overflow(P); assert.deepStrictEqual(o, { doc: 0, out: [] }, lg + JSON.stringify(o)); await P.screenshot({ path: path.join(OUT, w + '-' + lg + '.png') }); ok(lg + ' : traduit, sans débordement à ' + w + ' px'); await P.context().close();
  }
  P = await mk({ ...demo, mou: { mode: 'mou' } }, { width: 1280, height: 800 }); await open(P); assert.deepStrictEqual(await overflow(P), { doc: 0, out: [] }); await P.screenshot({ path: path.join(OUT, 'bureau.png') }); ok('1280 × 800 sans débordement'); await P.context().close();
  assert.deepStrictEqual(errs, []); ok('aucune erreur JavaScript');
  console.log(n + ' vérifications réussies'); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
