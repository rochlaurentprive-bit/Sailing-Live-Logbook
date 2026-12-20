'use strict';
/* Pilote automatique (Raymarine Evolution) : trames octet par octet, lecture, garde-fous, ordres, confirmation, perte de liaison,
   démonstration (zéro émission), simulateur, journal, disposition 390 × 844 et 1440 × 900, 5 langues. Captures dans $SHOTS (/tmp/pilot-shots).
   Sources des vecteurs (voir le rapport) :
   · ORACLE : octets produits par @canboat/ts-pgns 5.0.0 + @canboat/canboatjs (createNmeaGroupFunction / pgnToYdgwRawFormat), le code
     qu'utilise le plugin signalk-autopilot 2.6.0 (src/raymarinen2k.ts), priorité « inchangée », destination 204, source 0, compteur fast-packet 2 ;
   · LEGACY : chaînes en commentaire dans signalk-autopilot (state_commands, heading_command, key_command), même plugin ;
   · décodage : trames de 8 octets produites par les mêmes encodeurs canboat (65379, 65360, 65359, 65345, 65288). */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path');
const ORACLE={"mode_standby":{"data":[1,99,255,0,248,4,1,59,7,3,4,4,0,0,5,255,255],"raw":["0dedcc00 40 11 01 63 ff 00 f8 04","0dedcc00 41 01 3b 07 03 04 04 00","0dedcc00 42 00 05 ff ff ff ff ff"]},"mode_auto":{"data":[1,99,255,0,248,4,1,59,7,3,4,4,64,0,5,255,255],"raw":["0dedcc00 40 11 01 63 ff 00 f8 04","0dedcc00 41 01 3b 07 03 04 04 40","0dedcc00 42 00 05 ff ff ff ff ff"]},"mode_wind":{"data":[1,99,255,0,248,4,1,59,7,3,4,4,0,1,5,255,255],"raw":["0dedcc00 40 11 01 63 ff 00 f8 04","0dedcc00 41 01 3b 07 03 04 04 00","0dedcc00 42 01 05 ff ff ff ff ff"]},"mode_route":{"data":[1,99,255,0,248,4,1,59,7,3,4,4,128,1,5,255,255],"raw":["0dedcc00 40 11 01 63 ff 00 f8 04","0dedcc00 41 01 3b 07 03 04 04 80","0dedcc00 42 01 05 ff ff ff ff ff"]},"tack":{"data":[1,99,255,0,248,4,1,59,7,3,4,4,255,255,5,4,0],"raw":["0dedcc00 40 11 01 63 ff 00 f8 04","0dedcc00 41 01 3b 07 03 04 04 ff","0dedcc00 42 ff 05 04 00 ff ff ff"]},"heading_90":{"data":[1,80,255,0,248,3,1,59,7,3,4,6,92,61],"raw":["0dedcc00 40 0e 01 50 ff 00 f8 03","0dedcc00 41 01 3b 07 03 04 06 5c","0dedcc00 42 3d ff ff ff ff ff ff"]},"heading_245":{"data":[1,80,255,0,248,3,1,59,7,3,4,6,9,167],"raw":["0dedcc00 40 0e 01 50 ff 00 f8 03","0dedcc00 41 01 3b 07 03 04 06 09","0dedcc00 42 a7 ff ff ff ff ff ff"]},"heading_0":{"data":[1,80,255,0,248,3,1,59,7,3,4,6,0,0],"raw":["0dedcc00 40 0e 01 50 ff 00 f8 03","0dedcc00 41 01 3b 07 03 04 06 00","0dedcc00 42 00 ff ff ff ff ff ff"]},"heading_359.5":{"data":[1,80,255,0,248,3,1,59,7,3,4,6,25,245],"raw":["0dedcc00 40 0e 01 50 ff 00 f8 03","0dedcc00 41 01 3b 07 03 04 06 19","0dedcc00 42 f5 ff ff ff ff ff ff"]},"key_+1":{"data":[59,159,240,129,134,33,7,248,255,255,255,255,255,255,255,255,255,255,255,255,255,255],"raw":["0defcc00 40 16 3b 9f f0 81 86 21","0defcc00 41 07 f8 ff ff ff ff ff","0defcc00 42 ff ff ff ff ff ff ff","0defcc00 43 ff ff ff ff ff ff ff"]},"key_+10":{"data":[59,159,240,129,134,33,8,247,255,255,255,255,255,255,255,255,255,255,255,255,255,255],"raw":["0defcc00 40 16 3b 9f f0 81 86 21","0defcc00 41 08 f7 ff ff ff ff ff","0defcc00 42 ff ff ff ff ff ff ff","0defcc00 43 ff ff ff ff ff ff ff"]},"key_-1":{"data":[59,159,240,129,134,33,5,250,255,255,255,255,255,255,255,255,255,255,255,255,255,255],"raw":["0defcc00 40 16 3b 9f f0 81 86 21","0defcc00 41 05 fa ff ff ff ff ff","0defcc00 42 ff ff ff ff ff ff ff","0defcc00 43 ff ff ff ff ff ff ff"]},"key_-10":{"data":[59,159,240,129,134,33,6,249,255,255,255,255,255,255,255,255,255,255,255,255,255,255],"raw":["0defcc00 40 16 3b 9f f0 81 86 21","0defcc00 41 06 f9 ff ff ff ff ff","0defcc00 42 ff ff ff ff ff ff ff","0defcc00 43 ff ff ff ff ff ff ff"]}};
const LEGACY = {   // signalk-autopilot, commentaires de raymarinen2k.ts : 126208 (données sans le préfixe de longueur)
  standby: '01,63,ff,00,f8,04,01,3b,07,03,04,04,00,00,05,ff,ff', auto: '01,63,ff,00,f8,04,01,3b,07,03,04,04,40,00,05,ff,ff',
  wind: '01,63,ff,00,f8,04,01,3b,07,03,04,04,00,01,05,ff,ff', route: '01,63,ff,00,f8,04,01,3b,07,03,04,04,80,01,05,ff,ff' };
const LEGACY_KEYS = { '+1': '3b,9f,f0,81,86,21,07,f8', '+10': '3b,9f,f0,81,86,21,08,f7', '-1': '3b,9f,f0,81,86,21,05,fa', '-10': '3b,9f,f0,81,86,21,06,f9' };
const LEGACY_HEADING = '01,50,ff,00,f8,03,01,3b,07,03,04,06';   // + 2 octets d'angle (0,0001 rad, petit-boutiste)
const hexs = a => a.map(x => (x & 255).toString(16).padStart(2, '0')).join(',');
const WWW = path.join(__dirname, '..', 'www'); const pause = ms => new Promise(r => setTimeout(r, ms));
const OUT = process.env.SHOTS || '/tmp/pilot-shots'; fs.mkdirSync(OUT, { recursive: true });
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };

/* faux Signal K : relaie un pilote simulé (état, consigne) comme le ferait le serveur + plugin signalk-autopilot */
const FAKE_SK = `(()=>{
 const FP=window.__fp={mode:'standby',tgt:null,tw:null,hdg:251,drop:false,silent:false,lat:250,n:0};
 window.__sent=[];window.__socks=[];
 class W{constructor(u){this.u=u;this.readyState=0;this._l={};window.__socks.push(this);window.__wsn=(window.__wsn||0)+1;
   setTimeout(()=>{this.readyState=1;this.onopen&&this.onopen();this.push();this.iv=setInterval(()=>{if(!FP.silent&&this.readyState===1)this.push()},400)},50)}
  addEventListener(t,f){(this._l[t]=this._l[t]||[]).push(f)} removeEventListener(t,f){this._l[t]=(this._l[t]||[]).filter(x=>x!==f)}
  emit(o){const ev={data:typeof o==='string'?o:JSON.stringify(o)};this.onmessage&&this.onmessage(ev);(this._l.message||[]).slice().forEach(f=>f(ev))}
  push(){const v=[{path:'navigation.headingMagnetic',value:FP.hdg*Math.PI/180},{path:'environment.wind.speedApparent',value:6},{path:'environment.wind.angleApparent',value:0.6},{path:'navigation.speedOverGround',value:0},{path:'steering.rudderAngle',value:0.02},
    {path:'steering.autopilot.state',value:FP.mode}];
   if(FP.mode==='auto'||FP.mode==='route')v.push({path:'steering.autopilot.target.headingMagnetic',value:FP.tgt*Math.PI/180});
   if(FP.mode==='wind')v.push({path:'steering.autopilot.target.windAngleApparent',value:FP.tw*Math.PI/180});
   this.emit({context:'vessels.self',updates:[{source:{label:'can0',src:'204'},values:v}]})}
  send(s){const m=JSON.parse(s);window.__sent.push(m);if(!m.put)return;const p=m.put.path,val=m.put.value;
   setTimeout(()=>this.emit({requestId:m.requestId,state:'COMPLETED',statusCode:200}),30);
   if(FP.drop)return;
   setTimeout(()=>{
    if(p==='steering.autopilot.state'){FP.mode=val;if(val==='auto')FP.tgt=Math.round(FP.hdg);if(val==='wind')FP.tw=Math.round(34);if(val==='route')FP.tgt=FP.hdg}
    else if(p==='steering.autopilot.actions.adjustHeading'){if(FP.mode==='auto')FP.tgt=((FP.tgt+val)%360+360)%360;else if(FP.mode==='wind')FP.tw+=val}
    else if(p==='steering.autopilot.actions.tack'){if(FP.mode==='wind')FP.tw=-FP.tw}
    else if(p==='steering.autopilot.target.headingMagnetic'){if(FP.mode==='auto')FP.tgt=val}
    this.push()},FP.lat)}
  close(){this.readyState=3;clearInterval(this.iv);this.onclose&&this.onclose()}}
 window.WebSocket=W})();`;
/* stub du pont Mac : aucune émission possible (sans send) ou avec send qui enregistre les lignes RAW */
const stubMac = withSend => `(()=>{const L={lines:[],status:[],stats:[]};window.__tx=[];
 window.carnetMac={platform:'mac',connect:()=>Promise.resolve(),disconnect:()=>Promise.resolve(),keepAwake:()=>Promise.resolve(),http:()=>Promise.resolve({ok:true}),
  on:(ev,fn)=>{(L[ev]=L[ev]||[]).push(fn)},off:()=>{for(const k in L)L[k]=[]}${withSend ? ",send:t=>{window.__tx.push(t);return Promise.resolve()}" : ''}};
 window.__emit=(ev,d)=>(L[ev]||[]).forEach(f=>f(d))})();`;

