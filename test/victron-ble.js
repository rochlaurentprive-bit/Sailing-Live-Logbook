'use strict';
/* Victron en Bluetooth : annonces « Instant Readout » chiffrées (fabricant 0x02E1).
   Vecteurs RÉELS de la bibliothèque victron-ble (https://github.com/keshavdv/victron-ble, dossier tests/ : annonce chiffrée + clé + valeurs attendues) et vecteurs
   AES officiels (FIPS-197 annexe C.1, NIST SP 800-38A F.5.1). Les enregistrements sans vecteur réel (convertisseur) sont fabriqués ici à partir du découpage en bits du
   document Victron « Extra manufacturer data » et chiffrés avec le AES de Node (indépendant de celui de l'appli).
   Plugin BluetoothLe simulé comme dans test/ble.js. Captures dans $SHOTS. */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '..', 'www'), OUT = process.env.SHOTS || '/tmp/victron/shots'; fs.mkdirSync(OUT, { recursive: true });
const pause = ms => new Promise(r => setTimeout(r, ms)); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const near = (a, b, e = 0.001) => assert(Math.abs(a - b) <= e, a + ' ≠ ' + b);
function fakeCerbo() {
  const srv = http.createServer((q, r) => r.end('cerbo')), socks = [], seen = { connect: 0, sub: [], keepalive: 0 };
  srv.on('upgrade', (req, sock) => {
    const acc = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + '\r\nSec-WebSocket-Protocol: mqtt\r\n\r\n'); socks.push(sock);
    let buf = Buffer.alloc(0), mq = Buffer.alloc(0);
    const send = bytes => { const len = bytes.length, h = len < 126 ? Buffer.from([0x82, len]) : Buffer.from([0x82, 126, len >> 8, len & 255]); sock.write(Buffer.concat([h, Buffer.from(bytes)])) };
    const mqtt = () => { while (mq.length >= 2) { let i = 1, len = 0, mul = 1, b; do { if (i >= mq.length) return; b = mq[i++]; len += (b & 127) * mul; mul *= 128 } while (b & 128); if (mq.length < i + len) return;
      const p = mq.slice(0, i + len), t = p[0] >> 4; mq = mq.slice(i + len);
      if (t === 1) { seen.connect++; send([0x20, 2, 0, 0]) } else if (t === 8) { const tl = (p[i + 2] << 8) | p[i + 3]; seen.sub.push(p.slice(i + 4, i + 4 + tl).toString()); send([0x90, 3, p[i], p[i + 1], 0]) }
      else if (t === 12) send([0xD0, 0]); else if (t === 3) { seen.keepalive++ } } };
    sock.on('data', d => { buf = Buffer.concat([buf, d]); while (buf.length >= 2) { const op = buf[0] & 15; let l = buf[1] & 127, o = 2; if (l === 126) { l = buf.readUInt16BE(2); o = 4 } if (buf.length < o + 4 + l) return;
      const mask = buf.slice(o, o + 4), pl = Buffer.from(buf.slice(o + 4, o + 4 + l)); for (let k = 0; k < l; k++) pl[k] ^= mask[k & 3]; buf = buf.slice(o + 4 + l); if (op === 2) { mq = Buffer.concat([mq, pl]); mqtt() } } });
    sock.on('error', () => {});
  });
  const pub = (topic, value) => { const t = Buffer.from(topic), pl = Buffer.from(JSON.stringify({ value })), body = Buffer.concat([Buffer.from([t.length >> 8, t.length & 255]), t, pl]);
    let rl = body.length, rb = []; do { let d = rl % 128; rl = Math.floor(rl / 128); if (rl) d |= 128; rb.push(d) } while (rl);
    const pkt = Buffer.concat([Buffer.from([0x30, ...rb]), body]), h = pkt.length < 126 ? Buffer.from([0x82, pkt.length]) : Buffer.from([0x82, 126, pkt.length >> 8, pkt.length & 255]);
    socks.forEach(s => { try { s.write(Buffer.concat([h, pkt])) } catch (e) {} }) };
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ port: srv.address().port, pub, seen, close: () => { socks.forEach(s => s.destroy()); srv.close() } })));
}
/* chiffrement indépendant (Node) pour fabriquer des annonces : bloc de compteur = nonce 16 bits petit-boutiste + zéros */
function ks(key, nonce, i) { const c = Buffer.alloc(16); let v = nonce + i; for (let k = 0; k < 16 && v > 0; k++) { c[k] = v & 255; v = Math.floor(v / 256) } const e = crypto.createCipheriv('aes-128-ecb', Buffer.from(key, 'hex'), null); e.setAutoPadding(false); return Buffer.concat([e.update(c), e.final()]) }
function pack(fields, nbytes) { const b = Buffer.alloc(nbytes); let pos = 0; for (const [v, bits] of fields) { let x = v < 0 ? v + Math.pow(2, bits) : v; for (let k = 0; k < bits; k++) { if (x % 2) b[pos >> 3] |= 1 << (pos & 7); x = Math.floor(x / 2); pos++ } } for (; pos < nbytes * 8; pos++) b[pos >> 3] |= 1 << (pos & 7); return b }   // bits inutilisés à 1, comme Victron
function ad(key, model, type, nonce, plain) { const k = Buffer.from(key, 'hex'), c = Buffer.alloc(plain.length); for (let i = 0; i < plain.length; i++) c[i] = plain[i] ^ ks(key, nonce, (i / 16) | 0)[i % 16];
  return Buffer.concat([Buffer.from([0x10, 0x02, model & 255, model >> 8, type, nonce & 255, nonce >> 8, k[0]]), c]).toString('hex') }
const bm = o => pack([[o.tr == null ? 0xFFFF : o.tr, 16], [Math.round(o.v * 100), 16], [0, 16], [0xFFFF, 16], [3, 2], [Math.round(o.i * 1000), 22], [Math.round(-o.ah * 10), 20], [Math.round(o.soc * 10), 10]], 15);
const sol = o => pack([[o.state, 8], [0, 8], [Math.round(o.v * 100), 16], [Math.round(o.i * 10), 16], [o.y / 10, 16], [o.w, 16], [0x1FF, 9]], 12);
const KS = { svc: '0a1b2c3d4e5f60718293a4b5c6d7e8f9', start: '1f2e3d4c5b6a79880716253443526170', bow: '77665544332211009988776655443322', sol: 'c0ffee00c0ffee00c0ffee00c0ffee01' };
const MAC = { svc: 'C1:5A:00:00:00:01', start: 'C1:5A:00:00:00:02', bow: 'C1:5A:00:00:00:03', sol: 'C1:5A:00:00:00:04', inv: 'C1:5A:00:00:00:05' };
const FAKE = `(()=>{const L={};const B=window.__bt={calls:[],mode:'ok',en:true,L,
  fire(mac,hex,rssi,company){const r={device:{deviceId:mac},rssi,txPower:127,manufacturerData:{},serviceData:{},uuids:[]};r.manufacturerData[String(company||737)]=hex;(L.onScanResult||[]).forEach(f=>f(r))}};
 const rec=(m,o)=>{B.calls.push({m,o:o&&JSON.parse(JSON.stringify(o))})};
 const P={initialize:async o=>{rec('initialize',o);if(B.mode==='deny')throw new Error('Permission denied.')},
  isEnabled:async()=>({value:B.en}),addListener:async(ev,f)=>{rec('addListener',{ev});(L[ev]=L[ev]||[]).push(f);return{remove:async()=>{}}},
  requestLEScan:async o=>{rec('requestLEScan',o)},stopLEScan:async()=>{rec('stopLEScan')}};
 const NO=new Proxy({},{get:(_,k)=>k==='then'?undefined:(k==='addListener'?async()=>({remove(){}}):async()=>({}))});
 window.Capacitor={isNativePlatform:()=>true,isPluginAvailable:n=>n==='BluetoothLe',Plugins:{BluetoothLe:P,BoatLink:NO,Haptics:NO,Geolocation:NO,LocalNotifications:NO,Share:NO,Filesystem:NO}};})();`;
/* vecteurs réels (victron-ble/tests) : [nom, clé, annonce chiffrée] */
const REAL = {
  bm: ['aff4d0995b7d1e176c0c33ecb9e70dcd', '100289a302b040af925d09a4d89aa0128bdef48c6298a9'],
  sol: ['adeccb947395801a4dd45a2eaa44bf17', '100242a0016207adceb37b605d7e0ee21b24df5c'],
  vb1: ['da3f5fa2860cb1cf86ba7a6d1d16b9dd', '100380270c1252dad26f0b8eb39162074d140df410'],
  vb2: ['da3f5fa2860cb1cf86ba7a6d1d16b9dd', '100380270ce1b2dabd34912a6ecec963899227a220'],
  vb3: ['da3f5fa2860cb1cf86ba7a6d1d16b9dd', '100380270c65b8dad9dd594c7f57d1de9e27a3e2ab'],
  dcdc: ['64ba49f1a8562e45197a8e1fe50d7658', '1000c0a304121d64ca8d442b90bbdf6a8cba'],
  ac: ['c129cf8f75c3fe5a1655b481e205fb7d', '100030a308f926c1b5170a0d2280335bf12d5ed083'],
  sbp: ['fac570d66380b797a5b7543758be00e4', '1080b0a3093523fadedea38b1af8bcbde91ca8b6dbb60e'],
  mrs: ['346c410e8c824dd723c0f5b13b9eabc8', '100043a40bf4e434af0e46c3b8eb68e08e616993f70c'],
  dcm: ['aff4d0995b7d1e176c0c33ecb9e70dcd', '100289a30d787fafde83ccec982199fd815286'],
  sense: ['0da694539597f9cf6c613cde60d7bf05', '1000a4a3025f150d8dcbff517f30eb65e76b22a04ac4e1'] };
/* enregistrements déjà déchiffrés (victron-ble/tests) : SmartLithium ×5, Lynx Smart BMS, MPPT 100 */
const SLI = ['000000060000c7e3f1f8ffffff2c35b5fab478010fd249d2ae5f6956e1f8a965', '000000060000c7e3f1f8ffffff2c15b6849aea20977d8ca2b6f932de828a88f9', '000000060000c7e3d1f8ffffff2b35b55be593fd3933e41c3f43ce6641e771a3',
  '00000006000047a3d1682c1a8d500acd9664f2f50b85ede868f61dc1aea1ce83', '000000060000cce592b95c2e997b1ad05025cfa5a6b25b913c5485ee856279ae'];
