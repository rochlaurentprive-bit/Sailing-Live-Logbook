'use strict';
/* Pilote : application automatique des corrections, OPTIONNELLE et BORNÉE (Lot 3).
   Règle : l'appli n'émet jamais d'elle-même, SAUF si l'utilisateur arme lui-même l'automatisme, et alors uniquement des touches ±1,
   dans l'enveloppe fixée à l'armement, par UNE seule fonction (autoEmit). Ce test vérifie, chiffres à l'appui :
   · rien tant que ce n'est pas armé (10 min simulées, tous assistants déclenchés) ;
   · impossible d'armer sans commandes autorisées / test à quai / second avertissement / mode Auto ;
   · scénario chiffré : trames exactes, cadence, amplitude, borne, marge au vent ;
   · chaque cause d'arrêt immédiat (une vérification par cause) ;
   · retour au conseil après rechargement, veille, changement de mode ;
   · structure : toute trame automatique passe par la fonction unique (analyse du texte source) ;
   · bandeau, bouton d'arrêt, pastille, cadran, 5 langues. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '..', 'www'); const pause = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.SHOTS || '/tmp/pilot-shots'; fs.mkdirSync(OUT, { recursive: true });
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const SKEW = `(()=>{const o=Date.now.bind(Date);window.__skew=0;Date.now=()=>o()+window.__skew})();`;
const stubMac = `(()=>{const L={};window.__tx=[];window.carnetMac={platform:'mac',connect:()=>Promise.resolve(),disconnect:()=>Promise.resolve(),keepAwake:()=>Promise.resolve(),http:()=>Promise.resolve({ok:true}),
 on:(ev,fn)=>{(L[ev]=L[ev]||[]).push(fn)},off:()=>{for(const k in L)L[k]=[]},send:t=>{window.__tx.push(t);return Promise.resolve()}}})();`;
const FAKE_SK = `(()=>{const FP=window.__fp={mode:'auto',tgt:251,hdg:251,lat:250,silent:false};window.__sent=[];window.__sentT=[];
 class W{constructor(u){this.readyState=0;setTimeout(()=>{this.readyState=1;this.onopen&&this.onopen();this.push();this.iv=setInterval(()=>{if(!FP.silent)this.push()},400)},50)}
  addEventListener(){} removeEventListener(){}
  emit(o){this.onmessage&&this.onmessage({data:JSON.stringify(o)})}
  push(){const v=[{path:'navigation.headingMagnetic',value:FP.hdg*Math.PI/180},{path:'environment.wind.speedApparent',value:6},{path:'environment.wind.angleApparent',value:0.6},{path:'navigation.speedOverGround',value:5},{path:'steering.autopilot.state',value:FP.mode},{path:'steering.autopilot.target.headingMagnetic',value:FP.tgt*Math.PI/180}];
   this.emit({context:'vessels.self',updates:[{source:{label:'can0',src:'204'},values:v}]})}
  send(s){const m=JSON.parse(s);window.__sent.push(m);window.__sentT.push(performance.now());if(!m.put)return;const p=m.put.path,val=m.put.value;
   setTimeout(()=>this.emit({requestId:m.requestId,state:'COMPLETED',statusCode:200}),30);
   setTimeout(()=>{if(p==='steering.autopilot.actions.adjustHeading'&&FP.mode==='auto')FP.tgt=((FP.tgt+val)%360+360)%360;this.push()},FP.lat)}
  close(){this.readyState=3;clearInterval(this.iv);this.onclose&&this.onclose()}}
 window.WebSocket=W})();`;
const ADV = `window.__adv=async s=>{for(let i=0;i<s;i++){window.__skew+=1000;for(let k=0;k<5;k++)PILOT.tick();COACH.tick();
  if(PILOT.A.orders.some(o=>o.status==='queued'||o.status==='sent')||PILOT.autoState().pend)await new Promise(r=>setTimeout(r,70))}};
 window.__seen=0;window.__keys=[];window.__rec=()=>{PILOT.A.orders.forEach(o=>{if(o.id>window.__seen){window.__seen=o.id;window.__keys.push({id:o.id,label:o.label,t:o.t0,auto:!!o.auto,exp:o.exp})}})};`;

(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (cfg, o = {}) => {
    const c = await browser.newContext({ viewport: { width: o.w || 1280, height: o.h || 800 }, serviceWorkers: 'block' });
    await c.addInitScript(([cf, th]) => { if (!localStorage.getItem('__init')) { localStorage.setItem('__init', '1'); localStorage.setItem('cfg', JSON.stringify(cf)); } localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('theme', th); window.__vib = []; navigator.vibrate = p => { window.__vib.push(p); return true } }, [cfg, o.theme || 'night']);
    for (const i of [].concat(o.init || [])) await c.addInitScript(i);
    const P = await c.newPage(); P.errs = []; P.on('pageerror', e => P.errs.push(e.message)); P.on('console', m => { if (m.type() === 'error' && !/404|ResizeObserver/.test(m.text())) P.errs.push('console ' + m.text()) });
    P.ctx = c; await P.goto(U); await pause(o.wait || 1300); return P;
  };
  const click = async (P, sel) => { const b = await P.$(sel); await b.scrollIntoViewIfNeeded(); const r = await b.boundingBox(); await P.mouse.click(r.x + r.width / 2, r.y + r.height / 2) };
  const hold = async (P, sel, ms = 1300) => { const b = await P.$(sel); await b.scrollIntoViewIfNeeded(); const r = await b.boundingBox(); await P.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await P.mouse.down(); await pause(ms); await P.mouse.up() };
  const au = P => P.evaluate(() => { const a = PILOT.autoState(); return { on: a.on, n: a.n, cause: a.alert && a.alert.cause, who: a.who } });
  const BASE = { src: 'demo', demoSpeed: 1, lang: 'fr', asHold: true, asAuHold: true, asAuN: 10, apAuAck: Date.now() };
  /* page de démonstration prête : pilote en AUTO 250°, vent constant 300°, angle de vent réel figé (50°) */
  const ready = async (cfg = {}, o = {}) => {
    const P = await mk({ ...BASE, ...cfg }, { init: [SKEW, stubMac], ...o });
    await P.evaluate(ADV); await P.evaluate(() => go('pilot')); await pause(500);
    await P.evaluate(() => { const S = PILOT.SIM; S.wvar = 0; S.lat = 20; S.mode = 'auto'; S.tgtH = 250; S.hdg = 250 });
    await P.evaluate(() => window.__adv(45)); P.hold0 = await P.evaluate(() => COACH.hold()); return P };
  const arm = async P => { await click(P, '#apBAs'); await pause(500); await hold(P, '[data-auhold]'); await pause(500); return au(P) };
  const frames = P => P.evaluate(() => { window.__rec(); return { keys: window.__keys.slice(), tx: window.__tx.length } });

  /* ================================================ 1. rien tant que ce n'est pas armé */
  console.log('Automatisme : désarmé par défaut');
  let P = await ready({ asPolar: true, asGust: true, asHeel: true, asShift: true, asAuPolar: true, asAuGust: true });
  assert.strictEqual(P.hold0.ok, true);
  const Z = await P.evaluate(async () => { const S = PILOT.SIM; const o = { kinds: new Set() }; const adv = async s => { await window.__adv(s); COACH.out.props.forEach(p => o.kinds.add(p.kind)) };
    await adv(60); S.tws = 22; await adv(60); S.wdo = 18; await adv(120); S.tws = 9; await adv(60); S.wdo = -12; await adv(300); window.__rec(); o.keys = window.__keys.length; o.tx = window.__tx.length; o.kinds = [...o.kinds]; o.on = PILOT.autoState().on; return o });
  assert.strictEqual(Z.keys, 0); assert.strictEqual(Z.tx, 0); assert.strictEqual(Z.on, false); assert(Z.kinds.length >= 2, 'propositions : ' + Z.kinds);
  ok('automatisme non armé : 600 s simulées, assistants déclenchés (' + Z.kinds.join(', ') + '), autorisations d’assistants cochées : 0 ordre, 0 trame');
  assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close();

  /* ================================================ 2. impossible d'armer */
  console.log('Automatisme : conditions d’armement');
  P = await mk({ ...BASE, apAuAck: 0 }, { init: [SKEW, stubMac] }); await P.evaluate(ADV); await P.evaluate(() => go('pilot')); await pause(500);
  await P.evaluate(() => { const S = PILOT.SIM; S.mode = 'auto'; S.tgtH = 250; S.hdg = 250 }); await P.evaluate(() => window.__adv(20));
  assert.strictEqual(await P.evaluate(() => PILOT.autoCan().why), 'auack');
  await click(P, '#apBAs'); await pause(500);
  assert.strictEqual(await P.evaluate(() => document.querySelector('[data-auhold]').disabled), true); assert(/second avertissement/i.test(await P.evaluate(() => document.getElementById('asau-st').textContent)));
  await hold(P, '[data-auhold]', 1300); await pause(300); assert.strictEqual((await au(P)).on, false);
  ok('sans le second avertissement : armement refusé (bouton inactif, appui maintenu sans effet)');
  assert.strictEqual(await P.evaluate(() => PILOT.autoArm({ isTrusted: false }, { who: ['hold'] }).why), 'nogesture');
  assert.strictEqual(await P.evaluate(() => COACH.armAuto({ isTrusted: true }).ok), false);
  ok('armement par un événement non fiable (script) : refusé');
  await click(P, '#apAsD [data-au=warn]'); await pause(300);
  const w2 = await P.evaluate(() => { const d = document.getElementById('apWarn2'); return d ? d.innerText : '' });
  for (const k of [/toute seule/, /latence/, /coupures/, /ne remplace pas la veille/, /responsable/, /eau libre/, /garde sa dernière consigne/]) assert(k.test(w2), 'second avertissement : ' + k);
  assert.strictEqual(await P.evaluate(() => document.getElementById('apW2Yes').disabled), true);
  await click(P, '#apW2Ok'); await click(P, '#apW2Yes'); await pause(300);
  assert.strictEqual(await P.evaluate(() => typeof cfg.apAuAck === 'number' && cfg.apAuAck > 0), true);
  ok('second avertissement : texte complet (envoi seul, liaison Wi-Fi avec latence et coupures, ne remplace pas la veille, barreur responsable, eau libre, le pilote garde sa consigne), case à cocher obligatoire, acceptation horodatée');
  await pause(300); assert.strictEqual(await P.evaluate(() => document.querySelector('[data-auhold]').disabled), false);
  await P.evaluate(() => { PILOT.SIM.mode = 'standby'; PILOT.SIM.tgtH = null }); await P.evaluate(() => window.__adv(3));
  assert.strictEqual(await P.evaluate(() => PILOT.autoCan().why), 'wrongmode'); await pause(300);
  assert.strictEqual(await P.evaluate(() => document.querySelector('[data-auhold]').disabled), true);
  ok('pilote en veille : armement impossible (mode AUTO lu exigé) ; VENT : idem'); 
  await P.evaluate(() => { PILOT.SIM.mode = 'wind'; PILOT.SIM.tgtW = 30 }); await P.evaluate(() => window.__adv(3)); assert.strictEqual(await P.evaluate(() => PILOT.autoCan().why), 'wrongmode');
  assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close();
  for (const [cfg, why, txt] of [[{ apEnable: false, apAuAck: Date.now() }, 'readonly', 'commandes non autorisées'], [{ apEnable: true, apAck: Date.now(), apAuAck: Date.now() }, 'needTest', 'sans test à quai']]) {
    P = await mk({ src: 'signalk', host: 'x:1', lang: 'fr', asHold: true, asAuHold: true, ...cfg }, { init: FAKE_SK }); await pause(1500);
    assert.strictEqual(await P.evaluate(() => PILOT.state().mode), 'auto'); const r = await P.evaluate(() => PILOT.autoCan()); assert.strictEqual(r.ok, false); assert.strictEqual(r.why, cfg.apEnable === false ? 'readonly' : why);
    assert.strictEqual(await P.evaluate(() => PILOT.autoArm({ isTrusted: true }, { who: ['hold'] }).ok), false);
    ok('armement impossible ' + txt + ' (« ' + r.why + ' »)'); await P.ctx.close();
  }

  /* ================================================ 3. scénario chiffré : touches exactes, cadence, borne */
  console.log('Automatisme : scénario chiffré (N = 10°)');
  P = await ready(); const a0 = await arm(P); assert.strictEqual(a0.on, true); assert.deepStrictEqual(a0.who, ['hold']);
  const bn0 = await P.evaluate(() => ({ H0: PILOT.autoState().H0, N: PILOT.autoState().N, mg: [PILOT.autoState().mgUp, PILOT.autoState().mgDn], rate: PILOT.autoState().rate }));
  assert.deepStrictEqual(bn0, { H0: 250, N: 10, mg: [25, 15], rate: 6 }); ok('armé par appui maintenu : cap de référence 250° gelé, borne ±10°, marges 25° / 15°, 6 touches par minute');
  const S3 = await P.evaluate(async () => { PILOT.SIM.wdo = 12; const t0 = Date.now(), rows = []; for (let i = 0; i < 160; i++) { await window.__adv(1); window.__rec(); rows.push([Math.round((Date.now() - t0) / 1000), PILOT.R.tgtH, PILOT.autoState().on, PILOT.SIM.twa]) } return { rows, keys: window.__keys, t0, tx: window.__tx.length, log: PILOT.A.log.filter(e => /AUTO/.test(e.k)).map(e => e.k), tgt: PILOT.R.tgtH, on: PILOT.autoState().on, st: PILOT.state().mode } });
  const ks = S3.keys.filter(k => k.auto);
  assert.strictEqual(ks.length, 10, 'touches : ' + ks.length); assert(ks.every(k => k.label === '+1°')); assert.strictEqual(S3.keys.length, 10, 'aucun ordre autre que les touches automatiques');
  const dt = ks.map((k, i) => i ? (k.t - ks[i - 1].t) / 1000 : (k.t - S3.t0) / 1000);
  assert(dt[0] >= 28 && dt[0] <= 40, 'première touche à ' + dt[0] + ' s'); assert(dt.slice(1).every(x => x >= 3), 'cadence ≥ 3 s : ' + dt);
  for (const k of ks) assert(ks.filter(j => j.t >= k.t && j.t < k.t + 60000).length <= 6, 'plus de 6 touches en 60 s');
  assert.strictEqual(S3.tgt, 260); assert.strictEqual(S3.on, true); assert.strictEqual(S3.tx, 0); assert.strictEqual(S3.st, 'auto');
  assert.deepStrictEqual(ks.map(k => k.exp), [251, 252, 253, 254, 255, 256, 257, 258, 259, 260]);
  assert.strictEqual(S3.log.filter(k => k === 'AUTO touche').length, 10); assert.strictEqual(S3.log.filter(k => k === 'AUTO confirmé').length, 10);
  ok('vent réel passé de +50° à +62° (cap 250°, consigne tenue) : exactement 10 touches « +1° » (consignes 251° … 260°), intervalles ' + dt.map(x => Math.round(x)).join(' / ') + ' s (≥ 3 s, jamais plus de 6 par minute), aucune touche ±10, aucune trame réelle, pilote toujours en AUTO');
  assert(S3.rows.every(r => r[1] <= 260 && r[1] >= 250)); ok('amplitude : la consigne reste dans [250° ; 260°] = cap de référence ± borne ; écart final 2° (sous la sortie d’hystérésis 2,5°) : l’automatisme s’arrête d’envoyer et reste actif');
  const jr = await P.evaluate(() => PILOT.A.log.filter(e => e.k === 'AUTO touche').map(e => e.txt)); assert(jr.every(t => /consigne \d+° → \d+°/.test(t) && /Angle de vent réel/.test(t))); ok('journal : chaque touche porte l’heure, la raison chiffrée et la consigne avant / après (« ' + jr[0] + ' »)');
  assert.deepStrictEqual(P.errs, [], P.errs.join());
  /* bandeau, bouton d'arrêt, pastille, cadran */
  const ui = await P.evaluate(() => { const b = document.querySelector('#apBan .apbn.auto'), s = document.querySelector('#apBan .austop'), v = document.getElementById('apStby'); const rs = e => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height } };
    return { txt: b.innerText.replace(/\s+/g, ' '), stop: rs(s), stby: rs(v), led: getComputedStyle(b.querySelector('.auled')).animationName, dur: getComputedStyle(b.querySelector('.auled')).animationDuration, band: document.getElementById('apBand').getAttribute('d'), ref: getComputedStyle(document.getElementById('apRef')).display, col: getComputedStyle(b).borderTopColor } });
  assert(/AUTOMATISME ACTIF : Angle de vent réel · correction \+10° \/ borne ±10°/.test(ui.txt), ui.txt); assert(ui.stop.h >= 44); assert(ui.stby.w * ui.stby.h > ui.stop.w * ui.stop.h * 1.5, 'VEILLE doit rester le plus grand'); assert(/blink/.test(ui.led) && parseFloat(ui.dur) >= 2); assert(ui.band && ui.ref !== 'none');
  ok('bandeau permanent « ' + ui.txt.slice(0, 80) + '… », voyant à clignotement lent (' + ui.dur + '), bouton « ARRÊTER L’AUTOMATISME » ' + Math.round(ui.stop.w) + '×' + Math.round(ui.stop.h) + ' px, VEILLE reste plus grand, bande autorisée et cap de référence tracés sur le cadran');
  await P.screenshot({ path: OUT + '/auto-actif-1280.png' });
  await P.evaluate(() => go('live')); await pause(900);
  const pill = await P.evaluate(() => { const e = document.getElementById('apAuPill'); return { hid: e.classList.contains('hide'), t: e.textContent, vis: e.getBoundingClientRect().width > 0 } }); assert(!pill.hid && pill.vis && /AUTOMATISME ACTIF/.test(pill.t)); ok('rappel sur les autres onglets : pastille « AUTOMATISME ACTIF » dans l’en-tête'); await P.screenshot({ path: OUT + '/auto-pastille-direct.png' });
  await P.evaluate(() => go('pilot')); await pause(400);
  await P.evaluate(() => { PILOT.SIM.mode = 'standby'; PILOT.SIM.tgtH = null; PILOT.SIM.tgtW = null }); await P.evaluate(() => window.__adv(3));
  const sb = await au(P); assert.strictEqual(sb.on, false); assert.strictEqual(sb.cause, 'mode'); ok('passage du pilote en veille : retour au conseil immédiat (cause « mode »)');
  await P.reload(); await pause(1500);
  const rl = await P.evaluate(() => ({ on: PILOT.autoState().on, ls: Object.entries(localStorage).filter(([k, v]) => /automat|autoOn|auArm|auActive/i.test(k + (k === 'cfg' ? '' : v.slice(0, 0)))).map(x => x[0]), cfgk: Object.keys(JSON.parse(localStorage.getItem('cfg'))).filter(k => /^as(Au|Auto)/.test(k) && /On$|Armed|Active/.test(k)) }));
  assert.strictEqual(rl.on, false); assert.deepStrictEqual(rl.ls, []); assert.deepStrictEqual(rl.cfgk, []); ok('après rechargement de l’appli : retour au conseil, aucun état « actif » mémorisé (ni localStorage, ni réglages)');
  await P.ctx.close();

  /* ================================================ 4. borne atteinte, marge au vent */
  console.log('Automatisme : borne atteinte, marge au vent');
  P = await ready({ asAuN: 5 }); await arm(P);
  const B = await P.evaluate(async () => { PILOT.SIM.wdo = 12; for (let i = 0; i < 140; i++) await window.__adv(1); window.__rec(); return { keys: window.__keys.filter(k => k.auto).length, tgt: PILOT.R.tgtH, mode: PILOT.state().mode, st: PILOT.autoState().on, cause: PILOT.autoState().alert && PILOT.autoState().alert.cause, vib: window.__vib.length, al: (alCheck(), !!AL.act['ap:autostop']) } });
  assert.strictEqual(B.keys, 5); assert.strictEqual(B.tgt, 255); assert.strictEqual(B.mode, 'auto'); assert.strictEqual(B.st, false); assert.strictEqual(B.cause, 'bound'); assert(B.vib >= 1); assert.strictEqual(B.al, true);
  const bnr = await P.evaluate(() => document.querySelector('#apBan .autoend').innerText.replace(/\s+/g, ' ')); assert(/AUTOMATISME ARRÊTÉ : Borne atteinte, reprends la main/.test(bnr), bnr);
  ok('borne ±5° : 5 touches (250° → 255°), puis arrêt « borne atteinte, reprends la main » : retour au conseil, alarme sonore (AL « ap:autostop »), vibration, bandeau rouge, le pilote reste en AUTO sur 255° (aucune veille, aucun changement de mode)');
  await P.screenshot({ path: OUT + '/auto-borne-1280.png' });
  const keep = await P.evaluate(async () => { const n0 = PILOT.A.orders.length; await window.__adv(180); return PILOT.A.orders.length - n0 }); assert.strictEqual(keep, 0); ok('après l’arrêt, la condition de déclenchement est toujours là pendant 180 s : plus aucune trame (conseil seulement)');
  await click(P, '#apBan [data-act=auack]'); await pause(300); assert.strictEqual(await P.evaluate(() => PILOT.autoState().alert), null); ok('acquittement (OK) : l’alerte disparaît');
  await P.ctx.close();
  P = await ready(); await P.evaluate(() => { COACH.ST.hold.T = 20; PILOT.SIM.wdo = -20 });   // on demande un angle de vent de 20° (< 25°) : la marge au vent doit l'empêcher
  await arm(P);
  const M = await P.evaluate(async () => { const mn = []; PILOT.SIM.wdo = -20; for (let i = 0; i < 120; i++) { await window.__adv(1); mn.push(PILOT.SIM.twa) } window.__rec(); return { min: Math.min(...mn), keys: window.__keys.filter(k => k.auto).map(k => k.label), tgt: PILOT.R.tgtH, on: PILOT.autoState().on, cause: PILOT.autoState().alert && PILOT.autoState().alert.cause, twa0: mn[0] } });
  assert(M.min >= 24.9, 'angle de vent réel minimal ' + M.min); assert(M.keys.length >= 1 && M.keys.every(l => l === '+1°' || l === '−1°'));
  ok('marge au vent : on demande 20° du vent, l’angle de vent réel ne descend jamais sous ' + M.min.toFixed(1) + '° (marge 25°) ; ' + M.keys.length + ' touche(s) ±1 puis ' + (M.on ? 'plus rien' : 'arrêt « ' + M.cause + ' »'));
  await P.ctx.close();
  /* porte unique : refus des arguments et des franchissements, appels directs */
  P = await ready(); await arm(P);
  const G = await P.evaluate(() => { const o = {}; const E = PILOT.autoEmit; o.big = E(10, 'hold', 't', 250); o.two = E(2, 'hold', 't', 250); o.neg = E(-10, 'hold', 't', 250); o.zero = E(0, 'hold', 't', 250); o.stale = E(1, 'hold', 't', 200); o.on0 = PILOT.autoState().on; o.nOrd = PILOT.A.orders.length;
    PILOT.SIM.twa = 25.4; const tgt = PILOT.R.tgtH; o.wind = E(1, 'hold', 't', tgt); o.on1 = PILOT.autoState().on; o.cause = PILOT.autoState().alert && PILOT.autoState().alert.cause; o.nOrd2 = PILOT.A.orders.length; o.after = E(1, 'hold', 't', tgt); return o });
  assert.strictEqual(G.big.why, 'badarg'); assert.strictEqual(G.two.why, 'badarg'); assert.strictEqual(G.neg.why, 'badarg'); assert.strictEqual(G.zero.why, 'badarg'); assert.strictEqual(G.stale.why, 'stale'); assert.strictEqual(G.on0, true); assert.strictEqual(G.nOrd, 0);
  assert.strictEqual(G.wind.why, 'wind'); assert.strictEqual(G.on1, false); assert.strictEqual(G.cause, 'wind'); assert.strictEqual(G.nOrd2, 0); assert.strictEqual(G.after.why, 'off');
  ok('porte unique : ±10, ±2, 0 refusés (« badarg ») ; proposition périmée refusée ; une touche qui rapprocherait le vent réel à moins de 25° est refusée et ARRÊTE l’automatisme (« wind ») ; aucun ordre créé ; ensuite « off »');
  await P.ctx.close();
  P = await ready({ asAuN: 5 }); await arm(P);
  const G2 = await P.evaluate(async () => { const E = PILOT.autoEmit; const t = PILOT.R.tgtH; PILOT.SIM.tgtH = 255; await window.__adv(3); const r = E(1, 'hold', 't', 255); return { why: r.why, on: PILOT.autoState().on, cause: PILOT.autoState().alert && PILOT.autoState().alert.cause } });
  assert.strictEqual(G2.on, false);   // la consigne 255° modifiée « depuis le pupitre » arrête d'abord (cause console) ; le franchissement est testé ci-dessous
  await P.ctx.close();
  P = await ready({ asAuN: 5 }); await arm(P);
  const G3 = await P.evaluate(async () => { const o = {}; const E = PILOT.autoEmit; const r = [];
    for (let i = 0; i < 6; i++) { PILOT.SIM.wdo = 12; const x = E(1, 'hold', 't', PILOT.R.tgtH); r.push(x.ok ? 'ok' : x.why); if (x.ok) { await window.__adv(4) } else break }
    o.r = r; o.tgt = PILOT.R.tgtH; o.on = PILOT.autoState().on; o.cause = PILOT.autoState().alert && PILOT.autoState().alert.cause; return o });
  assert.deepStrictEqual(G3.r.slice(0, 5), ['ok', 'ok', 'ok', 'ok', 'ok']); assert.strictEqual(G3.r[5], 'bound'); assert.strictEqual(G3.tgt, 255); assert.strictEqual(G3.cause, 'bound');
  ok('porte unique, borne ±5° : 5 touches acceptées (→ 255°), la sixième est refusée et arrête l’automatisme (« bound »)'); await P.ctx.close();

  /* ================================================ 5. causes d'arrêt immédiat : une vérification par cause */
  console.log('Automatisme : arrêts immédiats');
  const stopCase = async (label, cause, trig, o = {}) => {
    const P = await ready(); const a = await arm(P); assert.strictEqual(a.on, true, label + ' : armement');
    await P.evaluate(() => { PILOT.SIM.wdo = 12 });
    if (o.pre) await P.evaluate(o.pre);
    const n0 = await P.evaluate(() => PILOT.A.orders.length);
    await trig(P);
    const n1 = await P.evaluate(() => PILOT.A.orders.length); const r = await au(P); assert.strictEqual(r.on, false, label + ' : doit être arrêté'); if (cause && cause !== 'manual') assert.strictEqual(r.cause, cause, label + ' : cause ' + r.cause); else if (cause === 'manual') assert(await P.evaluate(() => PILOT.A.log.some(e => e.k === 'AUTO arrêt' && /demandé/.test(e.txt))));
    const post = await P.evaluate(async n0 => { await window.__adv(150); return { orders: PILOT.A.orders.slice(n0).filter(o => o.auto).length, log: PILOT.A.log.filter(e => e.k === 'AUTO arrêt').length, alert: !!PILOT.autoState().alert, tx: window.__tx.length, props: COACH.out.props.length } }, n1);
    assert.strictEqual(post.orders, 0, label + ' : plus aucune touche automatique'); assert.strictEqual(post.log, 1, label + ' : une entrée d’arrêt au journal'); assert.strictEqual(post.tx, 0);
    if (cause !== 'manual') assert.strictEqual(post.alert, true, label + ' : alerte'); else assert.strictEqual(post.alert, false);
    assert.deepStrictEqual(P.errs, [], label + ' ' + P.errs.join()); await P.screenshot({ path: OUT + '/auto-arret-' + (o.shot || cause) + '.png' }); await P.ctx.close(); ok(label + ' → retour au conseil immédiat (cause « ' + (r.cause || 'manual') + ' »), 150 s plus tard : 0 touche, 1 entrée « AUTO arrêt » au journal' + (cause !== 'manual' ? ', alerte' : '')) };
  await stopCase('geste sur une touche du pilote de l’appli (+1)', 'user', async P => { await click(P, '[data-adj="1"]'); await pause(300) });
  await stopCase('appui sur VEILLE dans l’appli', 'user', async P => { await click(P, '#apStby'); await pause(300) }, { shot: 'veille' });
  await stopCase('consigne changée depuis le pupitre sans ordre de l’appli', 'console', async P => { await P.evaluate(async () => { PILOT.SIM.tgtH += 7; await window.__adv(2) }) });
  await stopCase('pilote passé en veille depuis le pupitre', 'mode', async P => { await P.evaluate(async () => { PILOT.SIM.mode = 'standby'; PILOT.SIM.tgtH = null; await window.__adv(2) }) });
  await stopCase('pilote passé en mode Vent depuis le pupitre', 'mode', async P => { await P.evaluate(async () => { PILOT.SIM.mode = 'wind'; PILOT.SIM.tgtH = null; PILOT.SIM.tgtW = 40; await window.__adv(2) }) }, { shot: 'vent' });
  await stopCase('consigne lue périmée (plus de 5 s)', 'data', async P => { await P.evaluate(() => { PILOT.R.tgtHT = Date.now() - 9000; PILOT.autoWatch() }) });
  await stopCase('alarme majeure : mouillage', 'alarm', async P => { await P.evaluate(async () => { AL.act['anc:out'] = true; await window.__adv(1) }) }, { pre: () => { delete AL.act['anc:out'] } });
  await stopCase('alarme majeure : collision AIS', 'alarm', async P => { await P.evaluate(async () => { AL.act['ais:123'] = true; await window.__adv(1) }) }, { shot: 'ais' });
  await stopCase('alarme majeure : profondeur', 'alarm', async P => { await P.evaluate(async () => { AL.act['wdepth'] = true; await window.__adv(1) }) }, { shot: 'prof' });
  await stopCase('alarme majeure : homme à la mer', 'alarm', async P => { await P.evaluate(async () => { MOB = { active: true, t: Date.now() }; await window.__adv(1) }) }, { shot: 'mob' });
  await stopCase('appli passée en arrière-plan / écran verrouillé', 'hidden', async P => { await P.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')) }) });
  await stopCase('démonstration / source changée', 'demo', async P => { await P.evaluate(() => { cfg.src = 'signalk'; PILOT.autoWatch() }) });
  await stopCase('appli interrompue (aucun cycle pendant plus de 2,5 s)', 'gap', async P => { await P.evaluate(() => { window.__skew += 5000; PILOT.autoWatch() }) });
  await stopCase('touche non confirmée par le pilote', 'nonconf', async P => { await P.evaluate(async () => { PILOT.SIM.drop = true; for (let i = 0; i < 80 && PILOT.autoState().on; i++) await window.__adv(1) }) }, { shot: 'nonconf' });
  await stopCase('bouton « ARRÊTER L’AUTOMATISME »', 'manual', async P => { await click(P, '#apBan .austop'); await pause(300) });

  /* ================================================ 6. Signal K : vraies trames, liaison, données, autorisation retirée */
  console.log('Automatisme : trames réelles (Signal K simulé, temps réel)');
  const feed = `window.__twa=60;setInterval(()=>{const t=Date.now();D.twa=window.__twa;T.twa=t;D.tws=12;T.tws=t;D.roll=0;T.roll=t},250)`;
  const skCfg = { src: 'signalk', host: 'x:1', lang: 'fr', asHold: true, asAuHold: true, asWin: 10, asDur: 5, asAuN: 10, apEnable: true, apAck: Date.now(), apTestOk: Date.now(), apAuAck: Date.now() };
  const skReady = async () => { const P = await mk(skCfg, { init: FAKE_SK }); await P.evaluate(feed); await P.evaluate(() => go('pilot')); await pause(12500); assert.strictEqual(await P.evaluate(() => COACH.hold().ok), true); return P };
  P = await skReady(); assert.strictEqual(await P.evaluate(() => window.__sent.length), 0);
  const ar = await arm(P); assert.strictEqual(ar.on, true); assert.strictEqual(await P.evaluate(() => window.__sent.length), 0); ok('Signal K : armement par appui maintenu ; l’armement lui-même n’émet rien');
  await P.evaluate(() => { window.__twa = 70 }); await pause(34000);
  const SK = await P.evaluate(() => ({ s: window.__sent.filter(m => m.put).map(m => m.put.path.split('.').pop() + '=' + m.put.value), t: window.__sentT.slice(), tgt: window.__fp.tgt, on: PILOT.autoState().on, mode: window.__fp.mode }));
  assert(SK.s.length >= 3 && SK.s.length <= 6, 'trames : ' + SK.s.length); assert(SK.s.every(x => x === 'adjustHeading=1')); assert(SK.t.every((t, i) => !i || t - SK.t[i - 1] >= 2900), 'cadence ' + SK.t.map((t, i) => i ? Math.round(t - SK.t[i - 1]) : 0)); assert.strictEqual(SK.tgt, 251 + SK.s.length); assert.strictEqual(SK.mode, 'auto'); assert.strictEqual(SK.on, true);
  ok('Signal K, temps réel : ' + SK.s.length + ' messages PUT, TOUS « adjustHeading = +1 » (aucun mode, aucune veille, aucun ±10), espacés d’au moins 3 s (' + SK.t.map((t, i) => i ? Math.round((t - SK.t[i - 1]) / 100) / 10 : null).filter(x => x).join(' / ') + ' s), consigne lue ' + SK.tgt + '°, mode lu AUTO');
  await P.screenshot({ path: OUT + '/auto-signalk-1280.png' });
  const nSent = SK.s.length;
  await P.evaluate(() => { LASTBOAT = 0; PILOT.autoWatch() }); const lk = await au(P); assert.strictEqual(lk.on, false); assert.strictEqual(lk.cause, 'link'); await pause(8000); assert.strictEqual(await P.evaluate(() => window.__sent.length), nSent);
  ok('liaison perdue : retour au conseil immédiat (cause « link »), aucune trame ensuite (8 s)'); assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close();
  P = await skReady(); await arm(P); await P.evaluate(() => { delete T.twa; PILOT.autoWatch() }); let x = await au(P); assert.strictEqual(x.cause, 'data'); ok('Signal K : vent vrai périmé : arrêt (cause « data »)'); await P.ctx.close();
  P = await skReady(); await arm(P); await P.evaluate(() => { cfg.apEnable = false; PILOT.autoWatch() }); x = await au(P); assert.strictEqual(x.cause, 'refused'); ok('Signal K : commande du pilote désactivée pendant l’automatisme : arrêt (cause « refused »)'); await P.ctx.close();
  P = await skReady(); await arm(P); await P.evaluate(() => { window.__fp.mode = 'standby' }); await pause(1500); x = await au(P); assert.strictEqual(x.on, false); assert(['mode'].includes(x.cause)); ok('Signal K : le pilote passe en veille depuis le pupitre (lu sur le réseau) : arrêt (cause « mode »)'); await P.ctx.close();
  P = await skReady(); await arm(P); await P.evaluate(() => { window.__fp.tgt += 5; window.__fp.hdg = window.__fp.hdg }); await pause(1500); x = await au(P); assert.strictEqual(x.cause, 'console'); ok('Signal K : consigne changée depuis le pupitre (lue sur le réseau) : arrêt (cause « console »)'); await P.ctx.close();

  /* ================================================ 7. structure : une seule porte d'émission */
  console.log('Automatisme : structure du code');
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const pj = html.slice(html.indexOf('<script id="pilot-js">')), pjs = pj.slice(0, pj.indexOf('</script>'));
  const gb = pjs.indexOf('/*AUTO-GATE-BEGIN*/'), ge = pjs.indexOf('/*AUTO-GATE-END*/'); assert(gb > 0 && ge > gb);
  const gate = pjs.slice(gb, ge), outside = pjs.slice(0, gb) + pjs.slice(ge);
  const cnt = (s, re) => (s.match(re) || []).length;
  assert.strictEqual(cnt(pjs, /A\.gt=\{/g), 2); assert.strictEqual(cnt(gate, /A\.gt=\{/g), 1); assert.strictEqual(cnt(outside, /A\.gt=\{/g), 1); assert(/function gesture\(e,kind\)\{[^}]*A\.gt=\{/.test(outside));
  ok('création de jeton d’ordre : 2 endroits seulement — gesture() (événement réel) et autoEmit() (porte unique)');
  assert.strictEqual(cnt(gate, /\bsubmit\(/g), 1); assert.strictEqual(cnt(outside, /\bsubmit\(/g), 1 + 5);   // définition + 5 méthodes de l'API (gestes)
  assert.strictEqual(cnt(pjs, /tp\.t\.send\(/g), 1); assert(/async function emit\(o\)/.test(outside)); assert.strictEqual(cnt(gate, /\bemit\(|\.send\(|\bpump\(|MODE_CODE|encCmd|rawLines/g), 0);
  ok('submit() : appelé dans la porte unique, dans les 5 méthodes de l’API (gestes) et nulle part ailleurs ; une seule émission réseau (tp.t.send dans emit) ; la porte ne touche jamais au transport directement');
  assert.strictEqual(cnt(gate, /function autoEmit\(/g), 1);
  const callers = [...pjs.matchAll(/\bautoEmit\(/g)].map(m => m.index).filter(i => !(i >= gb && i < ge)); assert.strictEqual(callers.length, 1);   // le seul appel hors de la porte : COACH.autoStep
  assert(/function autoStep\(\)[\s\S]{0,900}P\.autoEmit\(Math\.sign\(p\.step\)/.test(pjs)); assert.strictEqual(cnt(pjs, /P\.autoEmit\(/g), 1);
  ok('autoEmit() : une seule fonction, appelée par un seul endroit (décision COACH.autoStep, toujours Math.sign : ±1) ; rien d’autre ne l’appelle');
  assert(!/localStorage|saveCfg|cfg\.[A-Za-z]+\s*=[^=]/.test(gate), 'la porte ne mémorise rien'); ok('la porte ne contient ni localStorage, ni saveCfg, ni écriture dans les réglages : l’état « armé » n’est jamais mémorisé');
  assert(/d!==1&&d!==-1/.test(gate) && !/adjust\(\s*[±\-]?10/.test(gate) && !/k:'mode'/.test(gate) && !/k:'tack'/.test(gate) && !/standby\(/.test(gate)); ok('la porte n’émet que { k:\'adjust\', d:±1 } : ni mode, ni veille, ni virement, ni ±10');
  const apis = [...pjs.matchAll(/P\.api\.(\w+)\(/g)].length; const uis = pjs.slice(pjs.indexOf('const COACH=')); const coachPart = uis.slice(0, uis.indexOf('(()=>{\n/* ---')) || uis;
  const cp = pjs.slice(pjs.indexOf('const COACH=(()=>{'), pjs.indexOf('Écran « Pilote » : interface')); assert.strictEqual(cnt(cp, /P\.api\./g), 1); assert(/jl\('appliqué'[\s\S]{0,200}P\.api\.adjust\(p2\.step\)/.test(cp)); assert(/P\.gesture\(e,'tap'\)/.test(cp)); ok('module des assistants : un seul appel à l’API de commande (« Appliquer », protégé par un geste réel) ; l’émission automatique n’y passe que par autoEmit');
  await P.ctx.close().catch(() => {});

  /* ================================================ 8. cinq langues : bandeau, avertissement, tiroir */
  console.log('Automatisme : 5 langues');
  const T = {};
  for (const lang of ['fr', 'nl', 'en', 'de', 'es']) {
    const P = await ready({ lang }, { w: 390, h: 844 });
    await click(P, '#apBAs'); await pause(500); const dr = await P.evaluate(() => document.querySelector('#apAsD .auc').innerText.replace(/\s+/g, ' ')); await P.screenshot({ path: OUT + '/auto-tiroir-' + lang + '.png' });
    await hold(P, '[data-auhold]'); await pause(500);
    const bn = await P.evaluate(() => ({ t: document.querySelector('#apBan .apbn.auto').innerText.replace(/\s+/g, ' '), over: [...document.querySelectorAll('#apBan .apbn.auto *')].some(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible'), pill: document.getElementById('apAuPill').textContent }));
    await P.evaluate(() => { PILOT.autoStop('hidden') }); await pause(300);
    const end = await P.evaluate(() => document.querySelector('#apBan .autoend').innerText.replace(/\s+/g, ' '));
    await P.screenshot({ path: OUT + '/auto-' + lang + '-390.png' });
    T[lang] = { dr, bn: bn.t, end, pill: bn.pill }; assert(!bn.over, lang + ' texte tronqué'); assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close() }
  for (const l of ['nl', 'en', 'de', 'es']) { assert.notStrictEqual(T[l].bn, T.fr.bn); assert.notStrictEqual(T[l].end, T.fr.end); assert.notStrictEqual(T[l].dr, T.fr.dr); assert.notStrictEqual(T[l].pill, T.fr.pill) }
  ok('bandeau, arrêt, pastille et carte d’armement traduits en NL / EN / DE / ES (sans troncature) : « ' + T.en.bn.slice(0, 70) + '… » / « ' + T.de.end.slice(0, 60) + '… »');
  console.log('\n' + n + ' vérifications réussies'); await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