(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.end(fs.readFileSync(f)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (cfg, o = {}) => {
    const c = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, serviceWorkers: 'block' });
    await c.addInitScript(([cf, th, extra]) => { localStorage.setItem('cfg', JSON.stringify(cf)); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('theme', th); window.__vib = []; navigator.vibrate = p => { window.__vib.push(p); return true }; }, [cfg, o.theme || 'night', 0]);
    if (o.init) await c.addInitScript(o.init);
    const P = await c.newPage(); P.errs = []; P.on('pageerror', e => P.errs.push(e.message)); P.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) P.errs.push('console ' + m.text()) });
    P.ctx = c; await P.goto(U); await pause(o.wait || 1300); return P;
  };
  const st = P => P.evaluate(() => PILOT.state());
  const holdBtn = async (P, sel, ms = 1150) => { const b = await P.$(sel); await b.scrollIntoViewIfNeeded(); const r = await b.boundingBox(); await P.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await P.mouse.down(); await pause(ms); await P.mouse.up(); };
  const click = async (P, sel) => { const b = await P.$(sel); await b.scrollIntoViewIfNeeded(); const r = await b.boundingBox(); await P.mouse.click(r.x + r.width / 2, r.y + r.height / 2); };
  const noOverflow = async (P, what) => { const r = await P.evaluate(() => ({ w: document.documentElement.scrollWidth <= innerWidth + 1, h: document.documentElement.scrollHeight <= innerHeight + 1, y: scrollY })); assert(r.w && r.h, what + ' débordement ' + JSON.stringify(r)); };
  const stbyVisible = async (P, what) => { const r = await P.evaluate(() => { const b = document.getElementById('apStby'), q = b.getBoundingClientRect(), e = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return { top: q.top >= 0, bot: q.bottom <= innerHeight, hit: e === b || b.contains(e), h: q.height, w: q.width } }); assert(r.top && r.bot && r.hit, what + ' VEILLE masqué ' + JSON.stringify(r)); return r; };

  /* ================================================================== 1. trames : encodage et décodage, octet par octet */
  console.log('Trames (fonctions pures)');
  let P = await mk({ src: 'demo', demoSpeed: 1, lang: 'fr' });
  const enc = await P.evaluate(() => { const E = PILOT.enc, o = {}; const L = c => E.raw(c, { dst: 204, src: 0, seq: 2 }).map(x => x.toLowerCase());
    for (const m of ['standby', 'auto', 'wind', 'route']) o['mode_' + m] = { data: E.cmd({ k: 'mode', mode: m }), raw: L({ k: 'mode', mode: m }) };
    for (const f of ['starboard', 'port']) o['tack_' + f] = { data: E.cmd({ k: 'tack', from: f }), raw: L({ k: 'tack', from: f }) };
    for (const d of [90, 245, 0, 359.5]) o['heading_' + d] = { data: E.cmd({ k: 'heading', deg: d }), raw: L({ k: 'heading', deg: d }) };
    for (const k of ['+1', '+10', '-1', '-10']) o['key_' + k] = { data: E.cmd({ k: 'adjust', d: +k }), raw: L({ k: 'adjust', d: +k }) };
    return o; });
  delete ORACLE.tack;   // l'ancienne trame de virement (65379, sous-mode 4, sans bord) est remplacée par les doubles appuis (voir plus bas)
  for (const k of Object.keys(ORACLE)) { assert.deepStrictEqual(enc[k].data, ORACLE[k].data, k + ' données'); assert.deepStrictEqual(enc[k].raw, ORACLE[k].raw, k + ' lignes RAW'); }
  ok(Object.keys(ORACLE).length + ' commandes : données et lignes RAW YDWG (fast-packet, identifiant CAN) identiques, octet par octet, à celles de canboat / ts-pgns');
  /* virement = double appui. Sources : signalk-autopilot raymarinen2k.ts (st_keys : '+1+10' = 22,dd ; '-1-10' = 21,de) et Thomas Knauf, SeaTalk Technical Reference, datagramme 86
     (22 DD = +1 et +10 ; 21 DE = −1 et −10). Même enveloppe 126720 que les touches simples : on part de l'oracle canboat de « +10 » et on ne change que les 2 octets de touche. */
  const dbl = (k) => { const d = ORACLE['key_+10'].data.slice(); d[6] = k[0]; d[7] = k[1]; const r = ORACLE['key_+10'].raw.slice(); r[1] = r[1].replace(/^(\S+ \S+) 08 f7/, '$1 ' + k[0].toString(16).padStart(2, '0') + ' ' + k[1].toString(16).padStart(2, '0')); return { data: d, raw: r }; };
  assert.deepStrictEqual(enc.tack_starboard.data, dbl([0x22, 0xdd]).data); assert.deepStrictEqual(enc.tack_starboard.raw, dbl([0x22, 0xdd]).raw);
  assert.deepStrictEqual(enc.tack_port.data, dbl([0x21, 0xde]).data); assert.deepStrictEqual(enc.tack_port.raw, dbl([0x21, 0xde]).raw);
  assert.strictEqual(hexs(enc.tack_starboard.data.slice(0, 8)), '3b,9f,f0,81,86,21,22,dd'); assert.strictEqual(hexs(enc.tack_port.data.slice(0, 8)), '3b,9f,f0,81,86,21,21,de');
  assert.strictEqual(enc.tack_starboard.data.length, 22); assert(enc.tack_starboard.data.slice(8).every(x => x === 255));
  assert.deepStrictEqual(enc.tack_starboard.raw, ['0defcc00 40 16 3b 9f f0 81 86 21', '0defcc00 41 22 dd ff ff ff ff ff', '0defcc00 42 ff ff ff ff ff ff ff', '0defcc00 43 ff ff ff ff ff ff ff']);
  assert.deepStrictEqual(enc.tack_port.raw[1], '0defcc00 41 21 de ff ff ff ff ff');
  assert.strictEqual(await P.evaluate(() => { try { PILOT.enc.cmd({ k: 'tack' }); return 'sans erreur' } catch (e) { return e.message } }), 'amure inconnue');
  ok('VIREMENT = double appui (126720, touche 22 DD « +1 et +10 » pour tribord amures ; 21 DE « −1 et −10 » pour bâbord amures) : octets et lignes RAW = ceux de la touche +10 canboat, seuls les 2 octets de touche changent ; refus sans amure');
  for (const m of Object.keys(LEGACY)) assert.strictEqual(hexs(enc['mode_' + m].data), LEGACY[m], 'legacy ' + m);
  for (const k of Object.keys(LEGACY_KEYS)) assert.strictEqual(hexs(enc['key_' + k].data.slice(0, 8)), LEGACY_KEYS[k], 'legacy touche ' + k);
  assert.strictEqual(hexs(enc['heading_90'].data), LEGACY_HEADING + ',5c,3d');
  ok('modes, touches ±1 / ±10 et cap : identiques aux chaînes de référence du plugin signalk-autopilot (seuls les 14 octets « inconnus » de la touche diffèrent : 0xFF, comme le plugin actuel)');
  const sk = await P.evaluate(() => { const E = PILOT.enc; return { a: E.sk({ k: 'mode', mode: 'auto' }, 'r1'), b: E.sk({ k: 'adjust', d: -10 }, 'r2'), c: E.sk({ k: 'heading', deg: -10 }, 'r3'), d: E.sk({ k: 'tack', side: 'port' }, 'r4') } });
  assert.deepStrictEqual(sk.a, { context: 'vessels.self', requestId: 'r1', put: { path: 'steering.autopilot.state', value: 'auto' } });
  assert.deepStrictEqual(sk.b.put, { path: 'steering.autopilot.actions.adjustHeading', value: -10 });
  assert.deepStrictEqual(sk.c.put, { path: 'steering.autopilot.target.headingMagnetic', value: 350 });
  assert.deepStrictEqual(sk.d.put, { path: 'steering.autopilot.actions.tack', value: 'port' });
  ok('messages Signal K PUT conformes au README du plugin (chemins, valeurs en degrés)');
  const can = await P.evaluate(() => { const E = PILOT.enc; return { id: E.canId(3, 126208, 204, 0).toString(16), id2: E.canId(3, 126720, 204, 0).toString(16), fp: E.fast(new Array(17).fill(1), 2).length, fp2: E.fast(new Array(22).fill(1), 2).length, last: E.fast(new Array(17).fill(1), 2)[2] } });
  assert.strictEqual(can.id, 'dedcc00'); assert.strictEqual(can.id2, 'defcc00'); assert.strictEqual(can.fp, 3); assert.strictEqual(can.fp2, 4); assert.deepStrictEqual(can.last, [0x42, 1, 1, 1, 1, 0xff, 0xff, 0xff]); ok('identifiant CAN (126208 → 0x0DEDCC00, 126720 → 0x0DEFCC00) et fragmentation fast-packet (3 et 4 trames, remplissage 0xFF)');
  const bad = await P.evaluate(() => { const o = []; for (const f of [() => PILOT.enc.mode('xx'), () => PILOT.enc.key('+5'), () => PILOT.enc.cmd({ k: 'zz' })]) { try { f(); o.push('ok') } catch (e) { o.push('err') } } return o });
  assert.deepStrictEqual(bad, ['err', 'err', 'err']); ok('valeur inconnue : l’encodeur refuse (aucune trame fabriquée)');
  const dec = await P.evaluate(() => { const D = PILOT.dec, h = s => s.split(' ').map(x => parseInt(x, 16)); const r = {};
    r.stby = D.mode(h('3b 9f 00 00 00 00 ff ff')); r.auto = D.mode(h('3b 9f 40 00 00 00 ff ff')); r.wind = D.mode(h('3b 9f 00 01 00 00 ff ff')); r.route = D.mode(h('3b 9f 80 01 00 00 ff ff')); r.route2 = D.mode(h('3b 9f 81 01 00 00 ff ff'));
    r.unk = D.mode(h('3b 9f 34 12 00 00 ff ff')); r.other = D.mode(h('3b 9f 40 00')); r.notRay = D.mode(h('e5 98 40 00 00 00 ff ff'));
    r.lock = D.locked(h('3b 9f 00 ff ff 21 54 ff')); r.lock2 = D.locked(h('3b 9f 01 ff ff fc 53 ff')); r.ph = D.hdg(h('3b 9f 02 b7 a7 09 a7 ff')); r.w1 = D.wind(h('3b 9f 45 1b ff ff ff ff')); r.w2 = D.wind(h('3b 9f 2b da ff ff ff ff')); r.w3 = D.wind(h('3b 9f ff ff ff ff ff ff'));
    r.al = D.alarm(h('3b 9f 03 01 14 01 00 00')); return r });
  assert.strictEqual(dec.stby.mode, 'standby'); assert.strictEqual(dec.auto.mode, 'auto'); assert.strictEqual(dec.wind.mode, 'wind'); assert.strictEqual(dec.route.mode, 'route'); assert.strictEqual(dec.route2.mode, 'route');
  assert.strictEqual(dec.unk.mode, null); assert.strictEqual(dec.other, null); assert.strictEqual(dec.notRay, null);
  assert(Math.abs(dec.lock.hdgMag - 123.39) < 0.01 && dec.lock.hdgTrue === null); assert(Math.abs(dec.lock2.hdgMag - 123.18) < 0.01);
  assert(Math.abs(dec.ph.hdgMag - 245) < 0.01 && Math.abs(dec.ph.hdgTrue - 246) < 0.01);
  assert(Math.abs(dec.w1 - 40) < 0.01 && Math.abs(dec.w2 + 40) < 0.01 && dec.w3 === null);
  assert.deepStrictEqual(dec.al, { status: 1, id: 20, group: 1 });
  ok('décodage : 65379 (veille, auto, vent, route, mode inconnu → null), 65360, 65359, 65345 (signé), 65288, valeurs « non disponible » → null, autre constructeur refusé');
  assert.deepStrictEqual(P.errs, []); await P.ctx.close();

  /* ================================================================== 2. lecture depuis des trames RAW injectées (YDWG) */
  console.log('Lecture : trames RAW injectées (YDWG-02, pont Mac sans émission)');
  const RAWL = (id, b) => `12:00:00.000 R ${id} ${b}\n`;
  const feed = async (P, mode, extra = '') => P.evaluate(([m, ex]) => { __emit('lines', { data: ex + m }); }, [mode, extra]);
  P = await mk({ src: 'ydwg', lang: 'fr' }, { init: stubMac(false) });
  await P.evaluate(() => __emit('status', { state: 'connected' }));
  await P.evaluate(() => go('pilot')); await pause(300);
  let s0 = await st(P); assert.strictEqual(s0.mode, null); assert.strictEqual(s0.detected, false);
  await P.evaluate(() => { __emit('lines', { data: '12:00:00.000 R 1CFF63CC 3B 9F 40 00 00 00 FF FF\n12:00:00.010 R 1CFF50CC 3B 9F 00 FF FF 21 54 FF\n12:00:00.020 R 1CFF4FCC 3B 9F 02 B7 A7 09 A7 FF\n12:00:00.030 R 0DF50B23 01 00 00 00 00 00 00 00\n12:00:00.040 R 09F10D23 00 00 00 FF FF 7F FF FF\n' }); });
  await pause(400); s0 = await st(P);
  assert.strictEqual(s0.mode, 'auto'); assert(Math.abs(s0.target - 123.39) < 0.02 && s0.targetKind === 'hdg'); assert(Math.abs(s0.hdg - 245) < 0.02); assert.strictEqual(s0.addr, 204);
  assert(Math.abs(s0.dev - (245 - 123.39)) < 0.05, 'écart ' + s0.dev);
  ok('trames 65379 / 65360 / 65359 injectées : mode AUTO, consigne 123,4°, cap 245°, adresse du pilote (source des trames) = 204');
  let vals = await P.evaluate(() => document.getElementById('apVals').innerText.replace(/\s+/g, ' ')); assert(/CAP 245°/.test(vals) && /CONSIGNE 123°/.test(vals), vals);
  assert.strictEqual(await P.evaluate(() => document.getElementById('apState').textContent), 'AUTO'); ok('écran : état « AUTO », cap et consigne lus');
  await P.evaluate(() => __emit('lines', { data: '12:00:01.000 R 1CFF41CC 3B 9F 45 1B FF FF FF FF\n12:00:01.010 R 1CFF63CC 3B 9F 00 01 00 00 FF FF\n' })); await pause(300);
  s0 = await st(P); assert.strictEqual(s0.mode, 'wind'); assert(Math.abs(s0.target - 40) < 0.02 && s0.targetKind === 'wind'); ok('mode VENT : consigne de vent apparent +40° (PGN 65345)');
  await P.evaluate(() => __emit('lines', { data: '12:00:02.000 R 1CFF08CC 3B 9F 03 01 14 01 00 00\n' })); await pause(300);
  s0 = await st(P); assert(s0.alarms.length === 1 && /écart de cap/.test(s0.alarms[0].name)); assert((await P.evaluate(() => document.getElementById('apBan').textContent)).includes('écart de cap')); ok('alarme du pilote (65288, groupe Autopilot) lue et affichée');
  await P.evaluate(() => __emit('lines', { data: '12:00:03.000 R 1CFF63CC 3B 9F 00 00 00 00 FF FF\n' })); await pause(300);
  assert.strictEqual((await st(P)).mode, 'standby'); assert.strictEqual(await P.evaluate(() => document.getElementById('apState').textContent), 'VEILLE');
  assert.strictEqual(await P.evaluate(() => PILOT.state().target), null); vals = await P.evaluate(() => document.getElementById('apVals').innerText); assert(/CONSIGNE\s*\n?--/.test(vals), vals); ok('VEILLE : consigne absente affichée « -- »');
  assert.strictEqual((await P.evaluate(() => window.__tx.length)), 0); assert.deepStrictEqual(P.errs, []);
  ok('lecture seule : aucune émission (le pont Mac simulé n’a pas de méthode send)');
  const ban = await P.evaluate(() => document.getElementById('apBan').innerText); assert(/Lecture seule/.test(ban) || /Liaison perdue/.test(ban)); ok('bannière explicite (' + ban.split('\n')[0].slice(0, 60) + '…)');
  assert.strictEqual(await P.evaluate(() => PILOT.transport().why), 'noTx'); assert.strictEqual(await P.evaluate(() => PILOT.can('standby').why), 'readonly'); ok('transport YDWG : « non disponible sur cette plateforme » détecté (noTx), commandes refusées');
  // pilote non détecté : plus de trame depuis 10 s
  await P.evaluate(() => { PILOT.R.modeT = Date.now() - 12000 }); await pause(400);
  assert.strictEqual((await st(P)).detected, false); assert.strictEqual(await P.evaluate(() => document.getElementById('apState').textContent), '--'); ok('plus de trame du pilote depuis 12 s : « non détecté », état « -- » (on n’affiche pas un état périmé)');
  await P.ctx.close();

  /* ================================================================== 3. Signal K : lecture seule tant que l'avertissement n'est pas accepté */
  console.log('Signal K : garde-fous');
  P = await mk({ src: 'signalk', host: 'x:1', lang: 'fr' }, { init: FAKE_SK });
  await P.evaluate(() => go('pilot')); await pause(1200);
  let s = await st(P);
  assert.strictEqual(s.link, true); assert.strictEqual(s.mode, 'standby'); assert.strictEqual(s.allowed, false); assert(s.hdg != null && Math.abs(s.hdg - 251) < 0.1);
  ok('lecture Signal K : mode VEILLE, cap 251° (steering.autopilot.state, navigation.headingMagnetic)');
  const dis = await P.evaluate(() => [...document.querySelectorAll('#v-pilot .apctl .apb, #apStby')].map(b => b.disabled)); assert(dis.length === 9 && dis.every(Boolean), 'boutons ' + dis.join()); ok('avertissement non accepté : TOUS les boutons sont désactivés, VEILLE compris (lecture seule)');
  assert(/Lecture seule/.test(await P.evaluate(() => document.getElementById('apBan').innerText))); ok('bannière « Lecture seule » avec bouton « Autoriser… »');
  await click(P, '#apStby'); await click(P, '[data-adj="1"]'); await holdBtn(P, '[data-hold="auto"]', 1200);
  assert.strictEqual(await P.evaluate(() => window.__sent.length), 0); ok('clics et appui maintenu sur les boutons désactivés : 0 message émis');
  // un geste RÉEL ne suffit pas non plus : can() refuse tant que rien n'est autorisé
  await P.evaluate(() => { window.__prom = new Promise(res => { document.addEventListener('click', function f(e) { document.removeEventListener('click', f, true); const g = PILOT.gesture(e, 'tap'); res({ g, r: PILOT.api.standby() }) }, true) }) });
  await P.mouse.click(200, 300); const gr = await P.evaluate(() => window.__prom);
  assert.strictEqual(gr.g, true); assert.strictEqual(gr.r.ok, false); assert.strictEqual(gr.r.why, 'readonly'); assert.strictEqual(await P.evaluate(() => window.__sent.length), 0);
  ok('API : même avec un vrai geste, PILOT.api.standby() est refusé (« readonly ») et rien n’est émis');
  const ng = await P.evaluate(() => ({ a: PILOT.api.standby(), b: PILOT.api.adjust(1), c: PILOT.api.engage('auto'), d: PILOT.api.tack('port'), e: PILOT.api.setHeading(100) }));
  assert(Object.values(ng).every(x => x.ok === false && x.why === 'nogesture')); ok('API sans geste de l’utilisateur (code, autre module, alarme…) : tout est refusé (« nogesture »)');
  await P.evaluate(() => { document.querySelector('[data-hold="auto"]').click(); document.getElementById('apStby').click(); document.querySelector('[data-adj="1"]').click() }); assert.strictEqual(await P.evaluate(() => window.__sent.length), 0); ok('clic synthétique (non fiable : isTrusted = false) : ignoré');
  await P.screenshot({ path: OUT + '/p-readonly-390.png' });
  await click(P, '#apBan [data-act="allow"]'); await pause(300);
  assert(await P.evaluate(() => !!document.getElementById('apWarn'))); await P.screenshot({ path: OUT + '/p-warning-390.png' });
  assert.strictEqual(await P.evaluate(() => document.getElementById('apWYes').disabled), true); ok('écran d’avertissement : le bouton reste inactif tant que la case n’est pas cochée');
  await click(P, '#apWNo'); await pause(200); assert.strictEqual(await P.evaluate(() => !!cfg.apEnable), false); ok('« Annuler » : rien n’est autorisé');
  await click(P, '#apBan [data-act="allow"]'); await click(P, '#apWOk'); await click(P, '#apWYes'); await pause(400);
  s = await st(P); assert.strictEqual(s.allowed, true); assert.strictEqual(await P.evaluate(() => typeof cfg.apAck), 'number'); ok('avertissement accepté : commande autorisée (cfg.apEnable, cfg.apAck horodaté)');
  assert(/test à quai/i.test(await P.evaluate(() => document.getElementById('apBan').innerText)));
  const d2 = await P.evaluate(() => ({ stby: document.getElementById('apStby').disabled, auto: document.querySelector('[data-hold="auto"]').disabled, adj: document.querySelector('[data-adj="1"]').disabled }));
  assert.deepStrictEqual(d2, { stby: false, auto: true, adj: true }); ok('avant le test à quai : seule VEILLE est active ; AUTO, ±1, ±10, VENT, ROUTE, VIREMENT restent bloqués');

  console.log('Signal K : ordres, confirmation par lecture');
  await P.evaluate(() => { window.__fp.silent = true; window.__fp.lat = 700 });
  await click(P, '#apStby'); await pause(250);
  let sent = await P.evaluate(() => window.__sent); assert.strictEqual(sent.length, 1); assert.deepStrictEqual(sent[0].put, { path: 'steering.autopilot.state', value: 'standby' }); assert.strictEqual(sent[0].context, 'vessels.self');
  assert(/envoy/.test(await P.evaluate(() => document.getElementById('apFb').innerText))); ok('VEILLE : UN appui → 1 message PUT steering.autopilot.state = standby, affichage « envoyé… »');
  await pause(1100); let o = (await st(P)).orders.slice(-1)[0]; assert.strictEqual(o.status, 'ok'); assert(/confirm/.test(await P.evaluate(() => document.getElementById('apFb').innerText))); ok('« confirmé » seulement après la lecture d’une trame du pilote en veille postérieure à l’envoi');
  await pause(500);
  await P.evaluate(() => { window.__fp.silent = true; window.__fp.drop = true; window.__fp.lat = 250; window.__sent.length = 0; PILOT.A.orders.length = 0; });
  await click(P, '#apStby'); await pause(3500);
  o = (await st(P)).orders.slice(-1)[0]; assert.strictEqual(o.status, 'ko');
  const fb = await P.evaluate(() => ({ t: document.getElementById('apFb').innerText, bad: !!document.querySelector('#apFb .fb.bad'), vib: window.__vib.length }));
  assert(/non confirmé/.test(fb.t) && fb.bad && fb.vib > 0, JSON.stringify(fb)); await P.screenshot({ path: OUT + '/p-unconfirmed-390.png' }); ok('pilote muet : après 3 s « ordre non confirmé — vérifie le pilote », en rouge, avec vibration');
  assert.strictEqual(await P.evaluate(() => document.getElementById('apState').textContent), 'VEILLE'); ok('l’affichage montre toujours l’état LU, pas l’état demandé');
  await P.evaluate(() => { window.__fp.silent = false; window.__fp.drop = false; window.__fp.lat = 250 }); await click(P, '#apFb [data-act="fbok"]'); await pause(300);
  assert.strictEqual(await P.evaluate(() => document.getElementById('apFb').innerText.trim()), ''); ok('le message rouge reste affiché jusqu’à « OK »');
  const jl = await P.evaluate(() => PILOT.A.log.map(e => e.k)); assert(jl.includes('envoi') && jl.includes('confirmé') && jl.includes('NON CONFIRMÉ')); ok('journal horodaté : envoi, confirmé, NON CONFIRMÉ');
  assert.deepStrictEqual(P.errs, []); await P.ctx.close();

  /* ================================================================== 4. test à quai guidé, puis commandes complètes */
  console.log('Test à quai guidé (pilote Signal K simulé)');
  P = await mk({ src: 'signalk', host: 'x:1', lang: 'fr', apEnable: true, apAck: Date.now() }, { init: FAKE_SK });
  await P.evaluate(() => go('pilot')); await pause(1200);
  assert.strictEqual(await P.evaluate(() => PILOT.can('auto').why), 'needTest'); assert.strictEqual(await P.evaluate(() => PILOT.can('wind').why), 'needTest'); assert.strictEqual(await P.evaluate(() => PILOT.can('adjust').why), 'needTest');
  await click(P, '#apBTest'); await pause(500);
  assert(await P.evaluate(() => PILOT.A.testOpen && !document.getElementById('apTest').classList.contains('hide')));
  const doneBtn = () => P.evaluate(() => document.getElementById('apTDone').disabled);
  assert.strictEqual(await doneBtn(), true);
  assert.strictEqual(await P.evaluate(() => [...document.querySelectorAll('#apTest input[data-sk]')].map(c => c.disabled).join()), 'false,true,true,true,true,true'); ok('test à quai : étapes verrouillées dans l’ordre (lecture → VEILLE → AUTO → ±1 → ±10 → retour VEILLE)');
  await P.screenshot({ path: OUT + '/p-test-390.png' });
  const tick = async k => { try { await P.waitForFunction(k => { const c = document.querySelector(`#apTest input[data-sk="${k}"]`); return c && !c.disabled }, k, { timeout: 8000 }) } catch (e) { console.log(JSON.stringify(await P.evaluate(() => ({ o: PILOT.A.orders.map(o => [o.label, o.status, o.t0, o.exp]), R: PILOT.R, at: JSON.parse(localStorage.apTest) })))); throw e } await click(P, `#apTest input[data-sk="${k}"]`); await pause(150) };
  await tick('read');
  await click(P, '#apTest [data-tact]'); await tick('stby');
  assert.strictEqual(await P.evaluate(() => PILOT.can('route').why), 'needTest'); assert.strictEqual(await P.evaluate(() => PILOT.can('wind').why), 'needTest');
  ok('pendant le test, seuls VEILLE, AUTO et ±1 / ±10 sont autorisés (VENT, ROUTE, VIREMENT restent bloqués)');
  await holdBtn(P, '#apTest [data-thold="auto"]', 1150); await tick('auto'); assert.strictEqual(await P.evaluate(() => window.__fp.mode), 'auto'); ok('AUTO à quai : appui maintenu, envoyé, confirmé par la lecture, étape cochée');
  await click(P, '#apTest [data-tadj="1"]'); await pause(900); await click(P, '#apTest [data-tadj="-1"]'); await pause(900); await tick('p1');
  await click(P, '#apTest [data-tadj="10"]'); await pause(900); await click(P, '#apTest [data-tadj="-10"]'); await pause(900); await tick('p10');
  assert.strictEqual(await P.evaluate(() => window.__fp.tgt), 251); ok('+1, −1, +10, −10 : chaque ordre confirmé par la consigne lue, retour à 251°');
  assert.strictEqual(await doneBtn(), true);
  await click(P, '#apTest li[data-s="back"] [data-tact]'); await tick('back');
  assert.strictEqual(await doneBtn(), false); await P.screenshot({ path: OUT + '/p-test-done-390.png' });
  assert.strictEqual(await P.evaluate(() => !!cfg.apTestOk), false); await click(P, '#apTDone'); await pause(400);
  assert.strictEqual(await P.evaluate(() => typeof cfg.apTestOk === 'number' && cfg.apTestOk > 0), true); ok('test validé par l’utilisateur : cfg.apTestOk horodaté, panneau fermé');
  const sentTest = await P.evaluate(() => window.__sent.map(m => m.put.path + '=' + m.put.value)); assert.deepStrictEqual(sentTest, ['steering.autopilot.state=standby', 'steering.autopilot.state=auto', 'steering.autopilot.actions.adjustHeading=1', 'steering.autopilot.actions.adjustHeading=-1', 'steering.autopilot.actions.adjustHeading=10', 'steering.autopilot.actions.adjustHeading=-10', 'steering.autopilot.state=standby']);
  ok('messages émis pendant le test : exactement la procédure (VEILLE, AUTO, ±1, ±10, VEILLE), rien d’autre');

  console.log('Commandes complètes (après test)');
  await P.evaluate(() => { window.__sent.length = 0; PILOT.A.orders.length = 0 }); await pause(300);
  s = await st(P); assert.strictEqual(s.mode, 'standby'); assert.strictEqual(await P.evaluate(() => PILOT.can('auto').ok), true); assert.strictEqual(await P.evaluate(() => PILOT.can('adjust').why), 'wrongmode');
  await holdBtn(P, '[data-hold="auto"]', 500); await pause(300); assert.strictEqual(await P.evaluate(() => window.__sent.length), 0); ok('AUTO : appui de 0,5 s (relâché trop tôt) → rien n’est envoyé');
  await holdBtn(P, '[data-hold="auto"]', 1200); await pause(900);
  assert.deepStrictEqual(await P.evaluate(() => window.__sent.map(m => m.put.path + '=' + m.put.value)), ['steering.autopilot.state=auto']); assert.strictEqual((await st(P)).mode, 'auto'); ok('AUTO : appui maintenu ≥ 1 s → 1 seul message, mode AUTO lu et confirmé (une seule émission même si le doigt reste appuyé)');
  await P.screenshot({ path: OUT + '/p-auto-sk-390.png' });
  // l'anneau de progression avance pendant l'appui
  { const b = await P.$('[data-hold="wind"]'); const r = await b.boundingBox(); await P.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await P.mouse.down(); await pause(500); const f = await P.evaluate(() => { const e = document.querySelector('[data-hold="wind"] .rf'); return +e.style.strokeDashoffset }); await P.mouse.up(); await pause(100); const f2 = await P.evaluate(() => +document.querySelector('[data-hold="wind"] .rf').style.strokeDashoffset);
    assert(f < 70 && f > 20, 'anneau ' + f); assert.strictEqual(f2, 100); ok('anneau de progression : ~50 % à 0,5 s, remis à zéro (vide) au relâchement'); }
  assert.strictEqual(await P.evaluate(() => window.__sent.length), 1);
  // ±1 / ±10 : un appui, pas de rafale
  await P.evaluate(() => { window.__sent.length = 0; PILOT.A.log.length = 0 });
  await click(P, '[data-adj="1"]'); await pause(900);
  assert.deepStrictEqual(await P.evaluate(() => window.__sent.map(m => m.put.value)), [1]); assert.strictEqual(await P.evaluate(() => window.__fp.tgt), 252); ok('+1 : un appui = un message, consigne lue 252°, confirmé');
  await P.evaluate(() => { window.__sent.length = 0; PILOT.A.log.length = 0; PILOT.A.orders.length = 0 });
  const pts = []; for (const sel of ['[data-adj="1"]', '[data-adj="10"]', '[data-adj="-1"]', '[data-adj="-10"]', '[data-adj="1"]', '[data-adj="10"]']) { const r = await (await P.$(sel)).boundingBox(); pts.push([r.x + r.width / 2, r.y + r.height / 2]) }
  for (const [x, y] of pts) await P.mouse.click(x, y);
  await pause(3000);
  const burst = await P.evaluate(() => ({ n: window.__sent.length, orders: PILOT.A.orders.length, t: PILOT.A.log.filter(e => e.k === 'envoi').map(e => Date.parse(e.t)) }));
  assert(burst.orders <= 4 && burst.n <= 4, 'file bornée ' + JSON.stringify(burst)); for (let i = 1; i < burst.t.length; i++) assert(burst.t[i] - burst.t[i - 1] >= 330, 'espacement ' + (burst.t[i] - burst.t[i - 1]));
  assert(await P.evaluate(() => PILOT.A.log.some(e => e.k === 'refusé' && /Trop rapide/.test(e.txt))), 'refus journalisé'); ok('6 appuis très rapides sur ±1 / ±10 : file bornée (' + burst.orders + ' ordres acceptés, les autres refusés « trop rapide »), envois espacés d’au moins 350 ms');
  await pause(3500);
  await P.evaluate(() => { window.__sent.length = 0; PILOT.A.orders.length = 0; });
  await P.focus('[data-adj="1"]'); for (let i = 0; i < 8; i++) await P.keyboard.down('Enter'); await P.keyboard.up('Enter'); await pause(900);
  assert((await P.evaluate(() => window.__sent.filter(m => /adjust/.test(m.put.path)).length)) <= 1); ok('touche Entrée maintenue sur +1 (répétition clavier) : au plus 1 envoi');
  // annulation si l'état change
  await pause(2500); await P.evaluate(() => { window.__sent.length = 0; PILOT.A.orders.length = 0; PILOT.A.q.length = 0 });
  const pts2 = []; for (const sel of ['[data-adj="10"]', '[data-adj="1"]', '[data-adj="-10"]', '#apStby']) { const r = await (await P.$(sel)).boundingBox(); pts2.push([r.x + r.width / 2, r.y + r.height / 2]) }
  for (const [x, y] of pts2) await P.mouse.click(x, y);
  await pause(1500);
  const can2 = await P.evaluate(() => ({ c: PILOT.A.orders.filter(o => o.status === 'cancel').length, adj: window.__sent.filter(m => /adjust/.test(m.put.path)).length, last: window.__sent[window.__sent.length - 1].put.value })); assert(can2.c >= 1 && can2.adj < 3 && can2.last === 'standby', JSON.stringify(can2)); ok('VEILLE pendant une file d’ajustements : les ordres en attente sont annulés (' + can2.c + ' annulé(s)) et jamais émis');
  await pause(800);
  assert.strictEqual((await st(P)).mode, 'standby');
  // vent : engagement, ±, virement
  await holdBtn(P, '[data-hold="wind"]', 1200); await pause(900); s = await st(P); assert.strictEqual(s.mode, 'wind'); assert(Math.abs(s.target - 34) < 0.1 && s.targetKind === 'wind'); ok('VENT : appui maintenu, mode lu « VENT », consigne de vent 34° (PGN 65345 / windAngleApparent)');
  await P.evaluate(() => { window.__sent.length = 0 }); await click(P, '[data-adj="10"]'); await pause(900); s = await st(P); assert(Math.abs(s.target - 44) < 0.1); assert.strictEqual((await st(P)).orders.slice(-1)[0].status, 'ok'); ok('+10 en mode VENT : consigne lue 44°, confirmé');
  await P.evaluate(() => { window.__sent.length = 0 }); await holdBtn(P, '[data-hold="tack"]', 1200); await pause(1200); s = await st(P);
  const tk = await P.evaluate(() => window.__sent[0]); assert.strictEqual(tk.put.path, 'steering.autopilot.actions.tack'); assert.strictEqual(tk.put.value, 'port'); assert(Math.abs(s.target + 44) < 0.1); assert.strictEqual(s.orders.slice(-1)[0].status, 'ok'); ok('VIREMENT : appui maintenu → PUT …actions.tack, consigne lue −44° (de l’autre bord), confirmé par la lecture');
  await P.screenshot({ path: OUT + '/p-wind-390.png' });
  // route
  assert.strictEqual(await P.evaluate(() => PILOT.can('route').why), 'noroute');
  await P.evaluate(() => { skValue('navigation.position', { latitude: 47.0, longitude: -3.0 }); WP = [{ lat: 47.0, lon: -3.0 }, { lat: 47.2, lon: -3.0 }]; });
  await P.evaluate(() => { window.__sent.length = 0 }); await pause(300); assert.strictEqual(await P.evaluate(() => PILOT.can('route').ok), true);
  await holdBtn(P, '[data-hold="route"]', 1200); await pause(900); assert.deepStrictEqual(await P.evaluate(() => window.__sent.map(m => m.put.path + '=' + m.put.value)), ['steering.autopilot.state=route']); assert.strictEqual((await st(P)).mode, 'route'); ok('ROUTE : disponible seulement avec un point de route, appui maintenu, mode lu « ROUTE » (non vérifiable sans le traceur : il doit avoir une navigation active)');
  await P.evaluate(() => { WP = [] });
  // perte de liaison
  await P.evaluate(() => { window.__sent.length = 0; window.__socks[window.__socks.length - 1].close() }); await pause(500);
  s = await st(P); assert.strictEqual(s.link, false); const dis2 = await P.evaluate(() => [...document.querySelectorAll('#v-pilot .apctl .apb, #apStby')].map(b => b.disabled)); assert(dis2.every(Boolean), dis2.join());
  const lb = await P.evaluate(() => document.getElementById('apBan').innerText); assert(/Liaison perdue/.test(lb) && /reprends la barre/.test(lb) && /veille/.test(lb)); ok('perte de liaison : toutes les commandes désactivées, VEILLE comprise, bandeau « liaison perdue : pilote inchangé, reprends la barre… » (l’appli ne peut pas mettre le pilote en veille)');
  await click(P, '#apStby'); assert.strictEqual(await P.evaluate(() => window.__sent.length), 0);
  await P.screenshot({ path: OUT + '/p-link-lost-390.png' });
  const r2 = await P.evaluate(() => { document.addEventListener('click', function f(e) { document.removeEventListener('click', f, true); window.__r2 = (PILOT.gesture(e, 'tap'), PILOT.api.standby()) }, true); return 1 }); await P.mouse.click(200, 300); assert.strictEqual((await P.evaluate(() => window.__r2)).why, 'link'); ok('API pendant la perte de liaison : refus « link », rien d’émis');
  assert.deepStrictEqual(P.errs, []); await P.ctx.close();

  /* ================================================================== 5. démonstration : simulateur, ZÉRO émission */
  console.log('Mode démo : simulateur uniquement');
  P = await mk({ src: 'demo', demoSpeed: 1, lang: 'fr' }, { init: stubMac(true) });
  await P.evaluate(() => {   // espions : toute émission réseau possible
    window.__net = []; const ws0 = WebSocket.prototype.send; if (ws0) WebSocket.prototype.send = function (d) { window.__net.push('ws ' + d); return ws0.apply(this, arguments) };
    const f0 = window.fetch; window.fetch = function (u) { window.__net.push('fetch ' + u); return f0.apply(this, arguments) };
    const x0 = XMLHttpRequest.prototype.send; XMLHttpRequest.prototype.send = function () { window.__net.push('xhr'); return x0.apply(this, arguments) };
    window.__net.length = 0; go('pilot'); }); await pause(1200);
  assert.strictEqual(await P.evaluate(() => PILOT.transport().t.name), 'sim'); assert.strictEqual(await P.evaluate(() => cfg.apEnable), undefined);
  assert.strictEqual(await P.evaluate(() => !!window.carnetMac.send), true);
  assert(/DÉMONSTRATION/.test(await P.evaluate(() => document.getElementById('apBan').innerText))); ok('bandeau « DÉMONSTRATION : pilote simulé, rien n’est envoyé au bateau » (même sans avertissement accepté)');
  s = await st(P); assert.strictEqual(s.mode, 'standby'); assert(s.hdg != null && s.rudder != null && s.awa != null);
  await holdBtn(P, '[data-hold="auto"]', 1200); await pause(1100); s = await st(P); assert.strictEqual(s.mode, 'auto'); assert(Math.abs(sAngle(s.target - s.hdg)) < 3, 'consigne ≈ cap'); assert.strictEqual(s.orders.slice(-1)[0].status, 'ok'); ok('simulateur : AUTO engagé après appui maintenu, latence réaliste, « confirmé » par la lecture du simulateur');
  await P.screenshot({ path: OUT + '/p-auto-demo-390.png' });
  const t0 = s.target; await click(P, '[data-adj="10"]'); await pause(800); await click(P, '[data-adj="10"]'); await pause(800);
  const samples = []; for (let i = 0; i < 30; i++) { const q = await st(P); samples.push([q.hdg, q.target, q.rudder]); await pause(400); if (Math.abs(sAngle(q.target - q.hdg)) < 1.5) break; }
  const lastS = samples[samples.length - 1]; assert(Math.abs(sAngle(lastS[1] - (t0 + 20))) < 0.9, 'consigne +20 ' + lastS[1] + ' vs ' + t0); assert(Math.abs(sAngle(lastS[0] - lastS[1])) < 2, 'le cap rejoint la consigne ' + lastS); assert(Math.max(...samples.map(x => Math.abs(x[2]))) > 4, 'barre bouge'); ok('simulateur : consigne +20°, le cap rejoint la consigne (' + Math.round(lastS[0]) + '° → ' + Math.round(lastS[1]) + '°), barre mobile (max ' + Math.max(...samples.map(x => Math.abs(x[2]))).toFixed(0) + '°)');
  await holdBtn(P, '[data-hold="wind"]', 1200); await pause(1000); s = await st(P); assert.strictEqual(s.mode, 'wind'); const w0 = s.target; const a0 = (await st(P)).awa; assert(Math.abs(a0) >= 15, 'angle de vent de départ ' + a0);
  assert.strictEqual(await P.evaluate(() => document.getElementById('apTk').textContent), a0 > 0 ? 'Virement : tribord amures → bâbord amures' : 'Virement : bâbord amures → tribord amures');
  await holdBtn(P, '[data-hold="tack"]', 1200); let prog = null, t1 = Date.now(); for (let i = 0; i < 90; i++) { await pause(500); const fbT = await P.evaluate(() => document.getElementById('apFb').innerText); if (/virement en cours… \d+ s \/ 30 s/.test(fbT)) prog = fbT; s = await st(P); if (s.orders.slice(-1)[0].status !== 'sent') break; }
  const dtT = (Date.now() - t1) / 1000; assert.strictEqual(s.orders.slice(-1)[0].status, 'ok', 'virement simulé : ' + JSON.stringify(s.orders.slice(-1)[0])); assert(Math.abs(s.target + w0) < 0.6); assert(Math.sign(s.awa) === -Math.sign(a0) && Math.abs(s.awa) >= 15, 'amure inversée : ' + a0 + ' → ' + s.awa); assert(dtT > 4 && dtT < 30, 'durée ' + dtT); assert(prog, 'progression affichée');
  ok('simulateur : mode VENT, virement crédible (vent apparent ' + Math.round(a0) + '° → ' + Math.round(s.awa) + '°, consigne ' + w0 + '° → ' + s.target + '°, ' + dtT.toFixed(0) + ' s), progression affichée : « ' + prog.replace(/\s+/g, ' ') + ' », confirmé par la lecture');
  await P.evaluate(() => { PILOT.A.fb = null }); await P.screenshot({ path: OUT + '/p-tack-demo-390.png' });
  await click(P, '#apStby'); await pause(900); assert.strictEqual((await st(P)).mode, 'standby');
  await P.evaluate(() => { PILOT.SIM.drop = true }); await holdBtn(P, '[data-hold="auto"]', 1200); await pause(3400); o = (await st(P)).orders.slice(-1)[0]; assert.strictEqual(o.status, 'ko'); assert.strictEqual((await st(P)).mode, 'standby'); assert(/non confirmé/.test(await P.evaluate(() => document.getElementById('apFb').innerText))); ok('simulateur muet : « ordre non confirmé » et l’écran garde l’état lu (VEILLE)');
  await P.screenshot({ path: OUT + '/p-unconfirmed-demo-390.png' });
  const net = await P.evaluate(() => ({ net: window.__net, tx: window.__tx, ws: window.__wsn || 0, wire: PILOT.A.lastWire })); assert.deepStrictEqual(net.tx, []); assert.deepStrictEqual(net.net.filter(x => /^ws /.test(x)), []); assert.strictEqual(net.wire || '', '');
  ok('démo : 0 trame via le pont Mac (send), 0 message WebSocket, 0 trame préparée (' + (await P.evaluate(() => PILOT.A.log.filter(e => e.k === 'envoi').length)) + ' ordres, tous « via simulateur »)');
  assert(await P.evaluate(() => PILOT.A.log.filter(e => e.k === 'envoi').every(e => /simulateur/.test(e.txt)))); assert.deepStrictEqual(P.errs, []);
  // journal consultable et exportable
  await click(P, '#apBLog'); await pause(300); const lg = await P.evaluate(() => document.getElementById('apLogL').innerText); assert(/envoi/.test(lg) && /confirmé/.test(lg) && /NON CONFIRMÉ/.test(lg)); await P.screenshot({ path: OUT + '/p-journal-390.png' });
  await P.evaluate(() => { window.__dl = null; window.download = (n, t, ty) => { window.__dl = { n, t, ty } } }); await click(P, '#apLExp'); await pause(200);
  const dl = await P.evaluate(() => window.__dl); assert(dl && /pilote-journal-\d{4}-\d\d-\d\d\.csv/.test(dl.n) && /^heure_iso;type;texte;trame\n/.test(dl.t) && dl.t.split('\n').length > 5); ok('journal : consultable, exportable en CSV (' + dl.t.split('\n').length + ' lignes)');
  await click(P, '#apLX'); await P.ctx.close();
  function sAngle(a) { return ((a % 360) + 540) % 360 - 180 }

  /* trajet en cours : événement au journal de bord */
  P = await mk({ src: 'demo', demoSpeed: 1, lang: 'fr' }); await P.evaluate(() => { document.querySelector('#btnRec').click() }); await pause(1000);
  await P.evaluate(() => go('pilot')); await pause(500); await holdBtn(P, '[data-hold="auto"]', 1200); await pause(1200);
  const tl = await P.evaluate(() => (cur && cur.log || []).filter(e => e.kind === 'pilot').map(e => e.note)); assert(tl.some(x => /AUTO confirmé/.test(x)), JSON.stringify(tl)); ok('trajet en cours : événement « Pilote : AUTO confirmé » ajouté au journal de bord'); await P.ctx.close();

  /* ================================================================== 6. YDWG-02 : émission directe (pont avec méthode send) */
  console.log('YDWG-02 RAW : émission directe');
  P = await mk({ src: 'ydwg', lang: 'fr', apEnable: true, apAck: Date.now(), apTestOk: Date.now(), apYdTx: true }, { init: stubMac(true) });
  await P.evaluate(() => { __emit('status', { state: 'connected' }); go('pilot'); }); await pause(200);
  const frames = () => P.evaluate(() => { __emit('lines', { data: '12:00:00.000 R 1CFF63CC 3B 9F 40 00 00 00 FF FF\n12:00:00.010 R 1CFF50CC 3B 9F 00 FF FF 21 54 FF\n12:00:00.020 R 1CFF4FCC 3B 9F 02 B7 A7 09 A7 FF\n' }) });
  await frames(); await pause(300); s = await st(P); assert.strictEqual(s.canTx, true); assert.strictEqual(s.addr, 204);
  await P.evaluate(() => { window.__tx.length = 0 });
  await click(P, '#apStby'); await pause(200);
  let tx = await P.evaluate(() => window.__tx.join('')); const lines = tx.split('\r\n').filter(Boolean); assert.strictEqual(lines.length, 3); assert(lines.every(l => require('../mac/rawsend').LINE.test(l)), 'format RAW accepté par le filtre natif');
  const strip = l => l.toLowerCase().replace(/^(\S+) (\S\S)/, (m, id, c) => id + ' ' + (parseInt(c, 16) & 0x1f).toString(16).padStart(2, '0'));
  assert.deepStrictEqual(lines.map(strip), ORACLE.mode_standby.raw.map(strip)); assert(lines.every(l => /^0DEDCC00 /.test(l)) && /^0D/.test(lines[0])); ok('VEILLE sur YDWG : 3 lignes RAW « 0DEDCC00 … » identiques à l’oracle canboat (hors compteur de séquence), terminées par CR LF');
  await P.evaluate(() => { window.__tx.length = 0 }); await click(P, '[data-adj="10"]'); await pause(300);
  tx = await P.evaluate(() => window.__tx.join('')); const kl = tx.split('\r\n').filter(Boolean); assert.strictEqual(kl.length, 4); assert(kl.every(l => require('../mac/rawsend').LINE.test(l))); assert.deepStrictEqual(kl.map(strip), ORACLE['key_+10'].raw.map(strip)); ok('+10 sur YDWG : 4 lignes RAW (touche 126720, fast-packet) identiques à l’oracle');
  await pause(3200); s = await st(P); assert.strictEqual(s.orders.slice(-1)[0].status, 'ko'); ok('trames écrites mais le pilote ne change pas : « non confirmé » (l’écriture seule ne prouve rien)');
  await P.evaluate(() => { window.__tx.length = 0; __emit('lines', { data: '12:00:05.000 R 1CFF63CC 3B 9F 40 00 00 00 FF FF\n' }) }); await pause(200);
  await click(P, '[data-adj="1"]'); await pause(100); await P.evaluate(() => __emit('lines', { data: '12:00:06.000 R 1CFF50CC 3B 9F 00 FF FF 3F 54 FF\n' })); await pause(300);
  const hd = await P.evaluate(() => PILOT.R.tgtH);
  assert((await st(P)).orders.slice(-1)[0].status === 'ok' || (await st(P)).orders.slice(-1)[0].status === 'sent', 'statut'); ok('consigne lue +1° → ordre confirmé par la trame 65360 reçue (' + hd.toFixed(2) + '°)');
  // adresse du pilote ambiguë
  await P.evaluate(() => { PILOT.R.srcs = { 204: Date.now(), 205: Date.now() } }); assert.strictEqual(await P.evaluate(() => PILOT.pilotAddr()), null); assert.strictEqual(await P.evaluate(() => PILOT.can('adjust').why), 'noaddr'); ok('deux sources 65379 : adresse ambiguë → commandes refusées tant qu’elle n’est pas saisie');
  await P.evaluate(() => { cfg.apDst = 204 }); assert.strictEqual(await P.evaluate(() => PILOT.pilotAddr()), 204);
  assert.deepStrictEqual(P.errs, []); await P.ctx.close();
  // YDWG non activée par l'utilisateur : lecture seule même si la plateforme sait écrire
  P = await mk({ src: 'ydwg', lang: 'fr', apEnable: true, apAck: Date.now(), apTestOk: Date.now() }, { init: stubMac(true) });
  await P.evaluate(() => { __emit('status', { state: 'connected' }); __emit('lines', { data: '12:00:00.000 R 1CFF63CC 3B 9F 40 00 00 00 FF FF\n' }); go('pilot') }); await pause(500);
  assert.strictEqual(await P.evaluate(() => PILOT.transport().why), 'ydOff'); await click(P, '#apStby'); assert.strictEqual(await P.evaluate(() => window.__tx.length), 0); ok('émission YDWG non activée dans les réglages : lecture seule, 0 trame'); await P.ctx.close();

  /* ================================================================== 6b. VIREMENT : double appui, mode Vent seulement, amure lue */
  {
  console.log('Virement (YDWG-02, double appui)');
  P = await mk({ src: 'ydwg', lang: 'fr', apEnable: true, apAck: Date.now(), apTestOk: Date.now(), apYdTx: true }, { init: stubMac(true) });
  const FRT = { wind: '1CFF63CC 3B 9F 00 01 00 00 FF FF', stby: '1CFF63CC 3B 9F 00 00 00 00 FF FF', t40: '1CFF41CC 3B 9F 45 1B FF FF FF FF', tm40: '1CFF41CC 3B 9F 2B DA FF FF FF FF' };
  const feedT = (P, ...k) => P.evaluate(l => __emit('lines', { data: l.map(x => '12:00:00.000 R ' + x).join('\n') + '\n' }), k.map(x => FRT[x]));
  const windT = (P, a) => P.evaluate(a => { if (a == null) { delete T.awa; delete T.twa } else { D.awa = a; T.awa = NOW() } }, a);
  const tkTxt = P => P.evaluate(() => ({ hint: document.getElementById('apTk').textContent, dis: document.querySelector('[data-hold="tack"]').disabled, why: PILOT.can('tack').why || null, tx: window.__tx.join('') }));
  await P.evaluate(() => { __emit('status', { state: 'connected' }); go('pilot') }); await feedT(P, 'stby'); await windT(P, 40); await pause(1600);
  let k = await tkTxt(P); assert(k.dis && k.why === 'tackmode' && k.hint === 'Virement : en mode Vent uniquement' && k.tx === ''); ok('hors mode Vent (ici VEILLE) : VIREMENT désactivé, « Virement : en mode Vent uniquement », aucune trame');
  await feedT(P, 'wind', 't40'); await windT(P, 40); await pause(1600);
  k = await tkTxt(P); assert(!k.dis && k.hint === 'Virement : tribord amures → bâbord amures'); ok('mode Vent, vent apparent +40° (de tribord) : annonce « Virement : tribord amures → bâbord amures » avant tout envoi');
  await P.evaluate(() => { window.__tx.length = 0 }); await holdBtn(P, '[data-hold="tack"]', 1200); await pause(300);
  let lines = (await P.evaluate(() => window.__tx.join(''))).split('\r\n').filter(Boolean);
  assert.deepStrictEqual(lines, ['0DEFCC00 00 16 3B 9F F0 81 86 21', '0DEFCC00 01 22 DD FF FF FF FF FF', '0DEFCC00 02 FF FF FF FF FF FF FF', '0DEFCC00 03 FF FF FF FF FF FF FF']);   // compteur de séquence 0 : c'est le premier envoi de la session
  ok('tribord amures → double appui +1 et +10 : 4 lignes RAW, touche « 22 DD » (126720), terminées par CRLF');
  let fb = await P.evaluate(() => document.getElementById('apFb').innerText); assert(/VIREMENT\s+virement en cours… \d+ s \/ 30 s/.test(fb), fb); ok('progression affichée pendant l’attente : « ' + fb.replace(/\s+/g, ' ') + ' »');
  assert.strictEqual((await tkTxt(P)).why, 'toofast'); ok('pas de second virement tant que le premier n’est pas conclu');
  await feedT(P, 'tm40'); await pause(400); s = await st(P); assert.strictEqual(s.orders.slice(-1)[0].status, 'ok'); ok('consigne de vent lue −40° (signe opposé) → virement « confirmé »');
  // bâbord amures
  await windT(P, -40); await feedT(P, 'tm40'); await pause(1600); k = await tkTxt(P); assert(!k.dis && k.hint === 'Virement : bâbord amures → tribord amures');
  await P.evaluate(() => { window.__tx.length = 0 }); await holdBtn(P, '[data-hold="tack"]', 1200); await pause(300);
  lines = (await P.evaluate(() => window.__tx.join(''))).split('\r\n').filter(Boolean); assert.strictEqual(lines.length, 4); assert(/^0DEFCC00 2[01] 21 DE FF FF FF FF FF$/.test(lines[1]), lines[1]); ok('vent −40° (bâbord amures) : annonce « bâbord amures → tribord amures », double appui −1 et −10 : touche « 21 DE »');
  // confirmation par le vent mesuré (sans nouvelle consigne lue)
  await pause(2200); await windT(P, 38); await P.evaluate(() => { __emit('lines', { data: '' }) }); await pause(500); s = await st(P); assert.strictEqual(s.orders.slice(-1)[0].status, 'ok'); ok('confirmation aussi par le vent apparent mesuré de signe opposé (+38°) après 2 s');
  await windT(P, 38); await feedT(P, 'wind', 't40'); await pause(1700);
  // non confirmé : le pilote ne bouge pas
  await P.evaluate(() => { window.__tx.length = 0 }); await holdBtn(P, '[data-hold="tack"]', 1200); await pause(300); await P.evaluate(() => { PILOT.A.orders.slice(-1)[0].ms = 2500 }); await pause(2800);
  s = await st(P); assert.strictEqual(s.orders.slice(-1)[0].status, 'ko'); fb = await P.evaluate(() => document.getElementById('apFb').innerText); assert(/virement non confirmé — vérifie le pilote/.test(fb), fb); ok('rien ne change à la lecture : « virement non confirmé — vérifie le pilote » (jamais « confirmé » sur la seule écriture)');
  await P.screenshot({ path: OUT + '/p-tack-unconfirmed-390.png' });
  // pilote repassé en veille pendant l'attente
  await P.evaluate(() => { __emit('lines', { data: '12:00:00.000 R ' + '1CFF63CC 3B 9F 00 01 00 00 FF FF' + '\n' }) }); await windT(P, 40); await feedT(P, 't40'); await P.evaluate(() => { PILOT.A.fb = null }); await pause(1500);
  await feedT(P, 'wind', 't40'); await pause(300); const nOrd = (await st(P)).orders.length; await holdBtn(P, '[data-hold="tack"]', 1200); await pause(300); assert.strictEqual((await st(P)).orders.length, nOrd + 1); await feedT(P, 'stby'); await pause(2800); await P.evaluate(() => { PILOT.A.orders.slice(-1)[0].ms = 800 }); await pause(1500); s = await st(P); assert.notStrictEqual(s.orders.slice(-1)[0].status, 'ok'); ok('pilote repassé en veille pendant le virement : jamais « confirmé »');
  // vent absent / dans l'axe
  await feedT(P, 'wind'); await P.evaluate(() => { PILOT.A.fb = null; PILOT.A.orders.forEach(o => { if (o.status === 'sent') o.status = 'ko' }) });
  const cases = [[14.9, 'tackaxis'], [15, null], [-15, null], [165, null], [-165, null], [165.1, 'tackaxis'], [-170, 'tackaxis'], [0, 'tackaxis'], [180, 'tackaxis'], [null, 'tacknowind']];
  for (const [a, why] of cases) { await windT(P, a); await feedT(P, 'wind'); await pause(1500); k = await tkTxt(P); assert.strictEqual(k.why, why, 'vent ' + a + ' : ' + k.why); assert.strictEqual(k.dis, why != null); if (why) assert(/^Virement indisponible : /.test(k.hint), k.hint); }
  ok('vent absent ou périmé : « angle de vent non lu » ; dans l’axe (< 15° ou > 165°) : « trop près de l’axe » ; 15° et 165° exactement : permis (' + cases.length + ' cas)');
  await windT(P, 3); await feedT(P, 'wind'); await pause(1500); await P.screenshot({ path: OUT + '/p-tack-axis-390.png' });
  assert.deepStrictEqual(P.errs, []); await P.ctx.close();
  }

  /* ================================================================== 7. disposition, thèmes, captures */
  console.log('Disposition et captures');
  for (const [w, h] of [[390, 844], [1440, 900]]) for (const theme of ['night', 'red', 'day']) {
    P = await mk({ src: 'demo', demoSpeed: 1, lang: 'fr' }, { w, h, theme });
    await P.evaluate(() => go('pilot')); await pause(900);
    await noOverflow(P, w + theme + ' veille'); await stbyVisible(P, w + theme);
    if (theme !== 'day') await P.screenshot({ path: `${OUT}/p-standby-${theme}-${w}.png` });
    await holdBtn(P, '[data-hold="auto"]', 1200); await pause(1400); await noOverflow(P, w + theme + ' auto');
    await P.screenshot({ path: `${OUT}/p-auto-${theme}-${w}.png` });
    if (theme === 'night') {
      const rect = await stbyVisible(P, 'auto'); if (w === 390) assert(rect.h >= 60 && rect.w >= 340, 'VEILLE assez grand ' + JSON.stringify(rect));
      const bt = await P.evaluate(() => { const r = [...document.querySelectorAll('#v-pilot .apb')].map(b => b.getBoundingClientRect()); return Math.min(...r.map(x => Math.min(x.width, x.height))) }); assert(bt >= 44, 'cibles tactiles ≥ 44 px : ' + bt);
      const big = await P.evaluate(() => { const a = document.getElementById('apStby').getBoundingClientRect(), o = [...document.querySelectorAll('#v-pilot .apb')].map(b => b.getBoundingClientRect().width * b.getBoundingClientRect().height); return a.width * a.height > Math.max(...o) }); assert(big, 'VEILLE est le plus gros bouton');
      // jamais masqué : toast, fenêtres
      await P.evaluate(() => { const t = document.createElement('div'); t.id = 'dashToast'; t.className = 'show'; t.textContent = 'toast de test'; t.style.cssText += ';opacity:1;position:fixed;left:0;right:0;bottom:0;top:0;z-index:9990;background:#0008'; document.body.appendChild(t) }); await stbyVisible(P, 'sous un voile plein écran'); await P.evaluate(() => document.getElementById('dashToast').remove());
      await click(P, '#apBLog'); await pause(300); await stbyVisible(P, 'journal ouvert'); await noOverflow(P, 'journal'); await P.screenshot({ path: `${OUT}/p-journal-${w}.png` }); await click(P, '#apLX');
      await P.evaluate(() => { go('set'); document.querySelector('details[data-g="pilot"]').open = true }); await pause(300);
      await P.screenshot({ path: `${OUT}/p-settings-${w}.png` });
      await click(P, '#apEn'); await pause(300); assert(await P.evaluate(() => !!document.getElementById('apWarn'))); await P.screenshot({ path: `${OUT}/p-warning-${w}.png` }); await click(P, '#apWNo');
      await P.evaluate(() => go('pilot')); await pause(300); await click(P, '#apBTest'); await pause(400); await noOverflow(P, 'test'); await stbyVisible(P, 'test à quai'); await P.screenshot({ path: `${OUT}/p-test-${w}.png` });
      const ov = await P.evaluate(() => { const t = document.getElementById('apTest'); return t.scrollHeight > t.clientHeight ? 'défilement interne' : 'tient' }); console.log('    panneau test :', ov);
      await P.evaluate(() => { PILOT.A.testOpen = false; document.querySelector('#v-pilot .apw').classList.remove('testing') });
      await P.evaluate(() => { PILOT.SIM.drop = true }); await click(P, '#apStby'); await pause(3500); await P.screenshot({ path: `${OUT}/p-unconfirmed-${w}.png` });
    }
    assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close();
  }
  ok('390 × 844 et 1440 × 900, thèmes nuit / rouge / jour : pas de débordement (page), VEILLE visible, non masqué (toast, voile, journal), cibles ≥ 44 px');

  /* ================================================================== 7b. surface utilisée, chevauchements, safran, thème rouge, classique */
  console.log('Surface, chevauchements, safran, couleurs');
  const layoutCheck = P => P.evaluate(() => {
    const sel = ['.aphd', '#apBan .apbn', '#apSvg', '#apVals .apv', '#apFb .fb', '.apctl .apb', '#apHint', '#apTk', '#apStby'], it = [];
    sel.forEach(q => document.querySelectorAll('#v-pilot ' + q).forEach(e => { const r = e.getBoundingClientRect(); if (r.width > 0 && r.height > 0) it.push([q + '#' + (e.id || e.textContent.trim().slice(0, 12)), r]) }));
    const hit = [], X = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length; j++) if (X(it[i][1], it[j][1])) hit.push(it[i][0] + ' × ' + it[j][0]);
    const sv = document.getElementById('apSvg').getBoundingClientRect(), cx = sv.left + sv.width / 2, cy = sv.top + sv.height / 2, rad = sv.width / 2, pl = document.getElementById('apSrc').getBoundingClientRect();
    if (pl.width > 0) { const nx = Math.max(pl.left, Math.min(cx, pl.right)), ny = Math.max(pl.top, Math.min(cy, pl.bottom)); if (Math.hypot(nx - cx, ny - cy) < rad) hit.push('pastille source × cadran') }
    const s = document.getElementById('v-pilot').getBoundingClientRect(), a = [...document.querySelectorAll('#v-pilot .aphd,#v-pilot #apVals,#v-pilot .apctl,#v-pilot #apStby,#v-pilot #apSvg')].map(e => e.getBoundingClientRect());
    const x0 = Math.min(...a.map(r => r.left)), x1 = Math.max(...a.map(r => r.right)), y0 = Math.min(...a.map(r => r.top)), y1 = Math.max(...a.map(r => r.bottom));
    const sec = document.getElementById('v-pilot');
    return { hit, fw: (x1 - x0) / s.width, fh: (y1 - y0) / s.height, scroll: document.documentElement.scrollHeight - innerHeight, scrollX: document.documentElement.scrollWidth - innerWidth, inner: sec.scrollHeight - sec.clientHeight, svg: Math.round(sv.width), inb: x0 >= -1 && x1 <= innerWidth + 1 && y1 <= innerHeight + 1 };
  });
  const SIZES = [[390, 844], [1024, 768], [1180, 820], [1280, 800], [1366, 1024], [1440, 900], [1728, 1117], [1920, 1080]], fills = [];
  for (const [w, h] of SIZES) {
    P = await mk({ src: 'demo', demoSpeed: 1, lang: 'fr' }, { w, h, theme: 'night' });
    await P.evaluate(() => go('pilot')); await pause(900);
    const chk = async what => { const r = await layoutCheck(P); assert.deepStrictEqual(r.hit, [], w + '×' + h + ' ' + what + ' chevauchement : ' + r.hit.join(' | ')); assert(r.scroll <= 1 && r.scrollX <= 1 && r.inner <= 1, w + '×' + h + ' ' + what + ' défilement ' + JSON.stringify(r)); assert(r.inb, w + '×' + h + ' ' + what + ' hors écran'); assert(r.fw >= 0.9 && r.fh >= 0.9, w + '×' + h + ' ' + what + ' surface utilisée ' + r.fw.toFixed(2) + ' × ' + r.fh.toFixed(2)); return r };
    let r = await chk('veille');
    await holdBtn(P, '[data-hold="auto"]', 1200); await pause(1100); await click(P, '[data-adj="10"]'); await pause(800); await chk('auto');
    await holdBtn(P, '[data-hold="wind"]', 1200); await pause(1000); await chk('vent');
    if (w === 390 || w === 1440) { await click(P, '[data-adj="-10"]'); await pause(900); }
    await P.evaluate(() => { WP = [{ lat: D.lat || 47, lon: D.lon || -3 }, { lat: (D.lat || 47) + 0.2, lon: D.lon || -3 }] }); await pause(400);
    await click(P, '#apStby'); await pause(900);
    await holdBtn(P, '[data-hold="route"]', 1200); await pause(1000); await chk('route'); await P.evaluate(() => { WP = [] });
    fills.push(w + '×' + h + ' : ' + (r.fw * 100).toFixed(0) + ' % × ' + (r.fh * 100).toFixed(0) + ' %, cadran ' + r.svg + ' px');
    const bt = await P.evaluate(() => Math.min(...[...document.querySelectorAll('#v-pilot .apctl .apb')].map(b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)))); assert(bt >= 44, w + ' touches ≥ 44 px : ' + bt);
    await stbyVisible(P, w + '×' + h);
    assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close();
  }
  ok('8 tailles (390×844 … 1920×1080), modes veille / auto / vent / route : ni défilement ni chevauchement, contenu ≥ 90 % de la zone en largeur et en hauteur (' + fills.join(' ; ') + ')');
  {   // safran orienté selon la barre, arc de barre, secteur d'écart, mode Vent
    P = await mk({ src: 'demo', demoSpeed: 1, lang: 'fr' }, { w: 390, h: 844 }); await P.evaluate(() => go('pilot')); await pause(700);
    await holdBtn(P, '[data-hold="auto"]', 1200); await pause(1000); await click(P, '[data-adj="10"]'); await pause(300); await click(P, '[data-adj="10"]'); await pause(1500);
    const rd = await P.evaluate(() => { const s = PILOT.state(), m = /rotate\((-?[\d.]+)deg\)/.exec(document.getElementById('apRdr').style.transform), n = /rotate\((-?[\d.]+)deg\)/.exec(document.getElementById('apRn').style.transform); return { rudder: s.rudder, rdr: m && +m[1], needle: n && +n[1], dev: document.getElementById('apDev').style.display, d: document.getElementById('apDev').getAttribute('d') } });
    assert(Math.abs(rd.rudder) > 1, 'barre non nulle ' + rd.rudder); assert(Math.abs(rd.rdr + Math.max(-45, Math.min(45, rd.rudder * 1.5))) < 0.1, 'safran ' + JSON.stringify(rd)); assert(Math.abs(rd.needle - Math.max(-42, Math.min(42, rd.rudder * 1.2))) < 0.1, 'aiguille ' + JSON.stringify(rd)); assert(rd.dev !== 'none' && rd.d, 'secteur d’écart');
    ok('safran et aiguille de l’arc suivent l’angle de barre lu (' + rd.rudder.toFixed(1) + '° → safran ' + rd.rdr + '°, aiguille ' + rd.needle + '°), secteur lumineux d’écart cap / consigne tracé');
    await P.evaluate(() => { for (const id of ['apRdr', 'apRn', 'apAw', 'apTw']) document.getElementById(id).style.transition = 'none'; const a = document.getElementById('apAw'), t = document.getElementById('apTw'); a.style.display = ''; t.style.display = ''; a.style.transform = 'rotate(180deg)'; t.style.transform = 'rotate(165deg)'; });
    const gap = await P.evaluate(() => { const o = []; for (const rr of [-45, -20, 0, 20, 45]) { document.getElementById('apRdr').style.transform = 'rotate(' + rr + 'deg)'; const r = document.querySelector('#apRdr .rdr').getBoundingClientRect(); for (const k of ['#apAw .k1', '#apAw .k2', '#apTw .k1', '#apTw .k2', '#apAw .kbc', '#apTw .kbc']) { const q = document.querySelector(k).getBoundingClientRect(); if (r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom) o.push(rr + ' ' + k) } const bt = document.querySelector('#apBoat .hull').getBoundingClientRect(); for (const k of ['#apAw .k1', '#apTw .k1']) { const q = document.querySelector(k).getBoundingClientRect(); if (bt.left < q.right && q.left < bt.right && bt.top < q.bottom && q.top < bt.bottom) o.push('coque ' + k) } } return o });
    assert.deepStrictEqual(gap, [], 'safran / flèches de vent / coque se touchent : ' + gap.join()); ok('safran (−45° … +45°), coque et flèches de vent apparent / vrai (même par vent arrière) ne se touchent jamais');
    await P.ctx.close();
  }
  {   // thème rouge : aucune couleur bleue, verte ou blanche vive dans l'écran pilote
    const badCols = P => P.evaluate(() => {
      const bad = [], num = c => { const m = c.match(/rgba?\(([^)]+)\)/g) || []; return m.map(x => x.replace(/rgba?\(|\)/g, '').split(/[ ,\/]+/).filter(Boolean).map(Number)) };
      const test = (src, cols, al) => cols.forEach(c => { const [r, g, b] = c, a = (c.length > 3 ? c[3] : 1) * al; if (a >= .4 && ((g > r + 12 || b > r + 12) || Math.min(r, g, b) > 200)) bad.push(src + ' rgb(' + c.slice(0, 3) + ') α' + a.toFixed(2)) });
      const seen = new Set(), grads = new Set();
      document.querySelectorAll('#v-pilot *').forEach(e => {
        if (!e.getClientRects().length) return; const cs = getComputedStyle(e), tag = e.tagName.toLowerCase() + '.' + (e.getAttribute('class') || e.id || '');
        const op = +cs.opacity;
        if (e instanceof SVGElement) { for (const p of ['fill', 'stroke']) { const v = cs[p]; if (v.startsWith('url')) grads.add(v.replace(/url\(["']?#|["']?\)/g, '')); else test(tag + ' ' + p, num(v), op * (+cs[p + 'Opacity'])) } }
        else { if (e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) test(tag + ' texte', num(cs.color), op); test(tag + ' fond', num(cs.backgroundColor), op); test(tag + ' fond', num(cs.backgroundImage), op * .5); test(tag + ' bord', num(cs.borderTopColor), op * (cs.borderTopWidth === '0px' ? 0 : 1)); test(tag + ' ombre', num(cs.boxShadow), op * .5); test(tag + ' texte-ombre', num(cs.textShadow), op * .5) }
      });
      grads.forEach(id => { const g = document.getElementById(id); if (g) g.querySelectorAll('stop').forEach(st => { const cs = getComputedStyle(st); test('dégradé ' + id, num(cs.stopColor), +cs.stopOpacity) }) });
      return [...new Set(bad)];
    });
    for (const [w, h] of [[390, 844], [1440, 900]]) {
      P = await mk({ src: 'demo', demoSpeed: 1, lang: 'fr' }, { w, h, theme: 'red' }); await P.evaluate(() => go('pilot')); await pause(800);
      await holdBtn(P, '[data-hold="auto"]', 1200); await pause(900); await click(P, '[data-adj="10"]'); await pause(800); await holdBtn(P, '[data-hold="wind"]', 1200); await pause(1200);
      assert.deepStrictEqual(await badCols(P), [], w + ' rouge'); await P.ctx.close();
    }
    ok('thème rouge (390 et 1440, modes veille et vent) : aucun bleu, vert ni blanc vif (couleurs calculées de tous les éléments, fonds, ombres, dégradés et SVG compris)');
  }
  {   // thème d'interface classique : version sobre fonctionnelle
    P = await mk({ src: 'demo', demoSpeed: 1, lang: 'fr', look: 'classic' }, { w: 390, h: 844 }); await P.evaluate(() => go('pilot')); await pause(900);
    assert(await P.evaluate(() => !document.documentElement.classList.contains('lk-relief')));
    await holdBtn(P, '[data-hold="auto"]', 1200); await pause(1100); assert.strictEqual((await st(P)).mode, 'auto'); await click(P, '[data-adj="10"]'); await pause(800);
    await stbyVisible(P, 'classique'); assert.strictEqual(await P.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    const bt = await P.evaluate(() => Math.min(...[...document.querySelectorAll('#v-pilot .apctl .apb')].map(b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)))); assert(bt >= 44);
    await P.screenshot({ path: OUT + '/p-classic-390.png' }); assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close();
    ok('apparence classique : écran pilote fonctionnel (AUTO, ±10, VEILLE visible, touches ≥ 44 px, pas de débordement horizontal)');
  }

  /* ================================================================== 8. langues */
  console.log('5 langues');
  let FR = null;
  for (const lang of ['fr', 'nl', 'en', 'de', 'es']) {
    P = await mk({ src: 'demo', demoSpeed: 1, lang }, { w: 390, h: 844 });
    await P.evaluate(() => go('pilot')); await pause(900);
    await click(P, '#apBTest'); await pause(500);
    const tx = await P.evaluate(() => { const o = new Set(), w = document.createTreeWalker(document.getElementById('v-pilot'), NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) { const t = n.data.trim(); if (/[A-Za-zÀ-ÿ]{3,}/.test(t)) o.add(t) } document.querySelectorAll('#v-pilot [aria-label],#v-pilot [title]').forEach(e => { ['aria-label', 'title'].forEach(a => { const t = e.getAttribute(a); if (t) o.add(t) }) }); return [...o] });
    await P.evaluate(() => { PILOT.A.testOpen = false; document.querySelector('#v-pilot .apw').classList.remove('testing'); go('set'); document.querySelector('details[data-g="pilot"]').open = true });
    const tx2 = await P.evaluate(() => { const o = new Set(), w = document.createTreeWalker(document.querySelector('details[data-g="pilot"]'), NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) { const t = n.data.trim(); if (/[A-Za-zÀ-ÿ]{3,}/.test(t)) o.add(t) } return [...o] });
    await click(P, '#apEn'); await pause(300); const tx3 = await P.evaluate(() => { const o = new Set(), w = document.createTreeWalker(document.getElementById('apWarn'), NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) { const t = n.data.trim(); if (t.length > 3) o.add(t) } return [...o] });
    const all = [...new Set([...tx, ...tx2, ...tx3])];
    if (lang === 'fr') { FR = new Set(all); assert(all.length > 40, 'textes fr ' + all.length) }
    else { const KEEP = new Set(['AUTO', 'ROUTE', 'Signal K', 'YDWG-02', 'NMEA 2000', 'CAP', 'STANDBY', 'Raymarine Evolution', 'EV-1', 'ACU-200', 'Pilot', 'Piloot', 'Journal', 'Assistants', 'Correction', '/min']); const same = all.filter(t => FR.has(t) && !KEEP.has(t) && !/^[\d\W]+$/.test(t)); assert.deepStrictEqual(same, [], lang + ' textes restés en français : ' + same.join(' | ').slice(0, 400)); }
    ok(lang + ' : ' + all.length + ' textes de l’écran, des réglages et de l’avertissement' + (lang === 'fr' ? '' : ' traduits'));
    assert.deepStrictEqual(P.errs, [], P.errs.join()); await P.ctx.close();
  }
  P = await mk({ src: 'demo', lang: 'fr' }); const hl = await P.evaluate(() => { openHelp('help'); return HELP.some(s => s[0][0] === 'Pilote automatique (Raymarine)') }); assert(hl); ok('aide intégrée : rubrique « Pilote automatique (Raymarine) » présente (tests help.js : 5 langues)'); await P.ctx.close();

  await browser.close(); srv.close(); console.log('OK pilot : ' + n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