const LYNX = '0040388b0afaff951555148ccf0200ffb3eaf174d6fc7a4854b8ec008609e9ca';
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end() } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)) });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const mk = async (cfg, init, vp, o) => { o = o || {}; const c = await b.newContext({ viewport: vp || { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'fr-FR' });
    await c.addInitScript('localStorage.getItem("cfg")||localStorage.setItem("cfg",' + JSON.stringify(JSON.stringify(cfg)) + ');localStorage.setItem("ackResp","1");localStorage.setItem("piInit","1");' + (o.theme ? 'localStorage.setItem("theme","' + o.theme + '");' : '') + (init || ''));
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|WebSocket connection/.test(m.text())) errs.push('console: ' + m.text()) }); await p.goto(U); await pause(1500); return p; };
  const real = { src: 'ydwg', lang: 'fr' }, demo = { src: 'demo', lang: 'fr', demoSpeed: 1 };
  const openV = async P => { await P.evaluate(() => { go('set'); const d = document.querySelector('[data-g=victron]'); d.open = true; VBLE.render() }); await pause(300) };
  const fire = (P, mac, hex, rssi) => P.evaluate(([m, h, r]) => window.__bt.fire(m, h, r || -60, 737), [mac, hex, rssi]);
  const shot = (P, name) => P.screenshot({ path: path.join(OUT, name + '.png') });
  const ovf = P => P.evaluate(() => { const w = document.documentElement.clientWidth, bad = []; document.querySelectorAll('#vbSet *, .vb-modal *, #vbStrip *').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && (r.right > w + 1 || r.left < -1)) bad.push(e.tagName + '.' + e.className + ' ' + Math.round(r.right)) }); return { sw: document.documentElement.scrollWidth, w, bad: bad.slice(0, 5) } });
  const noOvf = async (P, what) => { const o = await ovf(P); assert(o.sw <= o.w + 1 && !o.bad.length, what + ' : débordement ' + JSON.stringify(o)); };
  /* ================= 1. AES : vecteurs officiels, WebCrypto et repli JavaScript ================= */
  console.log('AES-128 : vecteurs officiels');
  let P = await mk(real, FAKE);
  const A = await P.evaluate(async () => { const H = s => Uint8Array.from(s.match(/../g).map(x => parseInt(x, 16))), X = b => Array.from(b, v => v.toString(16).padStart(2, '0')).join(''), V = VBLE.VC;
    const o = { secure: isSecureContext, subtle: V.hasSubtle() };
    o.fips = X(V.aesJs(H('000102030405060708090a0b0c0d0e0f'), H('00112233445566778899aabbccddeeff')));                                    // FIPS-197 annexe C.1
    const k = H('2b7e151628aed2a6abf7158809cf4f3c'), ctr = [0xf0, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa, 0xfb, 0xfc, 0xfd, 0xfe, 0xff];
    const pt = '6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e5130c81c46a35ce411e5fbc1191a0a52eff69f2445df4f9b17ad2b417be66c3710';
    const ref = '874d6191b620e3261bef6864990db6ce9806f66b7970fdff8617187bb9fffdff5ae4df3edbd5d35e5b4f09020db03eab1e031dda2fbe03d1792170a0f3009cee';        // SP 800-38A F.5.1
    const ctrBE = []; { const c = ctr.slice(); for (let b = 0; b < 4; b++) { ctrBE.push(c.slice()); for (let i = 15; i >= 0; i--) { c[i] = (c[i] + 1) & 255; if (c[i]) break } } }
    let out = ''; const w = H(pt); for (let b = 0; b < 4; b++) { const ks = V.aesJs(k, Uint8Array.from(ctrBE[b])); for (let i = 0; i < 16; i++) out += (w[b * 16 + i] ^ ks[i]).toString(16).padStart(2, '0') }
    o.ctrJs = out === ref;
    V.AES.mode = 'auto'; const a = await V.decrypt(H('000102030405060708090a0b0c0d0e0f'), 0xABCD, H('a1b2c3d4e5f60718293a4b5c6d7e8f90')); o.engineAuto = V.AES.used; V.AES.mode = 'js';
    const b2 = await V.decrypt(H('000102030405060708090a0b0c0d0e0f'), 0xABCD, H('a1b2c3d4e5f60718293a4b5c6d7e8f90')); o.engineJs = V.AES.used; V.AES.mode = 'auto'; o.same = X(a) === X(b2); o.dec = X(a);
    const l = await V.decrypt(H('000102030405060708090a0b0c0d0e0f'), 0xABCD, H('a1b2c3d4e5f60718293a4b5c6d7e8f90' + 'a1b2c3d4e5f60718293a4b5c6d7e8f90')); o.two = X(l).length === 64 && X(l).slice(0, 32) === X(a) && X(l).slice(32) !== X(a);   // deuxième bloc : compteur incrémenté
    return o });
  assert.strictEqual(A.fips, '69c4e0d86a7b0430d8cdb78070b4c55a'); ok('FIPS-197 C.1 : AES-128 JavaScript pur = 69c4e0d8…c55a');
  assert(A.ctrJs); ok('NIST SP 800-38A F.5.1 : 4 blocs de AES-CTR-128 = vecteur officiel (874d6191…)');
  assert(A.subtle && A.secure && A.engineAuto === 'webcrypto' && A.engineJs === 'js' && A.same); ok('contexte sécurisé (http://127.0.0.1) : WebCrypto utilisé par défaut ; repli JavaScript forcé : mêmes octets déchiffrés (' + A.dec.slice(0, 8) + '…) ; bloc 2 avec compteur incrémenté');
  assert.strictEqual(A.dec, 'ffdfb8e3520c96d024e3777391dd7d84'); ok('construction du compteur (nonce 16 bits petit-boutiste dans un bloc de 128 bits) = vecteur de la bibliothèque victron-ble : ' + A.dec);
  await P.context().close();
  // file:// : contexte sécurisé ? sinon repli
  { const c = await b.newContext({ serviceWorkers: 'block', locale: 'fr-FR' }); await c.addInitScript('localStorage.setItem("cfg",JSON.stringify({src:"ydwg",lang:"fr"}));localStorage.setItem("ackResp","1");localStorage.setItem("piInit","1")');
    const p = await c.newPage(); await p.goto('file://' + path.join(WWW, 'index.html')); await pause(1500);
    const f = await p.evaluate(async () => { const V = VBLE.VC, H = s => Uint8Array.from(s.match(/../g).map(x => parseInt(x, 16))); const r = await V.process(H('100289a302b040af925d09a4d89aa0128bdef48c6298a9'), H('aff4d0995b7d1e176c0c33ecb9e70dcd')); return { secure: isSecureContext, subtle: V.hasSubtle(), used: V.AES.used, v: r.m && r.m.v, st: r.st } });
    assert.strictEqual(f.st, 'ok'); near(f.v, 12.53); ok('file:// (tests, Chrome) : contexte sécurisé = ' + f.secure + ', crypto.subtle = ' + f.subtle + ' → moteur « ' + f.used + ' », annonce SmartShunt décodée (12,53 V)'); await c.close() }
  { const c = await b.newContext({ serviceWorkers: 'block', locale: 'fr-FR' }); await c.addInitScript('localStorage.setItem("cfg",JSON.stringify({src:"ydwg",lang:"fr"}));localStorage.setItem("ackResp","1");localStorage.setItem("piInit","1");Object.defineProperty(window.crypto,"subtle",{value:undefined,configurable:true})');
    const p = await c.newPage(); await p.goto(U); await pause(1500);
    const f = await p.evaluate(async () => { const V = VBLE.VC, H = s => Uint8Array.from(s.match(/../g).map(x => parseInt(x, 16))); const r = await V.process(H('100242a0016207adceb37b605d7e0ee21b24df5c'), H('adeccb947395801a4dd45a2eaa44bf17')); return { subtle: V.hasSubtle(), used: V.AES.used, w: r.m && r.m.w, st: r.st } });
    assert.strictEqual(f.st, 'ok'); assert(!f.subtle && f.used === 'js'); assert.strictEqual(f.w, 19); ok('contexte sans crypto.subtle (page non sécurisée, ex. http://192.168.x.x) : repli JavaScript pur automatique, MPPT décodé (19 W)'); await c.close() }

  /* ================= 2. Clé ================= */
  console.log('Clé de chiffrement');
  P = await mk(real, FAKE);
  const K = await P.evaluate(() => { const p = VBLE.VC.parseKey; const g = '0a1b2c3d4e5f60718293a4b5c6d7e8f9'; return { ok: p(g).ok && p(g).hex === g, sp: p('0A 1B 2C 3D 4E 5F 60 71 82 93 A4 B5 C6 D7 E8 F9').hex, co: p('0a:1b:2c:3d:4e:5f:60:71:82:93:a4:b5:c6:d7:e8:f9').hex, x: p('0x' + g).hex, nl: p(' ' + g + '\n').hex, short: p(g.slice(2)), chars: p(g.slice(2) + 'zz'), empty: p(''), long: p(g + 'aa') } });
  assert(K.ok && K.sp === K.co && K.co === K.x && K.x === K.nl); assert.strictEqual(K.short.err, 'len'); assert.strictEqual(K.chars.err, 'chars'); assert.strictEqual(K.empty.err, 'empty'); assert.strictEqual(K.long.err, 'len');
  ok('clé : 32 hexa ; espaces, deux-points, préfixe 0x, retour à la ligne acceptés ; trop courte / trop longue / caractères invalides / vide refusées avec un motif précis');

  /* ================= 3. Décodage des vecteurs réels ================= */
  console.log('Vecteurs réels (annonce chiffrée + clé → valeurs attendues par la bibliothèque de référence)');
  const dec = (k, h, mode) => P.evaluate(async ([k, h, mode]) => { const V = VBLE.VC, H = s => Uint8Array.from(s.match(/../g).map(x => parseInt(x, 16))); V.AES.mode = mode; const r = await V.process(H(h), H(k)); V.AES.mode = 'auto'; return r }, [k, h, mode || 'auto']);
  const MNm = await P.evaluate(() => { const o = {}; [10112, 41920, 41776, 41904, 42051].forEach(i => { o[i] = VBLE.modelName(i) }); return o });
  const both = async (id, f) => { for (const mode of ['auto', 'js']) { const r = await dec(...REAL[id], mode); assert.strictEqual(r.st, 'ok', id + ' ' + mode + ' ' + JSON.stringify(r)); f(r.m, r) } };
  await both('bm', (m, r) => { assert.strictEqual(r.type, 2); assert.strictEqual(r.model, 0xA389); near(m.v, 12.53); assert.strictEqual(m.i, 0); near(m.soc, 50); near(m.ah, -50); assert.strictEqual(m.tr, null); assert.strictEqual(m.auxMode, 3); assert.strictEqual(m.alarm, 0); assert.strictEqual(m.vAux, null); assert.strictEqual(m.tAux, null) });
  ok('SmartShunt 500A (0xA389), contrôleur de batterie : 12,53 V · 0 A · 50,0 % · −50,0 Ah · autonomie non disponible · entrée auxiliaire désactivée · aucune alarme (WebCrypto ET JS)');
  await both('sol', (m, r) => { assert.strictEqual(r.type, 1); assert.strictEqual(r.model, 0xA042); assert.strictEqual(m.state, 4); assert.strictEqual(m.err, 0); near(m.v, 13.88); near(m.i, 1.4); assert.strictEqual(m.y, 30); assert.strictEqual(m.w, 19); assert.strictEqual(m.il, 0) });
  ok('BlueSolar MPPT 75/15 (0xA042), régulateur solaire : absorption · 13,88 V · 1,4 A · 19 W · 30 Wh · sortie 0 A · aucune erreur (WebCrypto ET JS)');
  await both('vb1', (m, r) => { assert.strictEqual(r.type, 12); assert.strictEqual(m.state, 5); assert.strictEqual(m.err, 0); near(m.v, 14.45); near(m.i, 23.2); assert.strictEqual(m.acIn, 0); assert.strictEqual(m.acInW, 1459); assert.strictEqual(m.acOutW, 1046); assert.strictEqual(m.tc, 32); assert.strictEqual(m.soc, null); assert.strictEqual(m.alarm, 0) });
  await both('vb2', (m) => { assert.strictEqual(m.state, 9); near(m.v, 12.43); near(m.i, -5.9); assert.strictEqual(m.acIn, 2); assert.strictEqual(m.acInW, 0); assert.strictEqual(m.acOutW, 45); assert.strictEqual(m.tc, 30) });
  await both('vb3', (m, r) => { assert.strictEqual(m.state, 0); assert.strictEqual(m.err, 0); assert.strictEqual(m.alarm, 0); assert.strictEqual(MNm[r.model], 'MultiPlus-II 12/3000/120-50 2x120V') });
  ok('VE.Bus (MultiPlus-II 12/3000/120-50 2x120V) : float 14,45 V / 23,2 A / quai 1459 W / sortie 1046 W / 32 °C ; onduleur 12,43 V / −5,9 A / quai absent / 45 W ; éteint');
  await both('dcdc', (m, r) => { assert.strictEqual(r.type, 4); assert.strictEqual(m.state, 0); assert.strictEqual(m.err, 0); near(m.vin, 13.15); assert.strictEqual(m.v, null); assert.strictEqual(m.off, 0x80); assert.strictEqual(MNm[r.model], 'Orion Smart 12V/12V-18A DC-DC Converter') });
  ok('Orion Smart 12V/12V-18A, convertisseur DC/DC : éteint · entrée 13,15 V · sortie non disponible · raison d\'arrêt 0x80 (arrêt moteur)');
  await both('ac', (m, r) => { assert.strictEqual(r.type, 8); assert.strictEqual(m.state, 6); near(m.v, 13.49); near(m.i, 0.4); assert.strictEqual(m.v2, null); assert.strictEqual(m.i2, null); assert.strictEqual(m.tc, 21); assert.strictEqual(m.iac, null); assert.strictEqual(MNm[r.model], 'Blue Smart IP22 Charger 12/30 (1)') });
  ok('Blue Smart IP22 12/30, chargeur AC : stockage · 13,49 V · 0,4 A · sorties 2 et 3 absentes · 21 °C · courant AC non disponible');
  await both('sbp', (m, r) => { assert.strictEqual(r.type, 9); assert.strictEqual(m.state, 249); assert.strictEqual(m.out, 1); assert.strictEqual(m.err, 0); near(m.vin, 13.07); near(m.vout, 13.07); assert.strictEqual(m.alarm, 0); assert.strictEqual(m.warn, 0); assert.strictEqual(m.off, 0); assert.strictEqual(MNm[r.model], 'Smart BatteryProtect 12/24V-65A') });
  ok('Smart BatteryProtect 12/24V-65A : actif · sortie active · entrée 13,07 V · sortie 13,07 V · aucune alarme');
  await both('mrs', (m, r) => { assert.strictEqual(r.type, 11); assert.strictEqual(m.state, 9); near(m.i, -12.8); near(m.v, 51.71); assert.strictEqual(m.acIn, 2); assert.strictEqual(m.acInW, 0); assert.strictEqual(m.acOutW, 722); assert.strictEqual(m.w, 0); assert.strictEqual(m.y, 5320); assert.strictEqual(MNm[r.model], 'Multi RS Solar 48V/6000VA/100A') });
  ok('Multi RS Solar 48V/6000VA/100A : onduleur · 51,71 V · −12,8 A · sortie AC 722 W · production du jour 5,32 kWh');
  await both('dcm', (m, r) => { assert.strictEqual(r.type, 13); assert.strictEqual(m.meter, -3); near(m.v, 12.52); assert.strictEqual(m.i, 0); near(m.vAux, -0.01); assert.strictEqual(m.auxMode, 0); assert.strictEqual(m.tAux, null) });
  ok('compteur d\'énergie DC : 12,52 V · 0 A · entrée auxiliaire (démarrage) −0,01 V');
  const SL = await P.evaluate(async hs => hs.map(h => { const H = s => Uint8Array.from(s.match(/../g).map(x => parseInt(x, 16))); return VBLE.VC.decodeRecord(5, H(h)).m }), SLI);
  [[3.31, 3.31, 3.31, 3.31, null, null, null, null], [3.31, 3.31, 3.31, 3.31, null, null, null, null], [3.31, 3.31, 3.31, 3.3, null, null, null, null], [3.31, 3.3, 3.3, 3.3, 3.3, 3.29, 3.3, 3.3], [3.36, 3.35, 3.35, 3.36, 3.35, 3.35, 3.35, 3.36]].forEach((c, i) => { SL[i].cells.forEach((v, j) => { if (c[j] == null) assert.strictEqual(v, null); else near(v, c[j]) }) });
  assert.deepStrictEqual(SL.map(m => [m.v, m.tc, m.bal, m.flags, m.errFlags]), [[13.24, 13, 3, 100663296, 0], [13.24, 14, 1, 100663296, 0], [13.23, 13, 3, 100663296, 0], [26.4, 37, 0, 100663296, 0], [26.83, 40, 1, 100663296, 0]]);
  ok('SmartLithium (5 enregistrements réels) : tensions de cellules (3,31 V…, cellules absentes = non disponible), batterie 13,24 / 13,23 / 26,40 / 26,83 V, température, état d\'équilibrage (déséquilibre / équilibré / inconnu)');
  const LY = await P.evaluate(h => { const H = s => Uint8Array.from(s.match(/../g).map(x => parseInt(x, 16))); return VBLE.VC.decodeRecord(10, H(h)).m }, LYNX);
  near(LY.soc, 99.5); near(LY.v, 26.99); near(LY.i, -0.6); assert.strictEqual(LY.tr, 14400); assert.strictEqual(LY.tc, null); assert.strictEqual(LY.err, 0); assert.strictEqual(LY.alarms, 5205); assert.strictEqual(LY.io, 5525); assert(!('ah' in LY));
  ok('Lynx Smart BMS (enregistrement réel) : 99,5 % · 26,99 V · −0,6 A · autonomie 14 400 min · température non disponible ; consommation Ah volontairement NON exposée (signe en désaccord entre le document et la bibliothèque)');
  const AUX = await P.evaluate(() => { const H = s => Uint8Array.from(s.match(/../g).map(x => parseInt(x, 16))), d = h => VBLE.VC.decodeRecord(2, H(h)).m; return { mid: d('ffffe6040000feff010000000080fe0c'), st: d('ffffe6040000feff000000000080feac'), tna: d('ffffe6040000ffff020000000080fede'), t: d('ffffe40400008888020000ae28af8a5c'), mppt: VBLE.VC.decodeRecord(1, H('0300fb09650032000901ffff31bc45ad')).m } });
  near(AUX.mid.vMid, 655.34); near(AUX.st.vAux, -0.02); assert.strictEqual(AUX.tna.tAux, null); near(AUX.t.tAux, 76.37); near(AUX.mppt.i, 10.1); near(AUX.mppt.v, 25.55); assert.strictEqual(AUX.mppt.w, 265); assert.strictEqual(AUX.mppt.y, 500); assert.strictEqual(AUX.mppt.il, null); assert.strictEqual(AUX.mppt.state, 3);
  ok('entrée auxiliaire du contrôleur : tension médiane 655,34 V, tension de démarrage −0,02 V (signée), température 0xFFFF = non disponible, 0x8888 → 76,37 °C ; MPPT 100 : 10,1 A · 25,55 V · 265 W · 500 Wh · charge de sortie non disponible (0x1FF)');

  console.log('Clé incorrecte, annonces tronquées, types inconnus, valeurs « non disponible »');
  const prc = (k, h) => P.evaluate(async ([k, h]) => { const H = s => Uint8Array.from((s.match(/../g) || []).map(x => parseInt(x, 16))); try { const r = await VBLE.VC.process(H(h), k === null ? null : H(k)); return r } catch (e) { return { thrown: String(e) } } }, [k, h]);
  let r = await prc('ffffffffffffffffffffffffffffffff', REAL.bm[1]); assert.strictEqual(r.st, 'badkey'); assert(!r.m); ok('clé incorrecte (premier octet ≠ octet de contrôle de l\'annonce) → « badkey », aucune mesure');
  r = await prc('aff4d0995b7d1e176c0c33ecb9e70dcf'.replace(/.$/, 'f'), REAL.bm[1]); assert.strictEqual(r.st, 'ok'); ok('contrôle de clé limité au premier octet : une clé dont seul le premier octet est juste passe le contrôle (comportement documenté par Victron)');
  r = await prc(null, REAL.bm[1]); assert.strictEqual(r.st, 'nokey'); assert(!r.m); ok('aucune clé enregistrée → « nokey », aucune mesure');
  const tr = REAL.bm[1].slice(0, 16 + 2 * 6); r = await prc(REAL.bm[0], tr); assert.strictEqual(r.st, 'trunc'); assert(!r.m); r = await prc(REAL.bm[0], REAL.bm[1].slice(0, 12)); assert.strictEqual(r.st, 'short');
  r = await prc(REAL.bm[0], ''); assert.strictEqual(r.st, 'short'); r = await prc(REAL.bm[0], '20' + REAL.bm[1].slice(2)); assert.strictEqual(r.st, 'notprod'); r = await prc(REAL.bm[0], REAL.bm[1].slice(0, 16)); assert.strictEqual(r.st, 'trunc');
  ok('annonce tronquée (données trop courtes pour le type) → « trunc » sans valeur ; en-tête incomplet → « short » ; premier octet ≠ 0x10 → « notprod » ; aucune exception');
  r = await prc(REAL.sol[0], REAL.sol[1].slice(0, 8) + '06' + REAL.sol[1].slice(10)); assert.strictEqual(r.st, 'type'); assert.strictEqual(r.unsupported, 'Inverter RS');
  r = await prc(REAL.sol[0], REAL.sol[1].slice(0, 8) + '7e' + REAL.sol[1].slice(10)); assert.strictEqual(r.st, 'type'); assert.strictEqual(r.unsupported, null); r = await prc(REAL.sol[0], REAL.sol[1].slice(0, 8) + '0f' + REAL.sol[1].slice(10)); assert.strictEqual(r.unsupported, 'Orion XS');
  r = await prc(REAL.sense[0], REAL.sense[1]); assert.strictEqual(r.st, 'model'); assert.strictEqual(r.label, 'Smart Battery Sense'); assert(!r.m);
  ok('types inconnus ou non décodés (Inverter RS 0x06, Orion XS 0x0F, 0x7E inconnu, Smart Battery Sense dont la disposition diffère) → état « type » / « model », jamais interprétés avec une mauvaise disposition');
  const naRec = { bm: [2, pack([[0xFFFF, 16], [0x7FFF, 16], [0, 16], [0xFFFF, 16], [3, 2], [0x3FFFFF, 22], [0xFFFFF, 20], [0x3FF, 10]], 15)], sol: [1, pack([[0xFF, 8], [0xFF, 8], [0x7FFF, 16], [0x7FFF, 16], [0xFFFF, 16], [0xFFFF, 16], [0x1FF, 9]], 12)],
    mrs: [11, pack([[0xFF, 8], [0xFF, 8], [0x7FFF, 16], [0x3FFF, 14], [3, 2], [0x7FFF, 16], [0x7FFF, 16], [0xFFFF, 16], [0xFFFF, 16]], 14)],
    vb: [12, pack([[0xFF, 8], [0xFF, 8], [0x7FFF, 16], [0x3FFF, 14], [3, 2], [0x3FFFF, 19], [0x3FFFF, 19], [3, 2], [0x7F, 7], [0x7F, 7]], 13)],
    sl: [5, pack([[0, 32], [0, 16], ...Array(8).fill([0x7F, 7]), [0xFFF, 12], [0xF, 4], [0x7F, 7]], 16)], ac: [8, pack([[0xFF, 8], [0xFF, 8], [0x1FFF, 13], [0x7FF, 11], [0x1FFF, 13], [0x7FF, 11], [0x1FFF, 13], [0x7FF, 11], [0x7F, 7], [0x1FF, 9]], 13)],
    sbp: [9, pack([[0xFF, 8], [0xFF, 8], [0xFF, 8], [0, 16], [0, 16], [0x7FFF, 16], [0xFFFF, 16], [0, 32]], 15)], dc: [4, pack([[0xFF, 8], [0xFF, 8], [0xFFFF, 16], [0x7FFF, 16], [0, 32]], 10)],
    inv: [3, pack([[0xFF, 8], [0, 16], [0x7FFF, 16], [0xFFFF, 16], [0x7FFF, 15], [0x7FF, 11]], 11)], dcm: [13, pack([[0, 16], [0x7FFF, 16], [0, 16], [0xFFFF, 16], [3, 2], [0x3FFFFF, 22]], 11)],
    ly: [10, pack([[0, 8], [0xFFFF, 16], [0x7FFF, 16], [0x7FFF, 16], [0, 16], [0, 18], [0x3FF, 10], [0, 20], [0x7F, 7]], 16)] };
  const NA = await P.evaluate(o => { const out = {}; Object.keys(o).forEach(k => { out[k] = VBLE.VC.decodeRecord(o[k][0], Uint8Array.from(o[k][1])).m }); return out }, Object.fromEntries(Object.entries(naRec).map(([k, [t, b]]) => [k, [t, [...b]]])));
  Object.keys(NA).forEach(k => assert(NA[k], "NA " + k + " non décodé"));
  const allNull = (o, ks) => ks.forEach(k => assert.strictEqual(o[k], null, k + ' = ' + o[k]));
  allNull(NA.bm, ['tr', 'v', 'i', 'ah', 'soc', 'vAux', 'vMid', 'tAux']); allNull(NA.sol, ['state', 'err', 'v', 'i', 'y', 'w', 'il']); allNull(NA.mrs, ['state', 'err', 'i', 'v', 'acIn', 'acInW', 'acOutW', 'w', 'y']);
  allNull(NA.vb, ['state', 'err', 'i', 'v', 'acIn', 'acInW', 'acOutW', 'alarm', 'tc', 'soc']); allNull(NA.sl, ['v', 'bal', 'tc']); assert(NA.sl.cells.every(c => c === null)); allNull(NA.ac, ['state', 'err', 'v', 'i', 'v2', 'i2', 'v3', 'i3', 'tc', 'iac']);
  allNull(NA.sbp, ['state', 'out', 'err', 'v', 'vout']); allNull(NA.dc, ['state', 'err', 'vin', 'v']); allNull(NA.inv, ['state', 'v', 'va', 'vac', 'iac']); allNull(NA.dcm, ['v', 'i', 'vAux']); allNull(NA.ly, ['tr', 'v', 'i', 'soc', 'tc']);
  ok('valeurs « non disponible » (0x7FFF, 0xFFFF, 0x3FF, 0x3FFFFF, 0x1FF, 0x7F, 0xFFF, 0x3FFFF… selon le champ) → null pour chaque type, jamais un nombre ; y compris le courant 22 bits (0x3FFFFF) que la bibliothèque de référence ne reconnaît pas');
  /* convertisseur (type 0x03) : aucun vecteur réel ; fabriqué selon le document Victron (bits 32… : état 8, alarme 16, tension 16, VA 16, tension AC 15, courant AC 11) et chiffré avec le AES de Node */
  const invAd = ad('5a'.repeat(16), 0xA2A0, 3, 777, pack([[9, 8], [0, 16], [1250, 16], [300, 16], [23000, 15], [13, 11]], 11));
  r = await prc('5a'.repeat(16), invAd); assert.strictEqual(r.st, 'ok'); assert.strictEqual(r.m.state, 9); near(r.m.v, 12.5); assert.strictEqual(r.m.va, 300); near(r.m.vac, 230); near(r.m.iac, 1.3);
  ok('convertisseur (0x03) : décodé selon le découpage du document Victron (recoupé avec victron-ble ; AUCUN vecteur réel disponible) : 12,50 V · 300 VA · 230,00 V · 1,3 A');
  /* annonces fabriquées pour le contrôleur de batterie et le solaire : le AES de Node chiffre, l'appli déchiffre */
  r = await prc(KS.svc, ad(KS.svc, 0xA389, 2, 4242, bm({ tr: 600, v: 12.84, i: -7.3, ah: -57.2, soc: 81.5 }))); assert.strictEqual(r.st, 'ok'); near(r.m.v, 12.84); near(r.m.i, -7.3); near(r.m.soc, 81.5); near(r.m.ah, -57.2); assert.strictEqual(r.m.tr, 600);
  ok('annonce fabriquée (AES de Node, nonce 4242) → l\'appli retrouve 12,84 V · −7,3 A · 81,5 % · −57,2 Ah · 600 min : compteur et découpage cohérents de bout en bout');
  if (errs.length) console.log(errs); assert.deepStrictEqual(errs, []); await P.context().close();

  /* ================= 4. Appareils : ajout, clé, rôle, balayage ================= */
  console.log('Réglages › Appareils Victron Energy en Bluetooth (Android, plugin simulé)');
  P = await mk(real, FAKE, { width: 390, height: 844 }, { theme: 'night' }); await openV(P);
  assert.strictEqual(await P.evaluate(() => window.__bt.calls.length), 0); assert.strictEqual(await P.evaluate(() => VBLE.platOK()), true);
  const T0 = await P.evaluate(() => ({ txt: document.getElementById('vbSet').innerText, dis: [...document.querySelectorAll('#vbSet button,#vbSet select,#vbSet input')].filter(e => e.disabled).length, summ: document.querySelector('[data-g=victron] summary').textContent }));
  assert(/Aucun appareil Victron Energy\./.test(T0.txt) && T0.dis === 0 && /Appareils Victron Energy en Bluetooth/.test(T0.summ)); ok('section visible dans Réglages, liste vide, tous les champs actifs ; rien n\'est demandé ni balayé tant que rien n\'est ajouté (0 appel au plugin)');
  await shot(P, 'victron-390-vide');
  await P.click('#vbAdd'); await pause(300);
  const F = await P.evaluate(() => { const m = document.querySelector('.vb-modal'), r = e => e.getBoundingClientRect(); return { h: [...m.querySelectorAll('input:not([type=checkbox]),select,button')].filter(e => e.offsetParent).map(e => [e.id || e.textContent.trim().slice(0, 12), Math.round(r(e).height)]), steps: m.querySelectorAll('.vb-ol li').length, type: document.getElementById('vbK').type, roles: [...document.querySelectorAll('#vbR option')].map(o => o.textContent) } });
  assert(F.h.every(([id, h]) => h >= 44), JSON.stringify(F.h.filter(([, h]) => h < 44))); assert.strictEqual(F.type, 'password'); assert.strictEqual(F.steps, 4); assert.strictEqual(F.roles.length, 9);
  ok('formulaire d\'ajout : tous les champs et boutons ≥ 44 px, clé masquée (type password), 4 étapes pour trouver la clé, 9 rôles : ' + F.roles.join(' / '));
  await P.evaluate(() => { document.querySelector('.vb-modal details').open = true }); await shot(P, 'victron-390-ajout-aide');
  await P.fill('#vbN', 'Shunt service'); await P.fill('#vbA', 'c1:5a:00:00:00:01'); await P.fill('#vbK', 'zz'); await P.click('#vbOk'); await pause(150);
  assert(/lettres A à F/.test(await P.textContent('#vbKe'))); await P.fill('#vbK', KS.svc.slice(2)); await P.click('#vbOk'); await pause(150); assert(/32 caractères hexadécimaux/.test(await P.textContent('#vbKe')));
  await P.fill('#vbA', 'pas une adresse'); await P.fill('#vbK', KS.svc); await P.click('#vbOk'); await pause(150); assert(/6 octets/.test(await P.textContent('#vbKe'))); await P.fill('#vbA', 'c1:5a:00:00:00:01'); await P.fill('#vbN', ''); await P.click('#vbOk'); assert(/nom/.test(await P.textContent('#vbKe')));
  ok('validation : clé avec caractères invalides / trop courte / adresse invalide / nom vide → message précis, rien d\'enregistré (' + await P.evaluate(() => VBLE.V().devs.length) + ' appareil)');
  await P.fill('#vbN', 'Shunt service'); await P.fill('#vbK', KS.svc.toUpperCase().match(/../g).join(':')); await P.check('#vbKs'); assert.strictEqual(await P.getAttribute('#vbK', 'type'), 'text'); await shot(P, 'victron-390-ajout-cle'); await P.click('#vbOk'); await pause(900);
  const D1 = await P.evaluate(() => { const d = VBLE.V().devs[0]; return { d: JSON.parse(JSON.stringify(d)), eq: JSON.parse(JSON.stringify(cfg.eq || {})), st: JSON.parse(localStorage.getItem('cfg')).vble.devs.length, ini: window.__bt.calls.filter(c => c.m === 'initialize').length, scan: window.__bt.calls.filter(c => c.m === 'requestLEScan').map(c => c.o) } });
  assert.strictEqual(D1.d.addr, 'C1:5A:00:00:00:01'); assert.strictEqual(D1.d.key, KS.svc); assert.strictEqual(D1.d.role, 'svc'); assert.strictEqual(D1.d.el, 'Servitude'); assert.strictEqual(D1.st, 1); assert('Servitude' in D1.eq.b);
  ok('ajout : adresse normalisée (C1:5A:…), clé collée en majuscules avec deux-points → 32 hexa minuscules, rôle « Batterie de service » → élément « Servitude » (celui du Cerbo) créé dans cfg.eq, enregistré');
  assert.strictEqual(D1.ini, 1); const sc = D1.scan[D1.scan.length - 1]; assert.strictEqual(sc.allowDuplicates, true); assert.strictEqual(sc.scanMode, 0);
  assert.deepStrictEqual(sc.manufacturerData.slice().sort((a, b) => a.companyIdentifier - b.companyIdentifier), [{ companyIdentifier: 737, dataPrefix: '10' }, { companyIdentifier: 1177, dataPrefix: '05' }]);
  ok('balayage unique : permission demandée à l\'ajout (initialize), requestLEScan avec allowDuplicates, SCAN_MODE_LOW_POWER (0) et filtre matériel Ruuvi 0x0499/05 + Victron 0x02E1/10 (annonces successives acceptées)');
  /* autres appareils */
  await P.evaluate(([K, M]) => { const c = VBLE.V(); [['Shunt démarrage', M.start, K.start, 'start', 'Démarrage'], ['Propulseur', M.bow, K.bow, 'bow', 'Propulseur'], ['MPPT', M.sol, K.sol, 'sol', 'MPPT']].forEach(([name, addr, key, role, el], i) => { c.devs.push({ id: 'x' + i, name, addr, key, role, el, src: '' }) }); saveCfg(); VBLE.render() }, [KS, MAC]);
  await P.evaluate(() => { VBLE.devs().forEach(d => { if (!d.model) d.model = 0 }) });
  const FB = (mac, o, k, m, t, nn, rec) => ad(k, m, t, nn, rec(o));
  await fire(P, MAC.bow, ad(KS.bow, 0xA389, 2, 100, bm({ tr: 120, v: 12.4, i: -42.5, ah: -9.5, soc: 18.0 })), -70); await pause(250);
  await fire(P, MAC.start, ad(KS.start, 0xA389, 2, 101, bm({ tr: null, v: 12.61, i: 0.2, ah: -3, soc: 97.0 })), -66); await pause(250);
  await fire(P, MAC.svc, ad(KS.svc, 0xA389, 2, 102, bm({ tr: 600, v: 12.84, i: -7.3, ah: -57.2, soc: 81.5 })), -61); await pause(250);
  await fire(P, MAC.sol, ad(KS.sol, 0xA042, 1, 103, sol({ state: 5, v: 13.65, i: 3.2, y: 1200, w: 45 })), -72); await pause(250);
  const G = await P.evaluate(() => { const B = JSON.parse(JSON.stringify(D.bats)), S = JSON.parse(JSON.stringify(D.sol)), e = enNow(); return { B, S, main: e.b && e.b.v, solW: e.solW, n: CLIMAT.BLE.n } });
  near(G.B.Servitude.v, 12.84); near(G.B.Servitude.i, -7.3); near(G.B.Servitude.soc, 81.5); near(G.B.Servitude.tr, 10); near(G.B['Démarrage'].v, 12.61); near(G.B['Démarrage'].soc, 97); near(G.B.Propulseur.v, 12.4); near(G.B.Propulseur.i, -42.5); near(G.B.Propulseur.soc, 18);
  assert('t' in G.B.Servitude && 'v' in G.B.Servitude); near(G.S.MPPT.w, 45); near(G.S.MPPT.y, 1.2);
  ok('mêmes données que le Cerbo : D.bats.Servitude {v 12,84 ; i −7,3 ; soc 81,5 ; tr 10 h}, D.bats.Démarrage {12,61 V ; 97 %}, 3e batterie D.bats.Propulseur {12,4 V ; −42,5 A ; 18 %}, D.sol.MPPT {45 W ; 1,2 kWh}');
  near(G.main, 12.84); near(G.solW, 45); ok('l\'énergie du moment (enNow : jauge de charge, schéma des flux) prend la batterie de SERVICE bien que le propulseur et le démarrage soient arrivés avant elle ; solaire 45 W');
  const AL = await P.evaluate(() => { alCheck(); return Object.keys(AL.act) }); assert(AL.includes('soc:Propulseur') && !AL.includes('soc:Servitude') && !AL.includes('soc:Démarrage')); ok('alarme existante « batterie basse » déclenchée sur la 3e batterie Bluetooth (18 % < 25 %), pas sur les deux autres : ' + AL.filter(x => /^soc:/.test(x)).join(', '));
  await P.evaluate(() => go('live')); await pause(1700); const BL = await P.evaluate(() => document.getElementById('batList').innerText); assert(/Servitude/.test(BL) && /Démarrage/.test(BL) && /Propulseur/.test(BL)); ok('jauges de l\'écran Direct : trois batteries listées (Servitude, Démarrage, Propulseur) alimentées par Bluetooth');
  /* mesures décodées : liste */
  await openV(P); const LT = await P.evaluate(() => [...document.querySelectorAll('#vbSet .vb-r')].map(r => r.innerText.replace(/\s+/g, ' ')));
  assert(/Shunt service/.test(LT[0]) && /81,5 %/.test(LT[0]) && /12,84 V/.test(LT[0]) && /Source : Bluetooth/.test(LT[0]) && /dBm/.test(LT[0]) && /SmartShunt 500A/.test(LT[0])); assert(/MPPT/.test(LT[3]) && /45 W/.test(LT[3]) && /13,65 V/.test(LT[3]) && /Maintien/.test(LT[3]) && /1\s?200 Wh/.test(LT[3]));
  ok('liste : « ' + LT[0] + ' »'); ok('liste : « ' + LT[3] + ' »');
  await shot(P, 'victron-390-liste'); await noOvf(P, 'liste 390');
  /* clé incorrecte, donnée périmée */
  await fire(P, MAC.svc, ad('ff' + KS.svc.slice(2), 0xA389, 2, 104, bm({ tr: 600, v: 11.11, i: 0, ah: 0, soc: 11 })), -61); await pause(250);
  const BK = await P.evaluate(() => { const d = VBLE.devs()[0], s = VBLE.status(d); return { m: s.m, st: s.st, sum: VBLE.summary(s), v: D.bats.Servitude.v } });
  assert.strictEqual(BK.st, 'badkey'); assert(!BK.m && /Clé incorrecte/.test(BK.sum) && !/11/.test(BK.sum)); near(BK.v, 12.84); ok('clé incorrecte : « ' + BK.sum + ' » ; aucune valeur affichée, rien écrit dans les jauges (la valeur 11,11 V de l\'annonce n\'est pas utilisée)');
  await fire(P, MAC.svc, ad(KS.svc, 0xA389, 2, 105, bm({ tr: 600, v: 12.9, i: -1, ah: -50, soc: 80 })), -61); await pause(250);
  assert.strictEqual(await P.evaluate(() => VBLE.status(VBLE.devs()[0]).st), 'ok'); ok('la bonne clé rétablit la lecture à l\'annonce suivante');
  const ST = await P.evaluate(() => { const d = VBLE.devs()[0]; const a = VBLE.status(d); VBLE.LV[d.id].ts -= 3 * 60000; const s = VBLE.status(d); return { fresh: a.stale, stale: s.stale, sum: VBLE.summary(s), src: s.src, strip: (VBLE.strip(), document.createElement('div')) && '' } });
  assert.strictEqual(ST.fresh, false); assert.strictEqual(ST.stale, true); assert(/^Pas de mesure depuis 3 min/.test(ST.sum) && !/12/.test(ST.sum) && ST.src === 'none'); ok('donnée de plus de 2 min : « ' + ST.sum + ' » (source « aucune », aucune valeur présentée comme actuelle)');
  const stl = await P.evaluate(() => { cfg.src = cfg.src; go('energy'); return null }); await pause(800);
  const EN = await P.evaluate(() => { const s = document.getElementById('vbStrip'); return s && s.innerText.replace(/\s+/g, ' ') }); assert(EN && /Shunt démarrage[\s\S]*Bluetooth[\s\S]*dBm[\s\S]*dernière annonce/.test(EN) && /Shunt service[\s\S]*Pas de mesure depuis 3 min/.test(EN)); ok('onglet Énergie : « ' + EN + ' »');
  await P.evaluate(() => { VBLE.LV[VBLE.devs()[0].id].ts = Date.now() }); await pause(1800); await shot(P, 'victron-390-energie'); await noOvf(P, 'énergie 390');
  assert.deepStrictEqual(errs, []); await P.context().close();

  /* ================= 5. Source des données : automatique / Cerbo / Bluetooth ================= */
  console.log('Choix de la source (faux Cerbo MQTT sur WebSocket)');
  const cb = await fakeCerbo();
  P = await mk({ ...real, cerbo: '127.0.0.1:' + cb.port }, FAKE); await pause(800);
  await P.evaluate(([K, M]) => { const c = VBLE.V(); c.devs.push({ id: 'a0', name: 'Shunt service', addr: M.svc, key: K.svc, role: 'svc', el: 'Servitude', src: '' }, { id: 'a1', name: 'MPPT', addr: M.sol, key: K.sol, role: 'sol', el: 'MPPT 273', src: '' }); saveCfg(); window.__t = { svc: 0, k: 0 } }, [KS, MAC]);
  await P.evaluate(() => CLIMAT.bleStart()); await pause(500);
  const svcAd = (v, nn) => ad(KS.svc, 0xA389, 2, nn, bm({ tr: 600, v, i: -7.3, ah: -57.2, soc: 81.5 })), solAd = (w, nn) => ad(KS.sol, 0xA042, 1, nn, sol({ state: 5, v: 13.65, i: 3.2, y: 1200, w }));
  const vS = () => P.evaluate(() => D.bats.Servitude && D.bats.Servitude.v), wS = () => P.evaluate(() => D.sol['MPPT 273'] && D.sol['MPPT 273'].w), setSrc = (s, per) => P.evaluate(([s, per]) => { VBLE.V().src = s; VBLE.devs().forEach(d => { d.src = per || '' }); VBLE.render() }, [s, per || '']);
  const pubC = async (v, w) => { cb.pub('N/abc123/system/0/Dc/Battery/Voltage', v); cb.pub('N/abc123/solarcharger/273/CustomName', 'MPPT 273'); cb.pub('N/abc123/solarcharger/273/Yield/Power', w); await pause(400) };
  await pubC(13.25, 99); assert.strictEqual(await P.evaluate(() => CLER = null) || 1, 1);
  near(await vS(), 13.25); assert.strictEqual(await wS(), 99); assert.strictEqual(await P.evaluate(() => CER.st), 'connecté'); ok('Cerbo connecté : Servitude 13,25 V et MPPT 273 99 W lus par le Cerbo');
  await fire(P, MAC.svc, svcAd(12.84, 200), -60); await fire(P, MAC.sol, solAd(45, 201), -60); await pause(300);
  near(await vS(), 13.25); assert.strictEqual(await wS(), 99); const A1 = await P.evaluate(() => VBLE.status(VBLE.devs()[0])); assert.strictEqual(A1.src, 'cerbo'); near(A1.m.v, 12.84); ok('« Automatique » et Cerbo qui répond : les valeurs du Cerbo restent (13,25 V, 99 W), le Bluetooth est reçu mais non utilisé ; source affichée « Cerbo »');
  await P.evaluate(() => { VBLE.CS['b:Servitude'] = Date.now() - 40000; VBLE.CS['s:MPPT 273'] = Date.now() - 40000 }); await fire(P, MAC.svc, svcAd(12.86, 202), -60); await fire(P, MAC.sol, solAd(46, 203), -60); await pause(300);
  near(await vS(), 12.86); assert.strictEqual(await wS(), 46); const A2 = await P.evaluate(() => VBLE.status(VBLE.devs()[0])); assert.strictEqual(A2.src, 'ble'); ok('« Automatique » et Cerbo muet depuis plus de 30 s : bascule sur le Bluetooth (12,86 V, 46 W), source affichée « Bluetooth »');
  await pubC(13.3, 100); near(await vS(), 13.3); assert.strictEqual(await P.evaluate(() => VBLE.status(VBLE.devs()[0]).src), 'cerbo'); ok('le Cerbo revient : il reprend la main (13,30 V)');
  await setSrc('cerbo'); await fire(P, MAC.svc, svcAd(12.5, 204), -60); await pause(300); near(await vS(), 13.3); assert.strictEqual(await P.evaluate(() => VBLE.wanted()), false);
  await P.evaluate(() => { VBLE.CS['b:Servitude'] = Date.now() - 400000 }); await fire(P, MAC.svc, svcAd(12.5, 205), -60); await pause(300); near(await vS(), 13.3);
  ok('« Cerbo uniquement » : annonces Bluetooth ignorées même si le Cerbo est muet ; le balayage n\'est plus nécessaire (wanted = false)');
  await setSrc('ble'); await P.evaluate(() => CLIMAT.bleSync()); await fire(P, MAC.svc, svcAd(12.7, 206), -60); await pause(300); near(await vS(), 12.7); await pubC(14.0, 150); near(await vS(), 12.7); assert.strictEqual(await wS(), 100);
  assert.strictEqual(await P.evaluate(() => VBLE.wanted()), true); ok('« Bluetooth uniquement » : le Cerbo publie 14,0 V / 150 W : ignorés (le solaire reste à 100 W) ; 12,70 V reçu en Bluetooth conservé ; les totaux système du Cerbo ne sont pas bloqués');
  await fire(P, MAC.sol, solAd(47, 207), -60); await pause(300); assert.strictEqual(await wS(), 47);
  await setSrc('cerbo', 'ble'); await P.evaluate(() => { VBLE.devs()[1].src = 'cerbo' }); await fire(P, MAC.svc, svcAd(12.6, 208), -60); await fire(P, MAC.sol, solAd(48, 209), -60); await pause(300); near(await vS(), 12.6); assert.strictEqual(await wS(), 47);
  ok('choix par appareil prioritaire : réglage général « Cerbo », shunt forcé en Bluetooth (12,60 V lu), MPPT forcé au Cerbo (annonce à 48 W ignorée)');
  assert.deepStrictEqual(errs, []); cb.close(); await P.context().close();

  /* ================= 6. Recherche, modification, ordre, suppression, sauvegarde ================= */
  console.log('Recherche, modification, ordre, suppression, sauvegarde');
  P = await mk(real, FAKE, { width: 390, height: 844 }, { theme: 'day' }); await openV(P);
  await P.click('#vbScan'); await pause(700); assert.strictEqual(await P.evaluate(() => window.__bt.calls.filter(c => c.m === 'requestLEScan').pop().o.scanMode), 1); ok('« Rechercher » : balayage en mode équilibré (1) pendant la recherche');
  assert(/Aucun appareil Victron Energy entendu/.test(await P.textContent('#vbWz'))); await shot(P, 'victron-390-recherche-vide');
  await fire(P, 'D4:11:22:33:44:55', ad(KS.svc, 0xA389, 2, 300, bm({ tr: 600, v: 12.84, i: -7.3, ah: -57.2, soc: 81.5 })), -52); await fire(P, 'E5:22:33:44:55:66', ad(KS.sol, 0xA042, 1, 301, sol({ state: 5, v: 13.65, i: 3.2, y: 1200, w: 45 })), -71);
  await fire(P, 'F6:33:44:55:66:77', ad(KS.sol, 0xA3A4, 2, 302, bm({ tr: 0, v: 12, i: 0, ah: 0, soc: 50 })), -80); await fire(P, 'A7:44:55:66:77:88', ad(KS.sol, 0x1234, 6, 303, sol({ state: 5, v: 13, i: 3, y: 1200, w: 45 })), -85); await fire(P, '0A:55:66:77:88:99', '0f0102', -90); await pause(1300);
  const SLst = await P.evaluate(() => [...document.querySelectorAll('#vbWz .vb-r')].map(r => ({ t: r.innerText.replace(/\s+/g, ' '), add: !!r.querySelector('[data-add]') })));
  assert.strictEqual(SLst.length, 4); assert(/D4:11:22:33:44:55[\s\S]*SmartShunt 500A\/50mV[\s\S]*Contrôleur de batterie[\s\S]*-52 dBm \(signal fort\)/.test(SLst[0].t) && SLst[0].add); assert(/BlueSolar Charger MPPT 75\/15[\s\S]*Régulateur solaire/.test(SLst[1].t));
  assert(/Smart Battery Sense : pas encore décodé/.test(SLst[2].t) && !SLst[2].add); assert(/de type 6 \(Inverter RS\) : pas encore décodé/.test(SLst[3].t) && !SLst[3].add);
  ok('liste des appareils entendus (signal le plus fort en tête) : « ' + SLst.map(x => x.t.slice(0, 110)).join(' || ') + ' » ; annonce non Victron (0x0f…) ignorée ; types non décodés listés sans bouton « Ajouter »');
  await shot(P, 'victron-390-recherche'); await noOvf(P, 'recherche 390');
  await P.click('#vbWz [data-add="D4:11:22:33:44:55"]'); await pause(400);
  const PF = await P.evaluate(() => ({ a: document.getElementById('vbA').value, n: document.getElementById('vbN').value, r: document.getElementById('vbR').value, e: document.getElementById('vbE').value }));
  assert.deepStrictEqual(PF, { a: 'D4:11:22:33:44:55', n: 'SmartShunt 500A/50mV', r: 'svc', e: 'Servitude' }); ok('« Ajouter » depuis la recherche : formulaire prérempli (adresse, nom du modèle, rôle déduit du type = batterie de service, élément Servitude)');
  await P.fill('#vbK', KS.svc); await P.fill('#vbN', 'Shunt service'); await P.click('#vbOk'); await pause(300);
  await P.evaluate(() => { const c = VBLE.V(); c.devs.push({ id: 'b1', name: 'MPPT', addr: 'E5:22:33:44:55:66', key: '', role: 'sol', el: '', src: '' }); saveCfg(); VBLE.render() });
  await P.click('[data-g=victron] summary'); await P.click('[data-g=victron] summary'); await pause(300);
  await fire(P, 'E5:22:33:44:55:66', ad(KS.sol, 0xA042, 1, 304, sol({ state: 5, v: 13.65, i: 3.2, y: 1200, w: 45 })), -71); await pause(1900);
  assert(/Clé de chiffrement absente/.test(await P.evaluate(() => document.querySelectorAll('#vbSet .vb-r')[1].innerText))); ok('appareil ajouté sans clé : « Clé de chiffrement absente… », aucune valeur');
  await P.evaluate(() => document.querySelectorAll('#vbSet [data-mv="1"]')[0].click()); await pause(200); assert.deepStrictEqual(await P.evaluate(() => VBLE.devs().map(d => d.name)), ['MPPT', 'Shunt service']); await P.evaluate(() => document.querySelectorAll('#vbSet [data-mv="-1"]')[1].click()); await pause(200);
  assert.deepStrictEqual(await P.evaluate(() => VBLE.devs().map(d => d.name)), ['Shunt service', 'MPPT']); ok('réordonner : ↓ puis ↑ (l\'ordre est mémorisé)');
  await P.click('#vbSet [data-ed="b1"]'); await pause(300); const EDV = await P.evaluate(() => ({ k: document.getElementById('vbK').value, ph: document.getElementById('vbK').placeholder, ty: document.getElementById('vbK').type })); assert.strictEqual(EDV.k, ''); assert.strictEqual(EDV.ty, 'password');
  await P.fill('#vbN', 'MPPT bimini'); await P.fill('#vbK', KS.sol); await P.selectOption('#vbS', 'ble'); await P.fill('#vbE', 'MPPT Bimini'); await P.click('#vbOk'); await pause(300);
  const ED = await P.evaluate(() => { const d = VBLE.devs()[1]; return { n: d.name, k: d.key, s: d.src, e: d.el, eq: Object.keys(cfg.eq.b) } }); assert.deepStrictEqual([ED.n, ED.k, ED.s, ED.e], ['MPPT bimini', KS.sol, 'ble', 'MPPT Bimini']); ok('modifier : renommer, saisir la clé après coup, forcer la source Bluetooth, changer l\'élément alimenté (MPPT Bimini)');
  await fire(P, 'E5:22:33:44:55:66', ad(KS.sol, 0xA042, 1, 305, sol({ state: 5, v: 13.65, i: 3.2, y: 1200, w: 45 })), -71); await pause(300); assert.strictEqual(await P.evaluate(() => D.sol['MPPT Bimini'] && D.sol['MPPT Bimini'].w), 45); ok('clé ajoutée après coup : l\'annonce suivante est décodée et alimente D.sol[\'MPPT Bimini\']');
  /* sauvegarde */
  const BKP = await P.evaluate(() => { const a = VBLE.exportBackup(); VBLE.V().bkKeys = true; const b = VBLE.exportBackup(); VBLE.V().bkKeys = false; return { a, b } });
  assert(BKP.a.devs.length === 2 && BKP.a.devs.every(d => !('key' in d)) && !JSON.stringify(BKP.a).includes(KS.svc) && !JSON.stringify(BKP.a).includes(KS.sol)); assert(BKP.b.devs.every(d => /^[0-9a-f]{32}$/.test(d.key)));
  ok('sauvegarde : par défaut AUCUNE clé (ni dans les appareils, ni ailleurs dans le JSON) ; avec « Inclure les clés » : clés présentes');
  await P.evaluate(() => { document.getElementById('vbBk').click() }); assert.strictEqual(await P.evaluate(() => VBLE.V().bkKeys), true); await P.evaluate(() => { document.getElementById('vbBk').click() });
  const ALLB = await P.evaluate(async () => { let txt = ''; const orig = window.download; window.download = (n, t) => { txt = t }; document.getElementById('bExport').click(); await new Promise(r => setTimeout(r, 800)); window.download = orig; return txt });
  assert(ALLB.length > 100 && /"victron"/.test(ALLB) && !ALLB.includes(KS.svc) && !ALLB.includes(KS.sol)); ok('« Exporter tout (JSON) » : section victron présente, clés absentes du fichier');
  const IMP = await P.evaluate(([K, J]) => { const o = JSON.parse(J).victron; const n0 = VBLE.devs().length; VBLE.V().devs.length = 0; const n = VBLE.importBackup(o); const d = VBLE.devs(); VBLE.importBackup({ v: 1, devs: [{ name: 'x', addr: d[0].addr, key: K.svc }] }); return { n0, n, nm: VBLE.devs().map(d => d.name), key0: VBLE.devs()[0].key } }, [KS, ALLB]);
  assert.strictEqual(IMP.n, 2); assert.deepStrictEqual(IMP.nm, ['Shunt service', 'MPPT bimini']); assert.strictEqual(IMP.key0, KS.svc); ok('import : appareils restaurés sans clé (statut « clé absente »), la clé se ressaisit ou s\'importe si elle figurait dans le fichier');
  await P.evaluate(([k]) => { VBLE.devs()[1].key = k; saveCfg(); VBLE.render(); document.querySelectorAll('#vbSet [data-ed]')[1].click() }, [KS.sol]); await pause(300); assert((await P.evaluate(() => localStorage.getItem('cfg'))).includes(KS.sol)); P.once('dialog', d => d.accept()); await P.click('#vbDel'); await pause(300); assert.deepStrictEqual(await P.evaluate(() => VBLE.devs().map(d => d.name)), ['Shunt service']);
  assert(!(await P.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('cfg')).vble.devs))).includes(KS.sol)); ok('supprimer : appareil et sa clé retirés du stockage local');
  assert.deepStrictEqual(errs, []); await P.context().close();

  /* ================= 7. Plateformes sans Bluetooth exploitable ================= */
  console.log('Plateformes sans Bluetooth exploitable : section visible mais grisée');
  const MACINIT = 'window.carnetMac={platform:"mac",connect:()=>Promise.resolve(),disconnect:()=>Promise.resolve(),keepAwake:()=>Promise.resolve(),http:()=>Promise.resolve({ok:true}),on(){},off(){}}';
  for (const [nom, init] of [['navigateur', ''], ['Mac (Electron)', MACINIT]]) {
    P = await mk(real, init); await openV(P);
    const G = await P.evaluate(() => ({ ok: VBLE.platOK(), na: (document.getElementById('vbNa') || {}).textContent, dis: ['vbAdd', 'vbScan', 'vbSrc', 'vbStale', 'vbBk', 'vbOn'].map(i => { const e = document.getElementById(i); return e && e.disabled }), ble: document.querySelector('#vbSrc option[value=ble]').disabled, vis: document.querySelector('[data-g=victron]').offsetParent !== null, help: !document.getElementById('vbHelp').disabled, wanted: VBLE.wanted() }));
    assert(!G.ok && G.vis && G.dis.every(Boolean) && G.ble && /Android/.test(G.na) && G.help && !G.wanted, JSON.stringify(G)); ok(nom + ' : section visible, champs et boutons grisés, « Bluetooth uniquement » désactivé, explication : « ' + G.na.slice(0, 120) + '… »');
    await shot(P, 'victron-390-grise-' + (nom[0] === 'M' ? 'mac' : 'navigateur')); await P.context().close();
  }
  P = await mk(real, '', { width: 390, height: 844 }); await P.evaluate(() => { const c = VBLE.V(); c.devs.push({ id: 'z', name: 'MPPT', addr: 'AA:BB:CC:DD:EE:FF', key: '', role: 'sol', el: 'MPPT', src: 'ble' }); c.src = 'ble'; saveCfg() });
  assert.strictEqual(await P.evaluate(() => { VBLE.cerboPath('electrical.solar.MPPT.panelPower'); return VBLE.cerboPath('electrical.solar.MPPT.panelPower') }), true); ok('un choix « Bluetooth uniquement » mémorisé mais impossible ici (navigateur) : les valeurs du Cerbo ne sont PAS bloquées, aucune erreur'); await P.context().close();

  /* ================= 8. Mode démo ================= */
  console.log('Mode démo');
  P = await mk(demo, FAKE, { width: 390, height: 844 }, { theme: 'night' }); await openV(P); await pause(1200);
  const DM = await P.evaluate(() => ({ rows: [...document.querySelectorAll('#vbSet .vb-r')].map(r => r.innerText.replace(/\s+/g, ' ')), cfgDevs: (cfg.vble || { devs: [] }).devs.length, note: document.getElementById('vbSet').innerText.includes('appareils fictifs'), calls: window.__bt.calls.length, on: document.getElementById('vbOn') }));
  assert.strictEqual(DM.rows.length, 3); assert(DM.rows.every(r => /fictif/.test(r))); assert(/Shunt service/.test(DM.rows[0]) && /Shunt démarrage/.test(DM.rows[1]) && /MPPT/.test(DM.rows[2]) && /SmartShunt 500A/.test(DM.rows[0]) && /BlueSolar Charger MPPT 75\/15/.test(DM.rows[2]));
  assert.strictEqual(DM.cfgDevs, 0); assert(DM.note); assert.strictEqual(DM.calls, 0); assert.strictEqual(DM.on, null); ok('démo : 2 shunts + 1 MPPT fictifs marqués « fictif », valeurs tirées du simulateur ; rien dans cfg.vble, aucun appel Bluetooth, pas de bouton d\'écoute : « ' + DM.rows[2] + ' »');
  await shot(P, 'victron-390-demo'); await noOvf(P, 'démo 390');
  await P.click('#vbScan'); await pause(1200); const DS = await P.evaluate(() => document.getElementById('vbWz').innerText.replace(/\s+/g, ' ')); assert(/Shunt service/.test(DS) && /fictif/.test(DS)); await P.click('#vbWzX');
  await P.evaluate(() => go('energy')); await pause(1200); const DE = await P.evaluate(() => document.getElementById('vbStrip').innerText.replace(/\s+/g, ' ')); assert(/Shunt service[\s\S]*fictif[\s\S]*Bluetooth[\s\S]*dBm/.test(DE)); ok('démo : recherche (3 appareils fictifs) et onglet Énergie (« ' + DE + ' »)');
  await P.evaluate(() => { VBLE.render(); document.querySelectorAll('#vbSet [data-ed]')[0].click() }); await pause(300); await P.fill('#vbN', 'Shunt A'); await P.click('#vbOk'); await pause(300);
  assert.strictEqual(await P.evaluate(() => (cfg.vble || { devs: [] }).devs.length), 0); ok('démo : modifier un appareil fictif ne touche pas aux vrais réglages (cfg.vble reste vide)');
  assert.deepStrictEqual(errs, []); await P.context().close();
  P = await mk({ ...demo, look: 'classic' }, FAKE, { width: 390, height: 844 }, { theme: 'night' }); await openV(P); await shot(P, 'victron-390-demo-classique'); await noOvf(P, 'classique 390'); await P.context().close();

  /* ================= 9. Traductions, aide, grands écrans, aucune erreur ================= */
  console.log('Traductions, aide, 1440 × 900');
  const ENS = { en: [/Source of the Victron Energy data/, /Search for Victron Energy devices/, /Instant readout/, /Add a device/], nl: [/Bron van de gegevens van Victron Energy/, /Apparaten van Victron Energy zoeken/, /Apparaat toevoegen/], de: [/Quelle der Daten von Victron Energy/, /Geräte von Victron Energy suchen/, /Gerät hinzufügen/], es: [/Fuente de los datos Victron Energy|Fuente de los datos de Victron Energy/, /Buscar aparatos de Victron Energy/, /Añadir un aparato/] };
  for (const [lg, res] of Object.entries(ENS)) {
    P = await mk({ ...real, lang: lg }, FAKE); await P.evaluate(([K, M]) => { const c = VBLE.V(); c.devs.push({ id: 't', name: 'S', addr: M.svc, key: K.svc, role: 'svc', el: 'Servitude', src: '' }); saveCfg() }, [KS, MAC]); await openV(P);
    await fire(P, MAC.svc, ad(KS.svc, 0xA389, 2, 400, bm({ tr: 600, v: 12.84, i: -7.3, ah: -57.2, soc: 81.5 })), -61); await pause(1500);
    const t = await P.evaluate(() => document.getElementById('vbSet').innerText); res.forEach(re => assert(re.test(t), lg + ' : ' + re + ' — ' + t.slice(0, 300)));
    assert(!/Ajouter un appareil|Source des données|Batterie de service|Chaque appareil peut|Lis l'énergie/.test(t), lg + ' : texte français restant');
    await P.click('#vbAdd'); await pause(300); const m = await P.evaluate(() => document.querySelector('.vb-modal').innerText); assert(!/Où trouver|Clé de chiffrement|Alimente l'élément|Rôle|Nom\n/.test(m), lg + ' formulaire non traduit : ' + m.slice(0, 200)); await P.click('#vbNo');
    await P.click('#vbScan'); await pause(900); const w = await P.evaluate(() => document.querySelector('.vb-modal').innerText); assert(!/Appareils Victron Energy entendus|dernière annonce|Terminer|Rechercher les appareils/.test(w), lg + ' recherche non traduite : ' + w.slice(0, 200)); await P.click('#vbWzX');
    await P.evaluate(() => go('energy')); await pause(900); const st = await P.evaluate(() => document.getElementById('vbStrip').innerText); assert(!/dernière annonce|Appareils Victron Energy/.test(st), lg + ' énergie non traduite : ' + st);
    const hp = await P.evaluate(() => { const h = HELP.find(x => /Victron/.test(x[0][0])); return h && h[0][['fr', 'nl', 'en', 'de', 'es'].indexOf(document.documentElement.lang === '' ? 'fr' : 'fr')] });
    ok(lg + ' : réglages, formulaire, recherche et onglet Énergie traduits'); await P.context().close() }
  P = await mk(real, FAKE); const HLP = await P.evaluate(() => { const h = HELP.find(x => /Victron/.test(x[0][0])); return h ? { titres: h[0], n: h[1].length, tailles: h[1].map(p => p.length), vide: h[1].some(p => p.some(t => !t || t.length < 40)), txt: h[1].map(p => p[0]).join(' ') } : null });
  assert(HLP && HLP.n === 6 && HLP.tailles.every(x => x === 5) && !HLP.vide); assert(/Instant readout/.test(HLP.txt) && /Afficher les données de chiffrement/.test(HLP.txt) && /lecture seule/.test(HLP.txt) && /Android/.test(HLP.txt)); ok('aide intégrée : 6 rubriques × 5 langues (à quoi ça sert, où trouver la clé, appareils pris en charge, rôles, choix de la source, limites) : ' + HLP.titres.join(' | '));
  await P.evaluate(() => openHelp()); await pause(800); const HT = await P.evaluate(() => document.getElementById('v-help').innerText); assert(/Victron Energy en Bluetooth/.test(HT)); ok('l\'aide intégrée affiche la rubrique « Victron en Bluetooth (énergie sans Cerbo) »'); await P.context().close();
  P = await mk(real, FAKE, { width: 1440, height: 900 }, { theme: 'day' }); await P.evaluate(([K, M]) => { const c = VBLE.V(); [['Shunt service', M.svc, K.svc, 'svc', 'Servitude'], ['Shunt démarrage', M.start, K.start, 'start', 'Démarrage'], ['Propulseur d\'étrave', M.bow, K.bow, 'bow', 'Propulseur'], ['MPPT bimini', M.sol, K.sol, 'sol', 'MPPT']].forEach(([name, addr, key, role, el], i) => c.devs.push({ id: 'w' + i, name, addr, key, role, el, src: '' })); saveCfg() }, [KS, MAC]);
  await openV(P); await P.click('#vbOn'); await pause(500);
  await fire(P, MAC.svc, ad(KS.svc, 0xA389, 2, 500, bm({ tr: 600, v: 12.84, i: -7.3, ah: -57.2, soc: 81.5 })), -61); await fire(P, MAC.start, ad(KS.start, 0xA389, 2, 501, bm({ tr: null, v: 12.61, i: 0.2, ah: -3, soc: 97 })), -66); await fire(P, MAC.bow, ad(KS.bow, 0xA389, 2, 502, bm({ tr: 120, v: 12.4, i: -42.5, ah: -9.5, soc: 78 })), -70); await fire(P, MAC.sol, ad(KS.sol, 0xA042, 1, 503, sol({ state: 5, v: 13.65, i: 3.2, y: 1200, w: 45 })), -72); await pause(400);
  await P.evaluate(() => { const d = document.querySelector('[data-g=victron]'); d.open = true; VBLE.render(); d.scrollIntoView() }); await pause(500); await shot(P, 'victron-1440-reglages'); await noOvf(P, 'réglages 1440');
  await P.click('#vbAdd'); await pause(300); await P.fill('#vbN', 'Chargeur de quai'); await P.fill('#vbA', 'C1:5A:00:00:00:09'); await P.fill('#vbK', KS.start.match(/../g).join(' ')); await P.selectOption('#vbR', 'shore'); await shot(P, 'victron-1440-ajout'); await noOvf(P, 'ajout 1440'); await P.click('#vbNo');
  await P.evaluate(() => go('energy')); await pause(1700); await shot(P, 'victron-1440-energie'); await noOvf(P, 'énergie 1440'); ok('aucun débordement horizontal à 1440 × 900 (réglages, formulaire, onglet Énergie) ; à 390 × 844 (vide, liste, formulaire, recherche, énergie, démo, classique, grisé)'); await P.context().close();
  P = await mk(real, FAKE, { width: 390, height: 844 }); await P.evaluate(() => { const c = VBLE.V(); c.devs.push({ id: 'o', name: 'Un nom d\'appareil vraiment très long pour vérifier le retour à la ligne sans débordement horizontal', addr: 'AA:BB:CC:DD:EE:FF', key: '', role: 'bat', el: 'Une batterie au nom aussi très long', src: '' }); saveCfg() }); await openV(P); await noOvf(P, 'nom très long 390'); await P.context().close(); ok('noms d\'appareil et d\'élément très longs : retour à la ligne, pas de débordement');
  /* toute chaîne de l'interface Victron a sa ligne FR|NL|EN|DE|ES dans RAW */
  { const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8'), blk = html.slice(html.indexOf('/* @@VICTRON-BLE-JS'), html.indexOf('const HELP_VB')), raw = html.slice(html.indexOf('const RAW=`') + 11), keys = new Map();
    raw.slice(0, raw.indexOf('`')).split('\n').forEach(l => { const a = l.split('|'); if (a.length === 5) keys.set(a[0], a) });
    const S = new Set(); for (const m of blk.matchAll(/T\('((?:[^'\\]|\\.)*)'\)/g)) S.add(m[1].replace(/\\'/g, "'")); for (const m of blk.matchAll(/(?:\bn|nom):'((?:[^'\\]|\\.)*)'/g)) S.add(m[1].replace(/\\'/g, "'"));
    for (const m of blk.matchAll(/(?:OPS|OPS_MRS|OPS_VEB|ERR_TXT|BAL|ACIN|OUTS)=\{[^}]*\}|ALARMS=\[[\s\S]*?\]\];/g)) for (const x of m[0].matchAll(/'((?:[^'\\]|\\.)*)'/g)) S.add(x[1].replace(/\\'/g, "'"));
    for (const x of ['Avertissement', 'Test']) S.add(x); const miss = [...S].filter(x => !keys.has(x)), same = [...S].filter(x => keys.has(x) && keys.get(x).slice(1).every(t => t === keys.get(x)[0]));
    assert.deepStrictEqual(miss, []); assert(S.size > 150, 'extraction : ' + S.size); ok(S.size + ' textes de l\'interface Victron (T(), rôles, états, alarmes, erreurs) : tous ont leur ligne FR|NL|EN|DE|ES dans RAW (' + same.length + ' identiques dans toutes les langues : noms de produits)') }
  assert.deepStrictEqual(errs, []); ok('aucune erreur JavaScript dans toute la série');
  await b.close(); srv.close(); console.log('\n' + n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1) });
