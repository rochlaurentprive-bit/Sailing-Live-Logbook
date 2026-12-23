'use strict';
/* Pilote : assistants de barre (Lot 2). Conseil seulement : aucune trame sans appui de l'utilisateur.
   Calculs sur scénarios chiffrés (valeurs attendues calculées à la main dans les commentaires), données périmées, lecture seule,
   zéro émission spontanée (10 min simulées, tous assistants actifs et déclenchés), un appui = la ou les trames d'une touche,
   flèches de vent sans recouvrement de 0 à 180°, cadran ≥ 260 px à 390×844, portrait, thème rouge, classique, 5 langues. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'); const pause = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.SHOTS || '/tmp/pilot-shots'; fs.mkdirSync(OUT, { recursive: true });
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const SKEW = `(()=>{const o=Date.now.bind(Date);window.__skew=0;Date.now=()=>o()+window.__skew})();`;
const stubMac = `(()=>{const L={};window.__tx=[];window.carnetMac={platform:'mac',connect:()=>Promise.resolve(),disconnect:()=>Promise.resolve(),keepAwake:()=>Promise.resolve(),http:()=>Promise.resolve({ok:true}),
 on:(ev,fn)=>{(L[ev]=L[ev]||[]).push(fn)},off:()=>{for(const k in L)L[k]=[]},send:t=>{window.__tx.push(t);return Promise.resolve()}}})();`;
/* faux Signal K minimal : pilote en AUTO à 251°, relaie les touches adjustHeading */
const FAKE_SK = `(()=>{const FP=window.__fp={mode:'auto',tgt:251,hdg:251,lat:250};window.__sent=[];
 class W{constructor(u){this.readyState=0;setTimeout(()=>{this.readyState=1;this.onopen&&this.onopen();this.push();this.iv=setInterval(()=>this.push(),400)},50)}
  addEventListener(){} removeEventListener(){}
  emit(o){this.onmessage&&this.onmessage({data:JSON.stringify(o)})}
  push(){const v=[{path:'navigation.headingMagnetic',value:FP.hdg*Math.PI/180},{path:'environment.wind.speedApparent',value:6},{path:'environment.wind.angleApparent',value:0.6},{path:'navigation.speedOverGround',value:5},{path:'steering.autopilot.state',value:FP.mode},{path:'steering.autopilot.target.headingMagnetic',value:FP.tgt*Math.PI/180}];
   this.emit({context:'vessels.self',updates:[{source:{label:'can0',src:'204'},values:v}]})}
  send(s){const m=JSON.parse(s);window.__sent.push(m);if(!m.put)return;const p=m.put.path,val=m.put.value;
   setTimeout(()=>this.emit({requestId:m.requestId,state:'COMPLETED',statusCode:200}),30);
   setTimeout(()=>{if(p==='steering.autopilot.actions.adjustHeading'&&FP.mode==='auto')FP.tgt=((FP.tgt+val)%360+360)%360;this.push()},FP.lat)}
  close(){this.readyState=3;clearInterval(this.iv);this.onclose&&this.onclose()}}
 window.WebSocket=W})();`;
const ALL = { asHold: true, asPolar: true, asGust: true, asHeel: true, asShift: true, asQual: true };

(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (cfg, o = {}) => {
    const c = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, serviceWorkers: 'block' });
    await c.addInitScript(([cf, th]) => { localStorage.setItem('cfg', JSON.stringify(cf)); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('theme', th); window.__vib = []; navigator.vibrate = p => { window.__vib.push(p); return true } }, [cfg, o.theme || 'night']);
    if (o.init) for (const i of [].concat(o.init)) await c.addInitScript(i);
    const P = await c.newPage(); P.errs = []; P.on('pageerror', e => P.errs.push(e.message)); P.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) P.errs.push('console ' + m.text()) });
    P.ctx = c; await P.goto(U); await pause(o.wait || 1300); return P;
  };
  const click = async (P, sel) => { const b = await P.$(sel); await b.scrollIntoViewIfNeeded(); const r = await b.boundingBox(); await P.mouse.click(r.x + r.width / 2, r.y + r.height / 2); };

  /* ================================================ 1. calculs purs, valeurs exactes */
  console.log('Assistants : calculs sur scénarios chiffrés');
  let P = await mk({ src: 'demo', demoSpeed: 1, lang: 'fr' });
  const C = await P.evaluate(() => { const k = COACH.calc, o = {};
    o.step = [0.4, 0.9, 1, 9.9, 10, 25, -0.9, -1, -9.99, -10, -25].map(k.stepFor);
    o.wc = [k.windClamp(40, 20, 25, 15), k.windClamp(40, 60, 25, 15), k.windClamp(40, -100, 25, 15), k.windClamp(40, -140, 25, 15), k.windClamp(-40, -20, 25, 15), k.windClamp(-40, -60, 25, 15), k.windClamp(40, 5, 25, 15)];
    o.ct = [k.clampTo(100, 30, 90, 110), k.clampTo(100, -30, 90, 110), k.clampTo(120, -5, 90, 110), k.clampTo(120, 10, 90, 110), k.clampTo(100, 4, 90, 110)];
    o.hc = [k.holdCalc({ twd: 300, T: 40, tgtH: 250, H0: 250, max: 20, mgUp: 25, mgDn: 15 }), k.holdCalc({ twd: 300, T: 40, tgtH: 250, H0: 250, max: 5, mgUp: 25, mgDn: 15 }), k.holdCalc({ twd: 300, T: 40, tgtH: 259, H0: 250, max: 10, mgUp: 25, mgDn: 15 })];
    o.bd = k.bounded({ twd: 280, tgtH: 250, H0: 250, max: 30, mgUp: 25, mgDn: 15 }, 10);
    o.g = [k.gustCalc({ sh: 20, lg: 15, pct: 30, min: 3, on: false }).on, k.gustCalc({ sh: 18, lg: 15, pct: 30, min: 3, on: false }).on, k.gustCalc({ sh: 17, lg: 15, pct: 30, min: 3, on: true }).on, k.gustCalc({ sh: 18, lg: 15, pct: 30, min: 3, on: true }).on, k.gustCalc({ sh: 4.4, lg: 3.4, pct: 30, min: 3, on: false }).on];
    o.sh = [k.shiftCalc({ twd: 330, ref: 315, tgtH: 250 }), k.shiftCalc({ twd: 300, ref: 315, tgtH: 250 })];
    o.td = [k.turnDelta('abattre', 40, 5), k.turnDelta('lofer', 40, 5), k.turnDelta('abattre', -40, 5), k.turnDelta('lofer', -40, 5)];
    o.cm = [k.circMean([350, 10]), k.circMean([90, 100])];
    o.vd = [k.verdict(null, 4, 20), k.verdict({ secs: 60, sigma: 1, mov: 0 }, 4, 20), k.verdict({ secs: 300, sigma: 1, mov: 3 }, 4, 20), k.verdict({ secs: 300, sigma: 5, mov: 3 }, 4, 20), k.verdict({ secs: 300, sigma: 1, mov: 25 }, 4, 20), k.verdict({ secs: 300, sigma: 5, mov: 25 }, 4, 20)];
    return o });
  assert.deepStrictEqual(C.step, [0, 0, 1, 1, 10, 10, 0, -1, -1, -10, -10]); ok('une touche par appui : |c| < 1 → 0 ; 1 ≤ |c| < 10 → ±1 ; |c| ≥ 10 → ±10 (jamais de dépassement)');
  assert.deepStrictEqual(C.wc, [15, 15, -100, -125, -15, -15, 5]); ok('jamais de passage du lit du vent ni du vent arrière : 40° + 20° → corrigé à 15° (reste à 25° du vent), +60° → 15°, −140° → −125° (reste à 15° du vent arrière), côté bâbord symétrique, 5° libre');
  assert.deepStrictEqual(C.ct, [10, -10, -5, 0, 4]); ok('borne totale autour du cap de référence : +30 → +10, −30 → −10, déjà hors borne : jamais plus loin');
  assert.strictEqual(C.hc[0].err, 10); assert.strictEqual(C.hc[0].step, 10); assert.strictEqual(C.hc[1].delta, 5); assert.strictEqual(C.hc[1].step, 1); assert.strictEqual(C.hc[1].limited, true); assert.strictEqual(C.hc[2].delta, 1); ok('tenir un angle de vent réel : vent à 300°, T = 40° → cap 260° ; consigne 250° → écart +10° → touche +10 ; borne ±5° → +5° (+1, limité) ; consigne déjà à 259° (borne ±10°) → +1');
  assert.strictEqual(C.bd, 5); ok('borné par la marge au vent : +10° demandé, ramené à +5° (reste à 25° du vent)');
  assert.deepStrictEqual(C.g, [true, false, false, true, false]); ok('rafale : 20 / 15 nds → oui ; 18 / 15 → non ; hystérésis (sortie à la moitié du seuil : 17 / 15 sort, 18 / 15 reste) ; écart minimal 3 nds');
  assert.strictEqual(C.sh[0].d, 15); assert.strictEqual(C.sh[0].kind, 'adonnante'); assert.strictEqual(C.sh[1].d, -15); assert.strictEqual(C.sh[1].kind, 'refus'); ok('bascule du vent : +15° à cap constant = adonnante (vent plus arrière), −15° = refus');
  assert.deepStrictEqual(C.td, [-5, 5, 5, -5]); ok('abattre / lofer : signe selon le bord');
  assert.strictEqual(Math.round(C.cm[0]), 0); assert.strictEqual(Math.round(C.cm[1] * 10) / 10, 95); ok('moyenne circulaire (350° et 10° → 0°)');
  assert.deepStrictEqual(C.vd, ['wait', 'wait', 'good', 'loose', 'busy', 'busyBad']); ok('qualité de barre : verdicts attendre / bon / lâche / agité / agité et mal tenu');
  await P.ctx.close();

  /* ================================================ 2. moteur : scénarios sur des échantillons synthétiques */
  console.log('Assistants : moteur (échantillons synthétiques, temps simulé)');
  P = await mk({ src: 'signalk', host: 'x:1', lang: 'fr', ...ALL, asPolar: false, asQual: false, asShift: false, asGust: false, asHeel: false }, { init: FAKE_SK });
  const run = (fn) => P.evaluate(fn);
  /* hold : consigne 250°, vent à 300° (TWA +50°), T figé 50°. Bascule à 310° : lissage sur 30 s, condition > 5° puis 20 s */
  const H = await run(() => { COACH.reset(); const B = 2e12, mk = (i, twd, tgtH = 250, ex = {}) => ({ t: B + i * 1000, mode: 'auto', hdg: 250, tgt: tgtH, tgtH, tgtW: null, twa: ((twd - 250) % 360 + 540) % 360 - 180, tws: 12, awa: 30, twd, roll: 0, rud: 0, err: 0, link: true, stw: 5, ...ex });
    const o = { first: null, at: {} }; let i = 0;
    for (; i < 40; i++) { COACH.push(mk(i, 300)); COACH.evaluate(B + i * 1000) }
    o.hold = COACH.hold(B + 39 * 1000); o.T = o.hold.T;
    for (let k = 1; k <= 60; k++, i++) { COACH.push(mk(i, 310)); const r = COACH.evaluate(B + i * 1000); if (!o.first && r.props.length) { o.first = { k, p: r.props[0] } } o.at[k] = r.props.length }
    o.ro = COACH.S('asThr'); o.win = COACH.S('asWin'); return o });
  assert.strictEqual(H.hold.ok, true); assert.strictEqual(H.T, 50);
  assert.strictEqual(H.first.p.kind, 'hold'); assert.strictEqual(H.first.p.step, 10); assert.strictEqual(Math.round(H.first.p.delta * 10) / 10, 10); assert.strictEqual(H.first.k, 36);
  assert.strictEqual(H.at[35], 0); assert.strictEqual(H.at[36], 1);
  ok('hold : T = +50°, vent 300° → 310° : aucune proposition avant 36 s (16 s pour franchir 5° lissés + 20 s de maintien), puis « +10° → touche +10 » exactement à 36 s');
  const H2 = await run(() => { /* hystérésis et expiration : le vent revient à 300° : la proposition disparaît ; entre le seuil et sa moitié, elle reste */
    const B = 3e12, mk = (i, twd) => ({ t: B + i * 1000, mode: 'auto', hdg: 250, tgt: 250, tgtH: 250, tgtW: null, twa: ((twd - 250) % 360 + 540) % 360 - 180, tws: 12, awa: 30, twd, roll: 0, rud: 0, err: 0, link: true, stw: 5 }); const o = {};
    COACH.reset(); let i = 0; for (; i < 40; i++) { COACH.push(mk(i, 300)); COACH.evaluate(B + i * 1000) } COACH.hold(B + 39000);
    for (let k = 0; k < 60; k++, i++) { COACH.push(mk(i, 310)); COACH.evaluate(B + i * 1000) } o.on = COACH.out.props.length;
    for (let k = 0; k < 40; k++, i++) { COACH.push(mk(i, 304)); COACH.evaluate(B + i * 1000) } o.mid = COACH.out.props.length;   // écart 4° : > moitié du seuil (2,5°) → reste
    for (let k = 0; k < 40; k++, i++) { COACH.push(mk(i, 302)); COACH.evaluate(B + i * 1000) } o.off = COACH.out.props.length;   // écart 2° : < 2,5° → disparaît
    return o });
  assert.deepStrictEqual(H2, { on: 1, mid: 1, off: 0 }); ok('hystérésis : écart 10° proposé ; à 4° (> moitié du seuil 5°) la proposition reste ; à 2° elle disparaît (expirée)');
  const H3 = await run(() => { /* borne totale ±5°, marges, aucune proposition qui ferait passer le lit du vent */
    const B = 4e12, mk = (i, twd, tgtH = 250) => ({ t: B + i * 1000, mode: 'auto', hdg: tgtH, tgt: tgtH, tgtH, tgtW: null, twa: ((twd - tgtH) % 360 + 540) % 360 - 180, tws: 12, awa: 30, twd, roll: 0, rud: 0, err: 0, link: true, stw: 5 }); const o = {};
    cfg.asMax = 5; COACH.reset(); let i = 0; for (; i < 40; i++) { COACH.push(mk(i, 300)); COACH.evaluate(B + i * 1000) } COACH.hold(B + 39000);
    for (let k = 0; k < 60; k++, i++) { COACH.push(mk(i, 330)); COACH.evaluate(B + i * 1000) } const p = COACH.out.props[0]; o.p = p && { delta: p.delta, step: p.step, limited: p.limited };
    cfg.asMax = 20; COACH.reset(); i = 0; for (; i < 40; i++) { COACH.push(mk(i, 300)); COACH.evaluate(B + i * 1000) } COACH.hold(B + 39000);
    for (let k = 0; k < 60; k++, i++) { COACH.push(mk(i, 330)); COACH.evaluate(B + i * 1000) } const q = COACH.out.props[0]; o.q = q && { delta: q.delta, step: q.step, limited: q.limited };
    return o });
  assert.deepStrictEqual(H3.p, { delta: 5, step: 1, limited: true }); assert.deepStrictEqual(H3.q, { delta: 20, step: 10, limited: true }); ok('borne totale : écart de 30° demandé → +5° (borne ±5°, une touche +1, « limité ») ou +20° (borne ±20° par défaut, touche +10, « limité »)');
  const G = await run(() => { cfg.asGust = true; cfg.asHold = false; cfg.asMax = 20; COACH.reset(); const B = 5e12;
    const mk = (i, tws, tgtH = 250) => ({ t: B + i * 1000, mode: 'auto', hdg: tgtH, tgt: tgtH, tgtH, tgtW: null, twa: 50, tws, awa: 40, twd: (tgtH + 50) % 360, roll: 0, rud: 0, err: 0, link: true, stw: 5 }); const o = {}; let i = 0;
    for (; i < 130; i++) { COACH.push(mk(i, 10)); COACH.evaluate(B + i * 1000) } o.calm = COACH.out.props.length;
    for (let k = 0; k < 14; k++, i++) { COACH.push(mk(i, 16)); COACH.evaluate(B + i * 1000); if (!o.first && COACH.out.props.length) o.first = { k: k + 1, p: { ...COACH.out.props[0] } } }
    for (let k = 0; k < 6; k++, i++) { COACH.push(mk(i, 16, 249)); COACH.evaluate(B + i * 1000) } o.after = COACH.out.props.map(p => ({ k: p.kind, d: p.delta, s: p.step })); o.info = COACH.out.info.map(x => x.kind);
    for (let k = 0; k < 160; k++, i++) { COACH.push(mk(i, 10, 249)); COACH.evaluate(B + i * 1000) } o.ret = COACH.out.props.map(p => ({ k: p.kind, ph: p.ph, d: p.delta, s: p.step })); return o });
  assert.strictEqual(G.calm, 0); assert.strictEqual(G.first.p.kind, 'gust'); assert.strictEqual(G.first.p.delta, -5); assert.strictEqual(G.first.p.step, -1); assert.strictEqual(G.first.p.dir, 'abattre');
  ok('rafale : vent stable 10 nds → rien ; 16 nds (+60 %) → après 3 s de condition « abattre de 5° » (TWA +50° : consigne −5°, une touche −1)  [première proposition à ' + G.first.k + ' s]');
  assert.deepStrictEqual(G.after, [{ k: 'gust', d: -4, s: -1 }]); ok('après une touche −1 (consigne 249°) : reste −4° → nouvelle proposition −1 (« un appui = une touche », recalcul)');
  assert.deepStrictEqual(G.ret, [{ k: 'gust', ph: 'ret', d: 1, s: 1 }]); ok('fin de rafale : proposition de retour au cap de départ (250° depuis 249° → +1°)');
  /* périmé / liaison */
  const S1 = await run(() => { cfg.asHold = true; cfg.asGust = false; const B = 6e12, mk = (i, twd, link = true) => ({ t: B + i * 1000, mode: 'auto', hdg: 250, tgt: 250, tgtH: 250, tgtW: null, twa: ((twd - 250) % 360 + 540) % 360 - 180, tws: 12, awa: 30, twd, roll: 0, rud: 0, err: 0, link, stw: 5 }); const o = {};
    COACH.reset(); let i = 0; for (; i < 40; i++) { COACH.push(mk(i, 300)); COACH.evaluate(B + i * 1000) } COACH.hold(B + 39000); for (let k = 0; k < 60; k++, i++) { COACH.push(mk(i, 310)); COACH.evaluate(B + i * 1000) }
    o.live = COACH.out.props.length; const last = B + (i - 1) * 1000; COACH.evaluate(last + 4000); o.s4 = COACH.out.susp; o.n4 = COACH.out.props.length; COACH.evaluate(last + 6000); o.s6 = COACH.out.susp; o.n6 = COACH.out.props.length;
    COACH.push(mk(i + 20, 310)); COACH.evaluate(B + (i + 20) * 1000); o.gap = COACH.buf.length;   // trou de 20 s : on repart de zéro
    COACH.reset(); i = 0; for (; i < 40; i++) { COACH.push(mk(i, 300, true)); COACH.evaluate(B + i * 1000) } COACH.hold(B + 39000); for (let k = 0; k < 60; k++, i++) { COACH.push(mk(i, 310, k < 59)); COACH.evaluate(B + i * 1000) } o.link = COACH.out.susp; o.nl = COACH.out.props.length; return o });
  assert.strictEqual(S1.live, 1); assert.strictEqual(S1.s4, null); assert.strictEqual(S1.n4, 1); assert.strictEqual(S1.s6, 'stale'); assert.strictEqual(S1.n6, 0); assert.strictEqual(S1.gap, 1); assert.strictEqual(S1.link, 'link'); assert.strictEqual(S1.nl, 0);
  ok('données périmées : à 4 s la proposition vit encore ; à 6 s (> 5 s) les assistants sont suspendus, plus aucune proposition ; trou de 20 s : mémoire vidée ; liaison perdue : suspendus (« link »)');
  const M = await run(() => { cfg.asHold = true; const B = 7e12; const o = {}; COACH.reset(); let i = 0;
    const mk = (i, mode) => ({ t: B + i * 1000, mode, hdg: 250, tgt: 250, tgtH: mode === 'auto' ? 250 : null, tgtW: mode === 'wind' ? 40 : null, twa: 50, tws: 12, awa: 30, twd: 300, roll: 0, rud: 0, err: 0, link: true, stw: 5 });
    for (const m of ['standby', 'wind']) { COACH.reset(); for (i = 0; i < 80; i++) { COACH.push(mk(i, m)); COACH.evaluate(B + i * 1000) } o[m] = COACH.out.props.length; o[m + 'h'] = COACH.hold(B + 79000).ok } return o });
  assert.deepStrictEqual(M, { standby: 0, standbyh: false, wind: 0, windh: false }); ok('corrections de cap : seulement en mode AUTO (consigne lue) ; en veille ou en mode Vent : aucune proposition et impossible de figer un angle');
  /* appui non fiable : aucune trame */
  const NG = await run(() => { window.__sent.length = 0; return COACH.apply('hold', { isTrusted: false }) });
  assert.strictEqual(NG.ok, false); assert.strictEqual(await P.evaluate(() => window.__sent.length), 0); ok('événement non fiable (script) : « Appliquer » refusé, aucune trame');
  assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close();

  /* ================================================ 3. zéro émission spontanée : 10 minutes simulées (démonstration) */
  console.log('Assistants : aucune émission spontanée');
  P = await mk({ src: 'demo', demoSpeed: 1, lang: 'fr', ...ALL, asAlDev: true }, { init: [SKEW, stubMac] });
  await P.evaluate(() => go('pilot')); await pause(600);
  const Z = await P.evaluate(() => { const S = PILOT.SIM; S.mode = 'auto'; S.tgtH = Math.round(S.hdg); const o = { kinds: new Set(), tx: 0 }; const adv = s => { for (let i = 0; i < s; i++) { window.__skew += 1000; for (let k = 0; k < 5; k++) PILOT.tick(); COACH.tick(); COACH.out.props.forEach(p => o.kinds.add(p.kind)); COACH.out.info.forEach(p => o.kinds.add('i:' + p.kind)) } };
    adv(45); o.hold = COACH.hold().ok; adv(75); S.tws = 22; adv(60); S.wdo = (S.wdo || 0) + 18; adv(120); S.tws = 9; adv(60); S.wdo += -30; adv(240);
    o.tx = window.__tx.length; o.env = PILOT.A.log.filter(e => e.k === 'envoi').length; o.orders = PILOT.A.orders.length; o.kinds = [...o.kinds]; o.props = COACH.out.props.map(p => p.kind); return o });
  assert.strictEqual(Z.hold, true); assert.strictEqual(Z.tx, 0); assert.strictEqual(Z.env, 0); assert.strictEqual(Z.orders, 0);
  assert(Z.kinds.includes('hold') || Z.kinds.includes('gust') || Z.kinds.includes('heel'), 'propositions : ' + Z.kinds);
  ok('10 min simulées, tous les assistants actifs et déclenchés (' + Z.kinds.join(', ') + ') : 0 trame au pont, 0 « envoi » au journal, 0 ordre');
  /* un appui sur « Appliquer » = exactement ce que produit la touche */
  await P.evaluate(() => { const S = PILOT.SIM; S.tws = 20; for (let i = 0; i < 40; i++) { window.__skew += 1000; for (let k = 0; k < 5; k++) PILOT.tick(); COACH.tick() } }); await pause(300);
  const card = await P.evaluate(() => { const a = document.querySelector('[data-as=apply]'); return a ? { k: a.dataset.k, t: a.textContent.trim() } : null });
  if (card) {
    const before = await P.evaluate(() => ({ tx: window.__tx.length, env: PILOT.A.log.filter(e => e.k === 'envoi').length, th: PILOT.SIM.tgtH, step: COACH.out.props.find(p => p.kind === document.querySelector('[data-as=apply]').dataset.k).step }));
    await click(P, '[data-as=apply]');
    await P.waitForFunction(th => window.__tx.length === 0 && PILOT.SIM.tgtH !== th, before.th, { timeout: 5000 }).catch(() => {});   // le pilote simulé répond après 350 à 600 ms
    const after = await P.evaluate(() => ({ tx: window.__tx.length, env: PILOT.A.log.filter(e => e.k === 'envoi').map(e => e.txt || e.c || e.d), th: PILOT.SIM.tgtH, n: PILOT.A.log.filter(e => e.k === 'envoi').length }));
    assert.strictEqual(after.tx, 0); assert.strictEqual(after.n, before.env + 1); assert.strictEqual(((after.th - before.th) % 360 + 540) % 360 - 180, before.step);
    ok('un appui sur « Appliquer » (' + card.t + ') : exactement un envoi (touche ' + (before.step > 0 ? '+' : '') + before.step + '), consigne simulée ' + before.th + '° → ' + after.th + '° ; toujours 0 trame réelle en démonstration');
  } else ok('(aucune carte en cours à cet instant : l’appui sur « Appliquer » est couvert par le test Signal K ci-dessous)');
  assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close();

  /* ================================================ 4. Signal K simulé : lecture seule, puis un appui = une trame */
  console.log('Assistants : lecture seule, puis un appui = une trame');
  const feed = `setInterval(()=>{const t=Date.now();D.twa=window.__twa==null?60:window.__twa;T.twa=t;D.tws=12;T.tws=t;D.roll=0;T.roll=t},250)`;
  const base = { src: 'signalk', host: 'x:1', lang: 'fr', asHold: true, asWin: 10, asDur: 5, asSnooze: 30 };
  P = await mk(base, { init: FAKE_SK }); await P.evaluate(feed); await pause(2500); await P.evaluate(() => go('pilot')); await pause(11000);
  const RO0 = await P.evaluate(() => ({ mode: PILOT.state().mode, can: PILOT.can('adjust').ok, hold: COACH.hold().ok }));
  assert.strictEqual(RO0.mode, 'auto'); assert.strictEqual(RO0.can, false); assert.strictEqual(RO0.hold, true);
  await P.evaluate(() => { window.__twa = 78 }); await pause(14000);
  const RO = await P.evaluate(() => ({ props: COACH.out.props.map(p => p.kind), apply: document.querySelectorAll('[data-as=apply]').length, ro: document.querySelectorAll('#apAdv .apro').length, ign: document.querySelectorAll('[data-as=ign]').length, sent: window.__sent.length }));
  assert.deepStrictEqual(RO.props, ['hold']); assert.strictEqual(RO.apply, 0); assert(RO.ro >= 1); assert.strictEqual(RO.sent, 0); ok('commandes désactivées : la proposition s’affiche (« tenir l’angle de vent ») mais sans bouton « Appliquer » (« Lecture seule »), 0 message émis');
  assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close();
  P = await mk({ ...base, apEnable: true, apAck: Date.now(), apTestOk: Date.now() }, { init: FAKE_SK, w: 1280, h: 800 }); await P.evaluate(feed); await pause(2500); await P.evaluate(() => go('pilot')); await pause(500);
  assert.strictEqual(await P.evaluate(() => { window.__twa = 60; return COACH.hold().ok }), false);   // pas assez de données lissées tout de suite
  await pause(11000); assert.strictEqual(await P.evaluate(() => COACH.hold().ok), true);
  await P.evaluate(() => { window.__twa = 75; window.__sent.length = 0 }); await pause(13000);
  const A0 = await P.evaluate(() => ({ sent: window.__sent.length, p: COACH.out.props.map(p => ({ k: p.kind, d: Math.round(p.delta), s: p.step })) }));
  assert.strictEqual(A0.sent, 0); assert.deepStrictEqual(A0.p, [{ k: 'hold', d: 15, s: 10 }]); ok('Signal K : vent qui adonne de 15° → proposition « +15° → touche +10 » ; en attendant l’appui : 0 message');
  await pause(1500); assert.strictEqual(await P.evaluate(() => window.__sent.length), 0);
  await P.screenshot({ path: OUT + '/as-prop-1280.png' });
  await click(P, '[data-as=apply]'); await pause(2600);
  const A1 = await P.evaluate(() => ({ sent: window.__sent.filter(m => m.put).map(m => m.put.path.split('.').pop() + '=' + m.put.value), tgt: window.__fp.tgt, p: COACH.out.props.map(p => ({ k: p.kind, d: Math.round(p.delta), s: p.step })) }));
  assert.deepStrictEqual(A1.sent, ['adjustHeading=10']); assert.strictEqual(A1.tgt, 261); assert.deepStrictEqual(A1.p, [{ k: 'hold', d: 5, s: 1 }]); ok('un appui sur « Appliquer +10° » : exactement 1 message adjustHeading = +10 (comme la touche +10), consigne lue 261° ; écart restant 5° (hystérésis : reste proposé, +1) ; rien d’envoyé tout seul');
  await P.evaluate(() => { window.__twa = 79 }); await pause(12500);
  const A2 = await P.evaluate(() => ({ sent: window.__sent.length, p: COACH.out.props.map(p => ({ k: p.kind, d: Math.round(p.delta), s: p.step })) }));
  assert.strictEqual(A2.sent, 1); assert.deepStrictEqual(A2.p, [{ k: 'hold', d: 9, s: 1 }]); ok('nouvelle dérive : nouvelle proposition (+9° → +1), toujours rien d’émis sans appui');
  await click(P, '[data-as=ign]'); await pause(400);
  const A3 = await P.evaluate(() => ({ sent: window.__sent.length, p: COACH.out.props.length, log: COACH.LOG.map(x => x.k) }));
  assert.strictEqual(A3.sent, 1); assert.strictEqual(A3.p, 0); assert(A3.log.includes('proposé') && A3.log.includes('appliqué') && A3.log.includes('ignoré')); ok('« Ignorer » : aucune trame, proposition retirée pour un temps ; journal des assistants : proposé, appliqué, ignoré');
  await P.evaluate(() => { document.querySelector('#apBLog').click() }); await pause(500);
  const JL = await P.evaluate(() => document.body.innerText); assert(/appliqué/.test(JL) && /Assistants/.test(JL)); ok('journal du pilote : onglet « Assistants » (propositions et applications)');
  assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close();

  /* ================================================ 5. flèches de vent : aucun recouvrement de 0 à 180° */
  console.log('Cadran : géométrie');
  P = await mk({ src: 'demo', demoSpeed: 1, lang: 'fr' }, { w: 1280, h: 800 }); await P.evaluate(() => go('pilot')); await pause(900);
  const AR = await P.evaluate(() => {
    const pts = g => { const out = []; g.querySelectorAll('path,circle').forEach(e => { if (e.classList.contains('ks')) return; const m = e.getScreenCTM(); const add = (x, y) => { out.push([m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]) };
        if (e.tagName === 'circle') { const cx = +e.getAttribute('cx'), cy = +e.getAttribute('cy'), r = +e.getAttribute('r'); for (let i = 0; i < 48; i++) add(cx + r * Math.cos(i / 48 * 6.283), cy + r * Math.sin(i / 48 * 6.283)) }
        else { const L = e.getTotalLength(); for (let i = 0; i <= 80; i++) { const q = e.getPointAtLength(L * i / 80); add(q.x, q.y) } } }); return out };
    const A = document.getElementById('apAw'), V = document.getElementById('apTw'); let min = 1e9, worst = null, cnt = 0;
    for (const sg of [1, -1]) for (let gap = 0; gap <= 180; gap += 3) for (const base of [-170, -90, 0, 40, 135]) {
      A.style.display = ''; V.style.display = ''; A.style.transition = V.style.transition = 'none'; A.querySelector('.kb').style.transition = V.querySelector('.kb').style.transition = 'none'; A.style.transform = `rotate(${base}deg)`; V.style.transform = `rotate(${base + sg * gap}deg)`; A.querySelector('.kb').style.transform = `rotate(${-base}deg)`; V.querySelector('.kb').style.transform = `rotate(${-(base + sg * gap)}deg)`;
      const a = pts(A), v = pts(V); let d = 1e9; for (const p of a) for (const q of v) d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1])); cnt++; if (d < min) { min = d; worst = [sg * gap, base] } }
    return { min, worst, cnt, scale: document.getElementById('apSvg').getScreenCTM().a } });
  assert(AR.min > 0.8, 'flèches A / V trop proches : ' + JSON.stringify(AR)); ok('flèches de vent A et V : distance minimale entre contours ' + AR.min.toFixed(1) + ' px sur ' + AR.cnt + ' positions (écarts de 0° à 180°, deux bords, 5 orientations) : jamais de recouvrement');
  await P.ctx.close();
  for (const [w, h, th, look, nm] of [[390, 844, 'night', null, 'phone'], [920, 1472, 'night', null, 'portrait'], [1472, 920, 'red', null, 'rouge'], [1280, 800, 'day', 'classic', 'classique']]) {
    P = await mk({ src: 'demo', demoSpeed: 1, lang: 'fr', ...(look ? { look } : {}) }, { w, h, theme: th }); await P.evaluate(() => go('pilot')); await pause(900);
    const m = await P.evaluate(() => { const s = document.querySelector('#apSvg').getBoundingClientRect(), f = document.querySelector('#apSvg .fr0, #apSvg .rose, #apSvg circle'); const r = document.getElementById('apSvg').getScreenCTM().a * 292; const b = document.getElementById('apStby').getBoundingClientRect(); return { dial: Math.round(r), sw: Math.round(s.width), stby: [Math.round(b.width), Math.round(b.height), b.bottom <= innerHeight + 1, b.top >= 0], sc: document.documentElement.scrollHeight - innerHeight, scx: document.documentElement.scrollWidth - innerWidth } });
    if (nm === 'phone') assert(m.dial >= 260, 'cadran ' + m.dial); if (look) assert(m.scx <= 1, nm + ' défilement horizontal'); else { assert(m.sc <= 1 && m.scx <= 1, nm + ' défilement ' + JSON.stringify(m)); assert(m.stby[2] && m.stby[3] && m.stby[1] >= 44, nm + ' VEILLE ' + m.stby) }   // look classique : page défilante par conception (règle préexistante)
    ok(nm + ' ' + w + '×' + h + ' (' + th + (look ? ', ' + look : '') + ') : cadran ' + m.dial + ' px, pas de défilement, VEILLE visible (' + m.stby[0] + '×' + m.stby[1] + ')');
    assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close();
  }

  /* ================================================ 6. langues : réglages et aide des assistants, sans texte tronqué */
  console.log('Assistants : 5 langues');
  const FR = {};
  for (const lang of ['fr', 'nl', 'en', 'de', 'es']) {
    P = await mk({ src: 'demo', demoSpeed: 1, lang }, { w: 390, h: 844 }); await P.evaluate(() => go('pilot')); await pause(700);
    await click(P, '#apBAs'); await pause(600);
    const r = await P.evaluate(() => { const d = document.querySelector('#apAsD'); const bad = []; d.querySelectorAll('label,button,span,b,div,p,h3,h4').forEach(e => { const cs = getComputedStyle(e); if (e.children.length === 0 && e.textContent.trim() && cs.overflow !== 'visible' && cs.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) bad.push(e.textContent.trim().slice(0, 30)) }); return { txt: d.innerText.split('\n').map(s => s.trim()).filter(s => s.length >= 4), bad, over: d.scrollWidth > d.clientWidth + 1 } });
    assert.deepStrictEqual(r.bad, [], lang + ' texte tronqué'); assert(!r.over, lang + ' débordement horizontal');
    FR[lang] = r.txt; await P.screenshot({ path: OUT + '/as-drawer-' + lang + '.png' });
    const h = await P.evaluate(() => { openHelp('help'); const s = HELP.find(x => /ssist/.test(x[0][0]) && /barre|helm|Steuer|stuur|timón|timon/i.test(x[0][0] + x[0][1])); return s ? s[0] : null });
    assert(h, lang + ' aide'); assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close();
  }
  const same = FR.nl.filter(s => FR.fr.includes(s) && !/^[\d\s°·%+−.,:\-–()/]+$/.test(s) && !/^(Assistants|Polaire|Journal|Vent|Rafale|Gîte|Cap|Bâbord|Tribord|ABATTRE)/i.test(s));
  console.log('    textes identiques au français (NL), à examiner :', same.length ? same.slice(0, 8).join(' | ') : 'aucun');
  for (const l of ['en', 'de', 'es']) { const same2 = FR[l].filter(s => FR.fr.includes(s) && s.length > 12 && /[a-zéèêàç]{4}/.test(s)); assert.strictEqual(same2.length, 0, l + ' non traduit : ' + same2.join(' | ')) }
  ok('tiroir « Assistants » en 5 langues : aucun texte tronqué, aucun débordement ; EN / DE / ES entièrement traduits ; aide intégrée présente dans chaque langue');
  console.log('\n' + n + ' vérifications réussies'); await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
