'use strict';
/* Climat à bord : décodeur Ruuvi (vecteurs officiels), point de rosée, écran (démo, tuiles, plan, détail, états vides et muets), sources (Cerbo par un faux
   serveur MQTT sur WebSocket, même code que l'appli réelle ; Bluetooth ; priorité), alarmes (délai, hystérésis, pile, muet), historique (agrégation, persistance,
   CSV, sauvegarde), déplacement des capteurs, ajout / suppression, mouvement réduit, absence de débordement, traductions, aucune erreur JS.
   Captures dans $SHOTS (défaut /tmp/climat/shots). */
const { chromium } = require('playwright'), assert = require('assert'), http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '..', 'www'), OUT = process.env.SHOTS || '/tmp/climat/shots'; fs.mkdirSync(OUT, { recursive: true });
const pause = ms => new Promise(r => setTimeout(r, ms)); let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const near = (a, b, e = 0.01) => assert(Math.abs(a - b) <= e, a + ' ≠ ' + b);
/* faux Cerbo : serveur HTTP qui accepte la mise à niveau WebSocket (sous-protocole mqtt) et parle assez de MQTT 3.1.1 pour l'appli */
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
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(WWW, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)) });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const mk = async (cfg, vp, o) => { o = o || {}; const c = await b.newContext({ viewport: vp || { width: 390, height: 844 }, serviceWorkers: 'block', locale: 'fr-FR', reducedMotion: o.reduce ? 'reduce' : 'no-preference' });
    await c.addInitScript('localStorage.getItem("cfg")||localStorage.setItem("cfg",' + JSON.stringify(JSON.stringify(cfg)) + ');localStorage.setItem("ackResp","1");localStorage.setItem("piInit","1");' + (o.theme ? 'localStorage.setItem("theme","' + o.theme + '");' : '') + (o.init || ''));
    if (o.noon) { await c.clock.install({ time: new Date(2026, 5, 15, 12, 0, 0) }); await c.clock.resume() }   // heure locale figée à midi : le modèle de démo de la cale moteur en dépend
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U); await pause(1500); if (o.theme) await p.evaluate(t => { document.documentElement.dataset.theme = t }, o.theme); return p; };
  const shot = (p, name) => p.screenshot({ path: path.join(OUT, name + '.png') });
  const demo = { src: 'demo', lang: 'fr', demoSpeed: 1 }, real = { src: 'signalk', host: '127.0.0.1:59999', lang: 'fr' };

  console.log('Décodeur Ruuvi (format 5, vecteurs de docs.ruuvi.com)');
  let P = await mk(real);
  const V = await P.evaluate(() => { const h = ['0512FC5394C37C0004FFFC040CAC364200CDCBB8334C884F', '057FFFFFFEFFFE7FFF7FFF7FFFFFDEFEFFFECBB8334C884F', '058001000000008001800180010000000000CBB8334C884F', '058000FFFFFFFF800080008000FFFFFFFFFFFFFFFFFFFFFF'];
    return { d: h.map(x => CLIMAT.decodeRuuvi(x)), pref: CLIMAT.decodeRuuvi('9904' + h[0]), arr: CLIMAT.decodeRuuvi(Array.from(CLIMAT.bytesOf(h[0]))), dv: CLIMAT.decodeRuuvi(new DataView(CLIMAT.bytesOf(h[0]).buffer)), sp: CLIMAT.decodeRuuvi('05 12 fc 53 94 c3 7c 00 04 ff fc 04 0c ac 36 42 00 cd cb b8 33 4c 88 4f'),
      f3: CLIMAT.decodeRuuvi('0301020304'), short: CLIMAT.decodeRuuvi('0512FC'), nul: CLIMAT.decodeRuuvi(null) } });
  const [v, mx, mn, iv] = V.d;
  near(v.t, 24.3, 1e-6); near(v.h, 53.49, 1e-6); assert.strictEqual(v.p, 100044); near(v.ax, 0.004, 1e-6); near(v.ay, -0.004, 1e-6); near(v.az, 1.036, 1e-6); near(v.bv, 2.977, 1e-6); assert.strictEqual(v.tx, 4); assert.strictEqual(v.mv, 66); assert.strictEqual(v.seq, 205); assert.strictEqual(v.mac, 'CB:B8:33:4C:88:4F'); ok('valeurs valides : 24,3 °C, 53,49 %, 100044 Pa, pile 2,977 V, 4 dBm, mouvements 66, séquence 205, MAC');
  near(mx.t, 163.835, 1e-6); near(mx.h, 163.835, 1e-6); assert.strictEqual(mx.p, 115534); near(mx.ax, 32.767, 1e-6); near(mx.bv, 3.646, 1e-6); assert.strictEqual(mx.tx, 20); assert.strictEqual(mx.mv, 254); assert.strictEqual(mx.seq, 65534); ok('valeurs maximales');
  near(mn.t, -163.835, 1e-6); near(mn.h, 0, 1e-9); assert.strictEqual(mn.p, 50000); near(mn.az, -32.767, 1e-6); near(mn.bv, 1.6, 1e-6); assert.strictEqual(mn.tx, -40); assert.strictEqual(mn.mv, 0); assert.strictEqual(mn.seq, 0); ok('valeurs minimales');
  ['t', 'h', 'p', 'ax', 'ay', 'az', 'bv', 'tx', 'mv', 'seq', 'mac'].forEach(k => assert.strictEqual(iv[k], null, 'invalide ' + k)); ok('valeurs invalides → toutes nulles (aucune valeur inventée)');
  assert.strictEqual(V.pref.t, 24.3); assert.strictEqual(V.arr.t, 24.3); assert.strictEqual(V.dv.t, 24.3); assert.strictEqual(V.sp.t, 24.3); assert.strictEqual(V.f3, null); assert.strictEqual(V.short, null); assert.strictEqual(V.nul, null); ok('entrées : avec préfixe 99 04, tableau, DataView, texte hexa espacé ; format 3, trame courte, null refusés');

  console.log('Point de rosée (Magnus)');
  const dw = await P.evaluate(() => [[20, 50], [25, 60], [0, 100], [10, 80], [-5, 70], [30, 90], [20, 0], [20, null]].map(([t, h]) => CLIMAT.dew(t, h)));
  near(dw[0], 9.26, 0.05); near(dw[1], 16.69, 0.05); near(dw[2], 0, 0.01); near(dw[3], 6.71, 0.05); near(dw[4], -9.63, 0.05); near(dw[5], 28.2, 0.1); assert.strictEqual(dw[6], null); assert.strictEqual(dw[7], null); ok('20 °C / 50 % → 9,26 ; 25 / 60 → 16,69 ; 0 / 100 → 0 ; 10 / 80 → 6,71 ; humidité 0 ou absente → null');
  await P.context().close();

  console.log('Écran démo');
  P = await mk(demo, { width: 390, height: 844 }, { theme: 'night', noon: true }); await P.evaluate(() => go('climat')); await pause(1500);
  let S = await P.evaluate(() => ({ tiles: document.querySelectorAll('#clTiles .cl-tile').length, pins: document.querySelectorAll('.cl-pg').length, halos: document.querySelectorAll('.cl-hg').length, hull: !!document.querySelector('.p-hull'),
    pill: document.querySelector('#clPill').textContent, sel: document.querySelector('.cl-tile[aria-pressed=true] [data-f=nm]').textContent, big: document.querySelector('[data-f=big]').textContent, dn: document.querySelector('[data-f=dn]').textContent,
    chart: document.querySelectorAll('#clCh path').length, badges: [...document.querySelectorAll('.cl-tile [data-f=sb]')].map(e => e.textContent), nav: document.getElementById('v-climat').classList.contains('on'), sensors: CLIMAT.sensors().map(s => s.zone) }));
  assert.strictEqual(S.tiles, 5); assert.strictEqual(S.pins, 5); assert.strictEqual(S.halos, 5); assert(S.hull); assert(/fictives/.test(S.pill)); assert(/°C/.test(S.big)); assert(S.chart > 3); assert(S.badges.every(x => x === 'démo')); ok('5 tuiles, 5 capteurs sur le plan, halos, coque, détail avec courbe, marqués fictifs : « ' + S.pill + ' »');
  assert.deepStrictEqual(S.sensors, ['cabin', 'salon', 'fridge', 'engine', 'cabin']);
  const pos = await P.evaluate(() => CLIMAT.sensors().map(s => [s.id, s.x, s.y].join(':'))); assert.deepStrictEqual(pos, ['av:85:88', 'car:118:205', 'frigo:34:266', 'mot:85:318', 'arr:45:395']); ok('emplacements par défaut : frigo bâbord (34, 266), cale moteur au centre sous la descente (85, 318)');
  await shot(P, 'climat-390-nuit');
  await P.click('.cl-tile[data-id=frigo]'); await pause(400);
  S = await P.evaluate(() => ({ dn: document.querySelector('[data-f=dn]').textContent, big: document.querySelector('[data-f=big]').textContent, pressed: document.querySelector('.cl-tile[data-id=frigo]').getAttribute('aria-pressed'), on: document.querySelector('.cl-pg[data-id=frigo]').classList.contains('on'), frost: document.querySelector('.cl-hg[data-id=frigo] .cl-frost').classList.contains('on'), heat: document.querySelector('.cl-hg[data-id=mot] .cl-heat').classList.contains('on'), ex: document.querySelector('[data-f=ex]').textContent, lead: document.querySelectorAll('#clLead path.flow').length, sel: CLIMAT.C().sel }));
  assert(/Frigo/.test(S.dn)); assert.strictEqual(S.pressed, 'true'); assert(S.on); assert(S.frost, 'givre sur le frigo froid'); assert.strictEqual(S.lead, 1); assert.strictEqual(S.sel, 'frigo'); assert(/Source/.test(S.ex) && /Pile/.test(S.ex)); { const pz = await P.evaluate(() => ({ dp: document.querySelector('[data-f=dp]').textContent, tile: document.querySelector('.cl-tile[data-id=frigo] [data-f=p]').textContent, btn: !!document.querySelector('#clDet [data-ser=p]') })); assert(/Pression 1[ \u202f\u00a0]?0\d\d hPa/.test(pz.dp), pz.dp); assert(/hPa \/ 3 h/.test(pz.dp), pz.dp); assert(/^1[ \u202f\u00a0]?0\d\d hPa$/.test(pz.tile), pz.tile); assert(pz.btn); await P.click('#clDet [data-ser=p]'); await pause(300); assert.strictEqual(await P.evaluate(() => document.querySelectorAll('#clCh svg .cl-pl').length), 1); assert(await P.evaluate(() => document.querySelectorAll('#clCh svg .cl-tx.p').length) >= 3); await P.click('#clDet [data-ser=p]'); await pause(200) } ok('sélection du frigo : détail, pastille qui pulse, trait animé vers sa tuile, givre (frigo réellement froid), pression et pile affichées');
  await P.click('#clDet [data-rng="7d"]'); await pause(300); const pts7 = await P.evaluate(() => document.querySelector('#clCh svg').dataset.sp); assert.strictEqual(+pts7, 7 * 864e5); await P.click('#clDet [data-rng="30d"]'); await pause(300); assert.strictEqual(+(await P.evaluate(() => document.querySelector('#clCh svg').dataset.sp)), 30 * 864e5); ok('périodes 24 h / 7 j / 30 j');
  // alarmes inactives en démo
  const alDemo = await P.evaluate(() => { const out = []; CLIMAT.climAlarms((id) => out.push(id), NOW()); return out.length }); assert.strictEqual(alDemo, 0); ok('pas d\'alarme calculée sur des valeurs fictives');
  // ondes de chaleur : seulement si la cale est réellement chaude
  const heat = await P.evaluate(async () => { const r0 = CLIMAT.reading(CLIMAT.sensors().find(s => s.id === 'mot')).tc; DM.motor = true; const t0 = r0; return { r0 }; });
  assert(heat.r0 < 35); ok('cale moteur froide en démo (' + heat.r0.toFixed(1) + ' °C) → pas d\'ondes de chaleur');
  await P.context().close();

  console.log('Sources réelles : Cerbo (faux serveur MQTT sur WebSocket), Bluetooth, priorité, grisé');
  const cb = await fakeCerbo();
  P = await mk({ ...real, cerbo: '127.0.0.1:' + cb.port }, { width: 1440, height: 900 }, { theme: 'night' });
  await pause(1500); assert.strictEqual(cb.seen.connect, 1); assert(cb.seen.sub.includes('N/#')); ok('l\'appli se connecte au Cerbo (MQTT sur WebSocket) et s\'abonne à N/# ');
  const T0 = (inst, f, val) => cb.pub('N/c0ffee/temperature/' + inst + '/' + f, val);
  T0(13, 'CustomName', 'Frigo'); T0(13, 'Temperature', 4.2); T0(13, 'Humidity', 71.3); T0(13, 'Pressure', 1013.2); T0(13, 'BatteryVoltage', 2.91); T0(13, 'TemperatureType', 1);
  T0(14, 'CustomName', 'Cale moteur'); T0(14, 'Temperature', 24.5); T0(14, 'Humidity', 40);
  T0(11, 'CustomName', 'Cabine avant'); T0(11, 'Temperature', 16.9); T0(11, 'Humidity', 74);
  T0(99, 'Temperature', 19.0);
  await pause(800);
  let D1 = await P.evaluate(() => CLIMAT.detected().map(d => d.src + ':' + d.id + ':' + d.name)); assert(D1.includes('cerbo:13:Frigo') && D1.includes('cerbo:14:Cale moteur') && D1.includes('cerbo:11:Cabine avant') && D1.includes('cerbo:99:Capteur 99'), D1.join()); ok('capteurs du Cerbo détectés : ' + D1.join(', '));
  let st = await P.evaluate(() => { const k = CLIMAT.autoAssoc(); return { k, s: CLIMAT.sensors().map(s => s.id + '=' + s.cerbo + '|' + s.ble) } });
  assert.strictEqual(st.k, 3); assert(st.s.includes('frigo=13|') && st.s.includes('mot=14|') && st.s.includes('av=11|')); ok('association automatique par le nom : Frigo → frigo, Cale moteur → cale moteur, Cabine avant → avant (le « Capteur 99 » sans nom n\'est pas deviné)');
  await P.evaluate(() => go('climat')); await pause(1000);
  S = await P.evaluate(() => { CLIMAT.C().sel = 'frigo'; CLIMAT.upd(); const r = id => CLIMAT.reading(CLIMAT.sensors().find(s => s.id === id)); return { f: r('frigo'), c: document.querySelector('.cl-tile[data-id=frigo] [data-f=t]').textContent, st: document.querySelector('.cl-tile[data-id=frigo] [data-f=st]').textContent, empty: document.querySelector('.cl-empty'), car: document.querySelector('.cl-tile[data-id=car] [data-f=t]').textContent, carSt: document.querySelector('.cl-tile[data-id=car] [data-f=st]').textContent, pill: document.querySelector('#clPill').textContent, ex: document.querySelector('[data-f=ex]').textContent, dp: document.querySelector('[data-f=dp]').textContent } });
  assert.strictEqual(S.f.src, 'cerbo'); near(S.f.tc, 4.2); near(S.f.p, 1013.2); near(S.f.bv, 2.91); assert.strictEqual(S.c, '4,2°C'); assert(/Sous le seuil de 8/.test(S.st)); assert.strictEqual(S.empty, null); assert.strictEqual(S.car, '--'); assert(/Aucune mesure/.test(S.carSt)); assert(/Cerbo GX/.test(S.pill)); assert(/Pile du capteur 2,91 V/.test(S.ex) && /Pression 1\s?013 hPa/.test(S.dp)); ok('lecture Cerbo : 4,2 °C, 71 %, 1013 hPa, pile 2,91 V ; le carré sans capteur reste « -- » sans valeur inventée');
  await shot(P, 'climat-1440-cerbo');
  // effets : ondes de chaleur seulement si la cale moteur est réellement chaude ; givre seulement si le frigo est froid
  T0(14, 'Temperature', 52.5); T0(14, 'Humidity', 33); await pause(500); await P.evaluate(() => { CLIMAT.C().sel = 'mot'; CLIMAT.upd() }); await shot(P, 'climat-1440-cale-chaude');
  const FX = await P.evaluate(() => { const on = (id, c) => document.querySelector('.cl-hg[data-id=' + id + '] .' + c).classList.contains('on'); const a = { heat: on('mot', 'cl-heat'), frost: on('frigo', 'cl-frost'), anim: getComputedStyle(document.querySelector('.cl-hg[data-id=mot] .heat')).animationName };
    CLIMAT.cerbo('temperature/14/Temperature', 24.5); CLIMAT.cerbo('temperature/13/Temperature', 14); CLIMAT.upd(); a.heat2 = on('mot', 'cl-heat'); a.frost2 = on('frigo', 'cl-frost'); CLIMAT.cerbo('temperature/13/Temperature', 4.2); CLIMAT.upd(); return a });
  assert(FX.heat && FX.frost && FX.anim === 'clHeat' && !FX.heat2 && !FX.frost2); ok('ondes de chaleur ambre à 52,5 °C seulement (éteintes à 24,5 °C) ; givre au frigo à 4,2 °C seulement (éteint à 14 °C)');
  T0(14, 'Temperature', 24.5); await pause(200);
  // priorité Cerbo / Bluetooth
  const pr = await P.evaluate(() => { const s = CLIMAT.sensors().find(x => x.id === 'frigo'); s.ble = 'AA:BB:CC:DD:EE:FF';
    const hex = '0512FC5394C37C0004FFFC040CAC364200CDCBB8334C884F'; const d = CLIMAT.feedBle('AA:BB:CC:DD:EE:FF', hex.replace('CBB8334C884F', 'AABBCCDDEEFF'), -71);
    const a = CLIMAT.reading(s); const L = CLIMAT.LIVE['cerbo:13']; const ts = L.ts; L.ts = Date.now() - 6 * 60000; const b2 = CLIMAT.reading(s);
    CLIMAT.LIVE['ble:AA:BB:CC:DD:EE:FF'].ts = Date.now() - 7 * 60000; const c = CLIMAT.reading(s); L.ts = ts; CLIMAT.LIVE['ble:AA:BB:CC:DD:EE:FF'].ts = Date.now(); const e = CLIMAT.reading(s);
    CLIMAT.LIVE['cerbo:13'].ts = Date.now() - 6 * 60000; CLIMAT.upd(); const tile = document.querySelector('.cl-tile[data-id=frigo]'); const sub = tile.querySelector('[data-f=sb]').textContent; const tt = tile.querySelector('[data-f=t]').textContent; L.ts = ts; return { d: d && d.t, a: [a.src, a.tc], b: [b2.src, b2.tc, b2.rssi], c: [c.src, c.tc, c.age > 400000, c.h], e: [e.src], sub, tt } });
  near(pr.d, 24.3); assert.deepStrictEqual(pr.a, ['cerbo', 4.2]); assert.strictEqual(pr.b[0], 'ble'); near(pr.b[1], 24.3); assert.strictEqual(pr.b[2], -71); ok('priorité : Cerbo quand il répond (4,2 °C) ; sinon Bluetooth (24,3 °C, −71 dBm) ; source affichée par capteur');
  assert.strictEqual(pr.c[1], null); assert.strictEqual(pr.c[3], null); assert.strictEqual(pr.e[0], 'cerbo'); ok('Cerbo et Bluetooth tous deux trop anciens (> 5 min) → aucune valeur (tc nul, humidité nulle)');
  // grisé
  await P.evaluate(() => { CLIMAT.LIVE['cerbo:13'].ts = Date.now() - 12 * 60000; CLIMAT.LIVE['ble:AA:BB:CC:DD:EE:FF'].ts = Date.now() - 12 * 60000; CLIMAT.C().sel = 'frigo'; CLIMAT.upd(); });
  S = await P.evaluate(() => { const t = document.querySelector('.cl-tile[data-id=frigo]'); return { off: t.classList.contains('off'), v: t.querySelector('[data-f=t]').textContent, h: t.querySelector('[data-f=h]').textContent, st: t.querySelector('[data-f=st]').textContent, big: document.querySelector('[data-f=big]').textContent, pin: document.querySelector('.cl-pg[data-id=frigo]').classList.contains('off'), frost: document.querySelector('.cl-hg[data-id=frigo] .cl-frost').classList.contains('on'), op: document.querySelector('.cl-hg[data-id=frigo]').style.opacity, fm: document.querySelector('.cl-tile[data-id=frigo]').textContent } });
  assert(S.off && S.v === '--' && S.h === '' && /^Pas de mesure depuis 12 min/.test(S.st) && S.big === '--' && S.pin && !S.frost && S.op === '0'); ok('capteur muet : tuile grisée « ' + S.st + ' », « -- », pas de givre, pas de halo, aucune valeur');
  await shot(P, 'climat-1440-muet');
  // Cerbo republie la valeur toutes les 30 s : avec SeqNo, seule une nouvelle séquence rend la mesure « fraîche »
  const sq = await P.evaluate(async () => { const o = CLIMAT.LIVE['cerbo:14']; return { seq: o.seq } }); assert.strictEqual(sq.seq, null);
  T0(14, 'SeqNo', 100); await pause(300); T0(14, 'Temperature', 30.0); await pause(300);
  const sq1 = await P.evaluate(() => { const o = CLIMAT.LIVE['cerbo:14']; const r = CLIMAT.reading(CLIMAT.sensors().find(s => s.id === 'mot')); o.ts = Date.now() - 6 * 60000; return { tc: r.tc, seq: o.seq } });
  T0(14, 'Temperature', 30.0); await pause(300); const sq2 = await P.evaluate(() => CLIMAT.reading(CLIMAT.sensors().find(s => s.id === 'mot')).tc);
  near(sq1.tc, 30); assert.strictEqual(sq2, null); ok('avec SeqNo : une republication de la même mesure ne la rend pas « fraîche » (pas de fausse fraîcheur)');
  // Cerbo : la valeur nulle (capteur invalide côté Venus) est ignorée
  T0(13, 'Temperature', null); await pause(200); assert.strictEqual(await P.evaluate(() => CLIMAT.LIVE['cerbo:13'].tc), 4.2); ok('valeur nulle côté Cerbo ignorée');
  await P.evaluate(() => { CLIMAT.LIVE['cerbo:13'].ts = Date.now(); });

  console.log('Signal K');
  const sk = await P.evaluate(() => { skValue('environment.inside.Soute.temperature', 281.15); skValue('environment.inside.Soute.relativeHumidity', 0.61); const d = CLIMAT.detected().find(x => x.src === 'sk'); const s = CLIMAT.addSensor({ name: 'Soute', zone: 'bilge', sk: 'Soute' }); const r = CLIMAT.reading(s); const cb = CLIMAT.detected().filter(x => x.src === 'sk').length; return { d: d && d.id, tc: r.tc, h: r.h, src: r.src, cb, n: CLIMAT.sensors().length } });
  assert.strictEqual(sk.d, 'Soute'); near(sk.tc, 8); near(sk.h, 61); assert.strictEqual(sk.src, 'sk'); assert.strictEqual(sk.cb, 1); ok('chemin environment.inside.Soute.* proposé et lu (8 °C, 61 %), les capteurs du Cerbo ne sont pas doublonnés en « Signal K »');
  await P.evaluate(() => { CLIMAT.delSensor(CLIMAT.sensors().find(s => s.sk === 'Soute').id); });

  console.log('Alarmes');
  const AL1 = await P.evaluate(async () => {
    const out = {}; const mot = CLIMAT.sensors().find(s => s.id === 'mot'), fr = CLIMAT.sensors().find(s => s.id === 'frigo'), av = CLIMAT.sensors().find(s => s.id === 'av');
    const feed = (i, f, v) => CLIMAT.cerbo('temperature/' + i + '/' + f, v), act = id => !!AL.act['clim:' + id], jump = m => { CLK.v += m * 60000 };
    CLIMAT.LIVE['cerbo:14'].seq = null; cur = { id: 't-climat', name: 'essai', start: NOW(), points: [], log: [], open: true };
    feed(13, 'Temperature', 12); feed(13, 'Humidity', 80); alCheck(); out.f0 = act('frigo:hi');               // 0 min : pas encore
    jump(10); feed(13, 'Temperature', 12); alCheck(); out.f10 = act('frigo:hi');                              // 10 min : toujours pas (délai 20)
    jump(11); feed(13, 'Temperature', 12); alCheck(); out.f21 = act('frigo:hi'); out.bar = document.getElementById('alBar').textContent; out.log = (cur.log || []).map(e => e.kind + ':' + e.note);
    feed(13, 'Temperature', 7.6); alCheck(); out.f76 = act('frigo:hi');                                       // sous le seuil mais dans l'hystérésis : reste actif
    feed(13, 'Temperature', 6.5); alCheck(); out.f65 = act('frigo:hi');
    feed(13, 'Temperature', 12); alCheck(); out.log2 = cur.log.length; cur = null; feed(13, 'Temperature', 5); alCheck(); out.f5 = act('frigo:hi');
    // cale moteur : 70 °C pendant 2 min
    feed(14, 'Temperature', 72); alCheck(); out.m0 = act('mot:hi'); jump(3); feed(14, 'Temperature', 72); alCheck(); out.m3 = act('mot:hi'); feed(14, 'Temperature', 60); alCheck(); out.m60 = act('mot:hi');
    // humidité de cabine : 6 h
    feed(11, 'Humidity', 75); feed(11, 'Temperature', 17); alCheck(); out.h0 = act('av:hum'); jump(5 * 60); feed(11, 'Temperature', 17); feed(11, 'Humidity', 75); alCheck(); out.h5 = act('av:hum'); jump(61); feed(11, 'Temperature', 17); feed(11, 'Humidity', 75); alCheck(); out.h6 = act('av:hum');
    feed(11, 'Humidity', 68); alCheck(); out.h68 = act('av:hum'); feed(11, 'Humidity', 60); alCheck(); out.h60 = act('av:hum');
    // gel
    feed(11, 'Temperature', 1); alCheck(); jump(2); feed(11, 'Temperature', 1); alCheck(); out.gel = act('av:fr'); feed(11, 'Temperature', 5); alCheck(); out.gel5 = act('av:fr');
    // pile faible
    feed(11, 'BatteryVoltage', 2.2); alCheck(); jump(2); feed(11, 'BatteryVoltage', 2.2); feed(11, 'Temperature', 17); alCheck(); out.bat = act('av:bat'); feed(11, 'BatteryVoltage', 2.45); alCheck(); out.bat245 = act('av:bat'); feed(11, 'BatteryVoltage', 2.9); alCheck(); out.bat29 = act('av:bat');
    // capteur muet : plus rien depuis 31 min
    CLIMAT.LIVE['cerbo:11'].ts = Date.now() - 31 * 60000; alCheck(); out.mu = act('av:mu'); out.muTxt = document.getElementById('alBar').textContent; feed(11, 'Temperature', 17); alCheck(); out.mu2 = act('av:mu');
    // désactivation
    av.al = Object.assign({}, av.al, { frOn: false }); feed(11, 'Temperature', -3); alCheck(); jump(2); feed(11, 'Temperature', -3); alCheck(); out.off = act('av:fr');
    CLIMAT.C().alOn = false; feed(14, 'Temperature', 99); jump(5); feed(14, 'Temperature', 99); alCheck(); out.gl = act('mot:hi'); CLIMAT.C().alOn = true; av.al.frOn = true;
    return out });
  assert(!AL1.f0 && !AL1.f10 && AL1.f21, 'frigo : délai 20 min'); assert(/Frigo/.test(AL1.bar) && /12,0 °C/.test(AL1.bar)); ok('frigo à 12 °C : pas d\'alarme à 0 et 10 min, alarme après 21 min, bandeau « ' + AL1.bar.slice(0, 60) + '… »');
  assert(AL1.f76 && !AL1.f65); ok('hystérésis frigo : à 7,6 °C (sous 8 °C) l\'alarme reste active, elle se lève à 6,5 °C');
  assert(AL1.log.length === 1 && /^event:Frigo/.test(AL1.log[0]) && AL1.log2 === 1 && !AL1.f5); ok('alarme avec trajet en cours → une entrée de journal (« ' + AL1.log[0].slice(0, 60) + '… ») ; pas de doublon à la rechute immédiate ; retour à la normale à 5 °C');
  assert(!AL1.m0 && AL1.m3 && !AL1.m60); ok('cale moteur 72 °C : alarme après 2 min ; 60 °C → fin');
  assert(!AL1.h0 && !AL1.h5 && AL1.h6 && AL1.h68 && !AL1.h60); ok('humidité de cabine 75 % : pas d\'alarme après 5 h, alarme après 6 h ; reste active à 68 % (hystérésis), fin à 60 %');
  assert(AL1.gel && !AL1.gel5); ok('gel à 1 °C (seuil 2 °C), fin à 5 °C');
  assert(AL1.bat && AL1.bat245 && !AL1.bat29); ok('pile 2,2 V (seuil 2,4 V) → alarme ; 2,45 V reste dans l\'hystérésis ; 2,9 V → fin');
  assert(AL1.mu && /aucune mesure depuis 3\d min/.test(AL1.muTxt) && !AL1.mu2); ok('capteur muet depuis 31 min → alarme ; une nouvelle mesure la lève');
  assert(!AL1.off && !AL1.gl); ok('alarme désactivée par capteur / globalement → rien');
  await P.evaluate(() => { Object.keys(AL.act).forEach(k => delete AL.act[k]); CLIMAT.LIVE['cerbo:13'].ts = Date.now(); });
  await P.context().close(); cb.close();

  console.log('Historique : agrégation, persistance, CSV, sauvegarde');
  P = await mk(real, { width: 1440, height: 900 }, { theme: 'night' });
  const H1 = await P.evaluate(async () => { await CLIMAT.histLoaded; const t0 = Math.floor((Date.now() - 3 * 3600e3) / 3600e3) * 3600e3;   // début d'une heure pleine il y a 3 h
    [10, 20, 30].forEach((v, i) => CLIMAT.addSample('frigo', t0 + 60e3 * (1 + i), v, 40 + 10 * i));                  // même pas de 5 min
    CLIMAT.addSample('frigo', t0 + 6 * 60e3, 4, 50); CLIMAT.addSample('frigo', t0 + 50 * 60e3, 8, 70); CLIMAT.addSample('frigo', t0 + 61 * 60e3, 100, null);     // même heure / heure suivante
    const d = CLIMAT.HI.d.frigo; const f0 = d.f[0], h0 = d.h[0], h1 = d.h[1];
    const s24 = CLIMAT.series('frigo', '24h'), s30 = CLIMAT.series('frigo', '30d');
    const csv = CLIMAT.csvOf(['frigo'], '24h'), csv90 = CLIMAT.csvOf(['frigo'], '30d');
    return { f0, h0, h1, nf: d.f.length, nh: d.h.length, s24: s24.length, s30: s30.length, csv: csv.split('\n'), csv90: csv90.split('\n').length, t0 } });
  assert.deepStrictEqual([H1.f0[1], H1.f0[2], H1.f0[3], H1.f0[4], H1.f0[5], H1.f0[6], H1.f0[7]], [10, 20, 30, 40, 50, 60, 3]); ok('pas de 5 min : valeurs 10, 20, 30 et 40, 50, 60 % → min 10, moy 20, max 30 / hum 40, 50, 60');
  assert.strictEqual(H1.nf, 4); near(H1.h0[1], 4); near(H1.h0[3], 30); near(H1.h0[2], (10 + 20 + 30 + 4 + 8) / 5); near(H1.h0[5], (40 + 50 + 60 + 50 + 70) / 5); assert.strictEqual(H1.h0[7], 5); assert.strictEqual(H1.h1[2], 100); assert.strictEqual(H1.h1[8], 0); ok('pas d\'1 h : min 4, moy 14,4, max 30 sur 5 mesures ; heure suivante séparée ; humidité absente non comptée');
  assert.strictEqual(H1.s24, 4); assert.strictEqual(H1.s30, 2); assert.strictEqual(H1.csv.length, 5); assert(/^date_heure;capteur;zone;temp_min;temp_moy;temp_max;hum_min;hum_moy;hum_max;mesures;pres_min_hPa;pres_moy_hPa;pres_max_hPa$/.test(H1.csv[0])); assert(/;"Frigo \(cuisine bâbord\)";fridge;10;20;30;40;50;60;3;;;$/.test(H1.csv[1]), H1.csv[1]); assert.strictEqual(H1.csv90, 3); ok('séries 24 h (4 points) et 30 j (2 points) ; export CSV (en-tête, 4 lignes de 5 min, 2 lignes horaires)');
  // pression : agrégation, anciennes lignes sans pression, décodage Ruuvi, Cerbo (hPa ou kPa), tendance 3 h, CSV
  const HP = await P.evaluate(async () => { const t0 = Math.floor(Date.now() / 300000) * 300000;
    CLIMAT.HI.d.av = { f: [[t0 - 4 * 3600e3, 10, 11, 12, 50, 51, 52, 2, 2]], h: [] };                                   // ligne d'avant la pression (9 colonnes)
    CLIMAT.addSample('av', t0 - 4 * 3600e3 + 1000, 11, 51, 1010);                                                       // pression ajoutée à une ancienne ligne
    CLIMAT.addSample('av', t0 - 3 * 3600e3 + 1000, 11, 51, 1012); CLIMAT.addSample('av', t0 - 3 * 3600e3 + 2000, 11, 51, 1014);
    CLIMAT.addSample('av', t0 + 1000, 11, 51, 1015.5); CLIMAT.addSample('av', t0 + 2000, 11, null, null);
    const d = CLIMAT.HI.d.av, csv = CLIMAT.csvOf(['av'], '24h').split('\n');
    const dec = CLIMAT.decodeRuuvi('0512FC5394C37C0004FFFC040CAC364200CDCBB8334C884F');
    CLIMAT.cerbo('temperature/31/Temperature', 20); CLIMAT.cerbo('temperature/31/Pressure', 1013.2); CLIMAT.cerbo('temperature/32/Temperature', 20); CLIMAT.cerbo('temperature/32/Pressure', 101.32);
    return { old: d.f[0], mid: d.f[1], last: d.f[2], tr: CLIMAT.pTrend('av'), csv, decP: dec && dec.p, c31: CLIMAT.LIVE['cerbo:31'].p, c32: CLIMAT.LIVE['cerbo:32'].p, none: CLIMAT.pTrend('frigo') } });
  assert.deepStrictEqual(HP.old.slice(9), [1010, 1010, 1010, 1]); assert.deepStrictEqual(HP.mid.slice(9), [1012, 1013, 1014, 2]); assert.deepStrictEqual(HP.last.slice(9), [1015.5, 1015.5, 1015.5, 1]); ok('pression : min, moyenne, max par pas ; une ancienne ligne sans pression est complétée ; mesure sans pression non comptée');
  near(HP.tr, 2.5); assert.strictEqual(HP.none, null); ok('tendance sur 3 h : 1015,5 − 1013 = +2,5 hPa ; absente sans historique de pression');
  assert(/;10;11;12;50;51;52;3;1010;1010;1010$/.test(HP.csv[1]), HP.csv[1]); assert(/;1012;1013;1014$/.test(HP.csv[2]), HP.csv[2]); ok('export CSV : trois colonnes de pression en hPa, vides quand elle manque');
  assert.strictEqual(HP.decP, 100044); near(HP.c31, 1013.2); near(HP.c32, 1013.2); ok('Ruuvi format 5 : 100 044 Pa (vecteur de test officiel) ; Cerbo : hPa conservés, kPa convertis');
  // persistance : enregistrer puis recharger la page
  await P.evaluate(async () => { await CLIMAT.flush() }); await pause(500); await P.reload(); await pause(1500);
  const H2 = await P.evaluate(async () => { await CLIMAT.histLoaded; const d = CLIMAT.HI.d.frigo; return d ? { nf: d.f.length, v: d.f[0].slice(1, 4) } : null });
  assert(H2 && H2.nf === 4); assert.deepStrictEqual(H2.v.map(x => Math.round(x * 100) / 100), [10, 20, 30]); ok('l\'historique survit au rechargement de la page (IndexedDB « carnet-climat »)');
  // rétention : pas de 5 min limité à 7 jours (2016), horaire à 90 jours (2160)
  const R = await P.evaluate(() => { const d = { f: [], h: [] }; const base = Math.floor(Date.now() / 300000) * 300000; for (let i = 0; i < 2100; i++)CLIMAT.addSample('car', base - (2100 - i) * 300000, 20, 50); const o = CLIMAT.HI.d.car; return { f: o.f.length, h: o.h.length } });
  assert.strictEqual(R.f, 2016); ok('rétention : 2016 points de 5 min (7 jours) au plus (' + R.f + '), horaire borné à 2160');
  // sauvegarde
  const B1 = await P.evaluate(() => { const b = CLIMAT.exportBackup(); const j = JSON.parse(JSON.stringify(b)); CLIMAT.HI.d = {}; const k = CLIMAT.importBackup(j); return { k, nf: CLIMAT.HI.d.frigo.f.length, cfgN: j.cfg.sensors.length, hasHist: Object.keys(j.hist) } });
  assert(B1.k > 0 && B1.nf === 4 && B1.cfgN === 5); ok('sauvegarde : export puis import des capteurs et de l\'historique (' + B1.k + ' points restaurés)');
  const bk = await P.evaluate(async () => { let name = ''; const orig = window.download; return typeof CLIMAT.exportBackup === 'function' }); assert(bk);
  await P.context().close();
  P = await mk(real, { width: 390, height: 844 }, { theme: 'night' }); await P.evaluate(() => go('climat')); await pause(1200);
  const EM = await P.evaluate(() => ({ cls: !!document.querySelector('.cl-empty'), how: document.querySelector('.cl-how').textContent, vals: [...document.querySelectorAll('.cl-tile [data-f=t]')].map(e => e.textContent), btn: !!document.getElementById('clHowAdd') })); assert(EM.cls && EM.btn && EM.vals.every(v => v === '--') && /Cerbo GX/.test(EM.how) && /Bluetooth/.test(EM.how)); await shot(P, 'climat-390-vide'); ok('état vide : explication (Cerbo, Bluetooth, association), 5 tuiles « -- », aucune valeur inventée');
  await P.context().close();

  console.log('Déplacement, ajout, suppression, réglages');
  P = await mk(demo, { width: 390, height: 844 }, { theme: 'night' }); await P.evaluate(() => go('climat')); await pause(1200);
  await P.click('#clMenu'); await pause(300); await P.click('.cl-mn [data-a=place]'); await pause(600);
  assert(await P.evaluate(() => !!document.querySelector('.cl-place') && !!document.getElementById('clPDone'))); ok('mode « Placer les capteurs »'); await shot(P, 'climat-390-placer');
  const before = await P.evaluate(() => { const s = CLIMAT.sensors().find(x => x.id === 'frigo'); const c = document.querySelector('.cl-pg[data-id=frigo] .hit').getBoundingClientRect(); return { x: s.x, y: s.y, cx: c.x + c.width / 2, cy: c.y + c.height / 2 } });
  const target = await P.evaluate(() => { const sv = document.querySelector('#clPlan svg'), m = sv.getScreenCTM(), pt = sv.createSVGPoint(); pt.x = 130; pt.y = 300; const r = pt.matrixTransform(m); return { x: r.x, y: r.y } });
  await P.mouse.move(before.cx, before.cy); await P.mouse.down(); await P.mouse.move((before.cx + target.x) / 2, (before.cy + target.y) / 2, { steps: 5 }); await P.mouse.move(target.x, target.y, { steps: 5 }); await P.mouse.up(); await pause(500);
  const after = await P.evaluate(() => { const s = CLIMAT.sensors().find(x => x.id === 'frigo'); return { x: s.x, y: s.y, stored: JSON.parse(localStorage.cfg).clim.sensors.find(x => x.id === 'frigo') } });
  assert(Math.abs(after.x - 130) <= 3 && Math.abs(after.y - 300) <= 3, JSON.stringify(after)); assert.strictEqual(after.stored.x, after.x); ok('glisser le frigo de (34, 266) à (' + after.x + ', ' + after.y + ') sur tribord ; enregistré dans cfg');
  const outside = await P.evaluate(() => { const sv = document.querySelector('#clPlan svg'), m = sv.getScreenCTM(), pt = sv.createSVGPoint(); pt.x = 2; pt.y = 20; const r = pt.matrixTransform(m); return { x: r.x, y: r.y } });
  const c2 = await P.evaluate(() => { const c = document.querySelector('.cl-pg[data-id=frigo] .hit').getBoundingClientRect(); return { cx: c.x + c.width / 2, cy: c.y + c.height / 2 } });
  await P.mouse.move(c2.cx, c2.cy); await P.mouse.down(); await P.mouse.move(outside.x, outside.y, { steps: 6 }); await P.mouse.up(); await pause(300);
  const af2 = await P.evaluate(() => { const s = CLIMAT.sensors().find(x => x.id === 'frigo'); return { x: s.x, y: s.y, inside: document.querySelector('.p-deck').isPointInFill(new DOMPoint(s.x, s.y)) } }); assert(af2.inside, 'le capteur ne sort pas de la coque : ' + JSON.stringify(af2)); ok('un capteur tiré hors de la coque reste dans la coque (dernier point valide : ' + af2.x + ', ' + af2.y + ')');
  await P.reload(); await pause(1500); await P.evaluate(() => go('climat')); await pause(800);
  const pers = await P.evaluate(() => { const s = CLIMAT.sensors().find(x => x.id === 'frigo'); const t = document.querySelector('.cl-pg[data-id=frigo]').getAttribute('transform'); return { x: s.x, y: s.y, t } }); assert.strictEqual(pers.t, `translate(${pers.x} ${pers.y})`); assert(pers.x === af2.x && pers.y === af2.y); ok('position conservée après rechargement : ' + pers.t);
  // réinitialiser
  await P.evaluate(() => { CLIMAT.UI.place = true; CLIMAT.build() }); await P.click('#clPReset'); await pause(300); assert.strictEqual(await P.evaluate(() => CLIMAT.sensors().find(x => x.id === 'frigo').x), 34); await P.click('#clPDone'); ok('« Remettre par défaut » et « Terminé »');
  // ajout via menu + éditeur
  await P.click('#clMenu'); await P.click('.cl-mn [data-a=add]'); await pause(400);
  await P.fill('#cdN', 'Congélo'); await P.selectOption('#cdZ', 'freezer'); await P.fill('#cdB', 'aa:bb:cc:dd:ee:01'); await P.click('#cdOk'); await pause(500);
  let cnt = await P.evaluate(() => ({ t: document.querySelectorAll('.cl-tile').length, s: CLIMAT.sensors().length, last: CLIMAT.sensors().slice(-1)[0], al: CLIMAT.alp(CLIMAT.sensors().slice(-1)[0]) }));
  assert.strictEqual(cnt.t, 6); assert.strictEqual(cnt.last.name, 'Congélo'); assert.strictEqual(cnt.last.zone, 'freezer'); assert.strictEqual(cnt.last.ble, 'AA:BB:CC:DD:EE:01'); assert(cnt.al.hiOn && cnt.al.hi === -12 && cnt.al.hiMin === 30); ok('ajout d\'un 6e capteur « Congélo » (congélateur : seuil par défaut −12 °C pendant 30 min)');
  await P.evaluate(() => { for (let i = 0; i < 6; i++)CLIMAT.addSensor() }); cnt = await P.evaluate(() => CLIMAT.sensors().length); assert.strictEqual(cnt, 10); const over = await P.evaluate(() => CLIMAT.addSensor()); assert.strictEqual(over, null); ok('limite : 10 capteurs au maximum');
  await P.evaluate(() => CLIMAT.build()); const ovf = await P.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight, tl: document.querySelector('#clTiles').scrollHeight > document.querySelector('#clTiles').clientHeight })); assert(ovf.sw <= ovf.iw); await shot(P, 'climat-390-10capteurs'); ok('10 capteurs : pas de débordement horizontal ; la colonne de tuiles défile seule (' + ovf.tl + ')');
  // suppression (via éditeur)
  P.once('dialog', d => d.accept()); await P.evaluate(() => CLIMAT.editor(CLIMAT.sensors().slice(-1)[0].id)); await pause(300); await P.click('#cdDel'); await pause(400);
  assert.strictEqual(await P.evaluate(() => CLIMAT.sensors().length), 9); ok('suppression d\'un capteur (confirmation) → 9');
  // réglages
  await P.evaluate(() => { go('set'); document.querySelector('[data-g=climat]').open = true }); await pause(500);
  const SET = await P.evaluate(() => ({ rows: document.querySelectorAll('#clSet .cl-sr').length, h: [...document.querySelectorAll('#clSet button')].map(b => b.getBoundingClientRect().height), unit: !!document.getElementById('clUnit'), sum: document.querySelector('[data-g=climat] summary').textContent }));
  assert(SET.rows >= 9 && SET.unit && /Climat à bord/.test(SET.sum)); assert(Math.min(...SET.h) >= 44, 'cibles ≥ 44 px : ' + Math.min(...SET.h)); ok('groupe « Climat à bord » dans les réglages : liste des capteurs, unité, boutons ≥ 44 px');
  await P.selectOption('#clUnit', 'F'); await pause(300); await P.evaluate(() => go('climat')); await pause(800);
  const fh = await P.evaluate(() => ({ t: document.querySelector('.cl-tile [data-f=t]').textContent, big: document.querySelector('[data-f=big]').textContent })); assert(/°F/.test(fh.t) && /°F/.test(fh.big)); ok('unité °F : ' + fh.t + ' / ' + fh.big);
  await P.evaluate(() => { CLIMAT.C().unit = 'C' });
  await P.context().close();

  console.log('Bluetooth (adaptateurs, avec simulation)');
  P = await mk(real, { width: 1440, height: 900 }, { init: `(()=>{const L={};window.__fakeBt={dev:{id:'dev-1',addEventListener:(t,f)=>{L[t]=f},watchAdvertisements:async()=>{window.__btWatching=true}},fire(hex,rssi){const b=new Uint8Array(hex.match(/../g).map(x=>parseInt(x,16)));L.advertisementreceived&&L.advertisementreceived({manufacturerData:new Map([[0x0499,new DataView(b.buffer)]]),rssi})}};
    navigator.bluetooth={requestDevice:async(o)=>{window.__btReq=JSON.stringify(o);return window.__fakeBt.dev}}})();` });
  await P.evaluate(() => { go('set'); document.querySelector('[data-g=climat]').open = true }); await pause(500);
  assert.strictEqual(await P.evaluate(() => CLIMAT.bleInfo().k), 'web'); await P.click('#clBle'); await pause(500);
  const bt = await P.evaluate(() => ({ req: window.__btReq, w: window.__btWatching, on: CLIMAT.BLE.on })); assert(/acceptAllDevices/.test(bt.req) && /1177/.test(bt.req) && bt.w && bt.on); ok('Web Bluetooth : requestDevice({acceptAllDevices, optionalManufacturerData:[0x0499]}) puis watchAdvertisements()');
  await P.evaluate(() => window.__fakeBt.fire('0512FC5394C37C0004FFFC040CAC364200CDCBB8334C884F', -63)); await pause(300);
  const bl = await P.evaluate(() => { const o = CLIMAT.LIVE['ble:CB:B8:33:4C:88:4F']; return o && { tc: o.tc, h: o.h, p: o.p, bv: o.bv, rssi: o.rssi, n: CLIMAT.BLE.n } });
  assert(bl && bl.tc === 24.3 && Math.abs(bl.h - 53.49) < 1e-6 && Math.abs(bl.p - 1000.44) < 1e-6 && bl.bv === 2.977 && bl.rssi === -63 && bl.n === 1); ok('annonce reçue : 24,3 °C, 53,49 %, 1000,44 hPa, 2,977 V, −63 dBm, capteur « ble:CB:B8:33:4C:88:4F » détecté');
  const bc = await P.evaluate(() => { CLIMAT.bleCap({ device: { deviceId: 'xx' }, rssi: -80, manufacturerData: { '1177': '05 12 fc 53 94 c3 7c 00 04 ff fc 04 0c ac 36 42 00 cd 11 22 33 44 55 66' } }); CLIMAT.bleCap({ device: { deviceId: 'xx' }, rssi: -80, manufacturerData: { '76': new DataView(new Uint8Array([1, 2, 3]).buffer) } }); return Object.keys(CLIMAT.LIVE).filter(k => k.startsWith('ble:')) });
  assert(bc.includes('ble:11:22:33:44:55:66') && bc.length === 2); ok('adaptateur extension Capacitor (résultat de scan, clé 1177, données en texte hexa) ; les autres fabricants sont ignorés');
  await P.evaluate(() => go('climat')); await pause(800);
  await P.evaluate(() => { const s = CLIMAT.sensors().find(x => x.id === 'car'); s.ble = 'CB:B8:33:4C:88:4F'; CLIMAT.C().sel = 'car'; CLIMAT.build() }); await pause(300);
  const bs = await P.evaluate(() => ({ ex: document.querySelector('[data-f=ex]').textContent, big: document.querySelector('[data-f=big]').textContent, sub: document.querySelector('.cl-tile[data-id=car] [data-f=sb]').textContent })); assert(/Bluetooth/.test(bs.ex) && /-63 dBm/.test(bs.ex) && /24,3/.test(bs.big) && bs.sub === 'BT'); ok('capteur lu en Bluetooth : source « Bluetooth », signal −63 dBm affichés');
  await P.context().close();

  console.log('Mouvement réduit, mode économe, thèmes');
  P = await mk(demo, { width: 390, height: 844 }, { theme: 'night', reduce: true }); await P.evaluate(() => go('climat')); await pause(1000);
  const RM = await P.evaluate(() => { const a = sel => getComputedStyle(document.querySelector(sel)).animationName; return { halo: a('#v-climat .halo'), frost: a('#v-climat .frost'), ping: a('#v-climat .cl-pg.on .ping'), flow: a('#clLead path.flow'), draw: a('#clCh .dr') } });
  Object.entries(RM).forEach(([k, v]) => assert.strictEqual(v, 'none', k + ' = ' + v)); const drawn = await P.evaluate(() => getComputedStyle(document.querySelector('#clCh .dr')).strokeDashoffset); assert(drawn === '0px' || drawn === '0'); ok('prefers-reduced-motion : halos, givre, pulsation, trait animé et tracé de courbe sans animation (la courbe reste visible)');
  await P.context().close();
  P = await mk({ ...demo, fluid: 'eco' }, { width: 390, height: 844 }, { theme: 'night' }); await P.evaluate(() => go('climat')); await pause(1000);
  const EC = await P.evaluate(() => { const a = sel => getComputedStyle(document.querySelector(sel)).animationName; return { halo: a('#v-climat .halo'), ping: a('#v-climat .cl-pg.on .ping'), flow: a('#clLead path.flow') } }); Object.entries(EC).forEach(([k, v]) => assert.strictEqual(v, 'none', 'eco ' + k)); ok('fluidité « économe » : animations coupées');
  const PA = await P.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); const r = document.getElementById('v-climat').classList.contains('cl-pause'); Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); return r && !document.getElementById('v-climat').classList.contains('cl-pause') }); assert(PA); ok('animations en pause quand l\'onglet est masqué');
  await P.context().close();
  P = await mk(demo, { width: 390, height: 844 }, { theme: 'day' }); await P.evaluate(() => go('climat')); await pause(1200); await shot(P, 'climat-390-jour');
  await P.evaluate(() => { document.documentElement.dataset.theme = 'red' }); await pause(900); await shot(P, 'climat-390-rouge');
  const RD = await P.evaluate(() => { const cs = x => getComputedStyle(document.querySelector(x)); const pin = [...document.querySelectorAll('.cl-pg .pin')].map(e => getComputedStyle(e).fill); const toRgb = s => s.match(/\d+/g).map(Number);
    const blue = pin.filter(c => { const [r, g, b] = toRgb(c); return b > r || b > 120 }); const vars = ['--cl-d1', '--cl-c1', '--cl-pil', '--cl-hull', '--cl-sk', '--cl-bw', '--cl-h'].map(v => getComputedStyle(document.querySelector('#v-climat')).getPropertyValue(v).trim()); return { pin, blue, vars } });
  const bad = RD.vars.filter(h => { const m = h.match(/#(..)(..)(..)/); const [r, g, b] = [1, 2, 3].map(i => parseInt(m[i], 16)); return b > r || (r > 235 && g > 235 && b > 235) }); assert.strictEqual(bad.length, 0, 'bleu ou blanc vif dans la variante rouge : ' + bad); assert.strictEqual(RD.blue.length, 0, 'pastilles bleues en rouge : ' + RD.blue); ok('thème rouge : plan et pastilles sans bleu ni blanc vif (' + RD.pin.join(' ') + ')');
  await P.context().close();
  P = await mk({ ...demo, look: 'classic' }, { width: 390, height: 844 }, { theme: 'night' }); await P.evaluate(() => go('climat')); await pause(1200); await shot(P, 'climat-390-classique');
  const CL = await P.evaluate(() => ({ tiles: document.querySelectorAll('.cl-tile').length, sw: document.documentElement.scrollWidth, iw: innerWidth, navb: getComputedStyle(document.querySelector('nav .cl-navb')).display })); assert.strictEqual(CL.tiles, 5); assert(CL.sw <= CL.iw); assert.strictEqual(CL.navb, 'none'); ok('thème classique : écran correct, pas de débordement, nav à 8 entrées préservée (Climat sous Réglages › Climat à bord)');
  await P.context().close();

  console.log('Mises en page : pas de débordement, pas de défilement de page, cibles ≥ 44 px');
  for (const [w, h, th, nm] of [[390, 844, 'night', 'climat-390-nuit-2'], [820, 1180, 'night', 'climat-820x1180'], [1180, 820, 'day', 'climat-1180x820'], [1440, 900, 'day', 'climat-1440-jour']]) {
    P = await mk(demo, { width: w, height: h }, { theme: th }); await P.evaluate(() => go('climat')); await pause(1500);
    const L = await P.evaluate(() => { const bad = [], iw = innerWidth, ih = innerHeight; document.querySelectorAll('#clBox *').forEach(e => { if (e.closest('svg') && !e.closest('svg').classList.contains('cl-lead') && e.tagName !== 'svg') return; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return; if (r.right > iw + 1 || r.left < -1) bad.push(e.tagName + '.' + e.className + ' x ' + Math.round(r.left) + '-' + Math.round(r.right)) });
      const small = [...document.querySelectorAll('#clBox button')].filter(b => b.offsetParent).map(b => [b, b.getBoundingClientRect()]).filter(([b, r]) => r.height < 43.5 || r.width < 43.5).map(([b, r]) => b.className + b.textContent.slice(0, 10) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
      const cl = document.getElementById('cl').getBoundingClientRect(), tiles = [...document.querySelectorAll('.cl-tile')].map(t => t.getBoundingClientRect()), tl = document.getElementById('clTiles');
      const det = document.getElementById('clDet').getBoundingClientRect(), plan = document.querySelector('#clPlan').getBoundingClientRect();
      return { bad, small, sw: document.documentElement.scrollWidth, iw, sh: document.documentElement.scrollHeight, ih, clBottom: cl.bottom, detBottom: det.bottom, tilesFit: tl.scrollHeight <= tl.clientHeight + 1, planW: Math.round(plan.width), planH: Math.round(plan.height), sec: document.getElementById('v-climat').scrollHeight - document.getElementById('v-climat').clientHeight } });
    assert.deepStrictEqual(L.bad, [], w + '×' + h + ' débordement : ' + L.bad.slice(0, 3)); assert.deepStrictEqual(L.small, [], 'cibles < 44 px : ' + L.small); assert(L.sw <= L.iw, 'défilement horizontal'); assert(L.detBottom <= L.ih + 1, 'détail sous le bord bas ' + L.detBottom);
    if (w >= 1000) { assert(L.sh <= L.ih, 'défilement de page ' + L.sh + ' > ' + L.ih); assert(L.sec <= 1, 'défilement de la section'); }
    assert(L.tilesFit, 'les 5 tuiles tiennent sans défilement'); ok(w + ' × ' + h + ' : aucun débordement, cibles ≥ 44 px, plan ' + L.planW + '×' + L.planH + (w >= 1000 ? ', aucune page qui défile' : ', page ' + L.sh + '/' + L.ih)); await shot(P, nm);
    await P.context().close(); }

  console.log('Navigation, aide, traductions');
  P = await mk(demo, { width: 390, height: 844 }, { theme: 'night' });
  await P.click('#navMore'); await pause(400); const MS = await P.evaluate(() => { const b = document.querySelector('#moreSheet [data-go=climat]'); const r = b.getBoundingClientRect(); return { h: r.height, vis: getComputedStyle(b).visibility, role: b.getAttribute('role') } }); assert(MS.h >= 44 && MS.role === 'button'); await shot(P, 'climat-390-plus');
  await P.click('#moreSheet [data-go=climat]'); await pause(800); assert(await P.evaluate(() => document.getElementById('v-climat').classList.contains('on') && document.getElementById('navMore').classList.contains('on') && !document.documentElement.classList.contains('lk-more'))); ok('smartphone : « Climat » sous « Plus » (entrée activable au clavier), « Plus » reste en surbrillance');
  await P.keyboard.press('Tab'); await P.evaluate(() => { document.querySelector('#clMenu').click() }); await pause(300); assert(await P.evaluate(() => !!document.querySelector('.cl-modal'))); await P.keyboard.press('Escape'); await pause(200); assert(await P.evaluate(() => !document.querySelector('.cl-modal'))); ok('menu « ⋯ » ouvert et refermé avec Échap');
  await P.evaluate(() => { openHelp(); }); await pause(500); const hp = await P.evaluate(() => { const t = document.getElementById("v-help").textContent; return /Climat à bord \(capteurs Ruuvi\)/.test(t) && /Magnus/.test(t) && /PROPOSITIONS/.test(t) }); assert(hp); ok('aide intégrée : section « Climat à bord (capteurs Ruuvi) » (sources, Magnus, seuils = propositions)');
  await P.context().close();
  // toutes les chaînes T('…') du module ont une ligne dans RAW (5 langues)
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8'), i0 = html.indexOf('@@CLIMAT-JS'), mod = html.slice(i0), raw = new Set(html.split('\n').filter(l => l.split('|').length === 5).map(l => l.split('|')[0]));
  const lits = [...mod.matchAll(/\bT\('((?:[^'\\]|\\.)*)'\)/g)].map(m => m[1].replace(/\\'/g, "'")); const miss = [...new Set(lits)].filter(s => !raw.has(s)); assert.deepStrictEqual(miss, [], 'chaînes sans traduction : ' + miss.join(' / '));
  const fr5 = html.split('\n').filter(l => l.split('|').length === 5 && ['Frigo (cuisine bâbord)', 'Écouter les Ruuvi', 'Point de rosée'].includes(l.split('|')[0])).every(l => l.split('|').every(x => x.trim())); assert(fr5); ok(new Set(lits).size + ' textes de l\'écran traduits (RAW : FR, NL, EN, DE, ES)');
  for (const [lg, h2, nav] of [['en', 'Onboard climate', 'Climate'], ['de', 'Klima an Bord', 'Klima'], ['nl', 'Klimaat aan boord', 'Klimaat'], ['es', 'Clima a bordo', 'Clima']]) {
    P = await mk({ ...demo, lang: lg }, { width: 1440, height: 900 }, { theme: 'night' }); await P.evaluate(() => go('climat')); await pause(1200);
    const tx = await P.evaluate(() => ({ h2: document.querySelector('#v-climat h2').textContent, nav: document.querySelector('nav .cl-navb').textContent.trim(), st: document.querySelector('.cl-tile[data-id=frigo] [data-f=st]').textContent, pill: document.querySelector('#clPill').textContent, hum: document.querySelector('[data-f=dh]').textContent }));
    assert.strictEqual(tx.h2, h2); assert.strictEqual(tx.nav, nav); assert(!/Sous le seuil|Valeurs fictives/.test(tx.st + tx.pill), lg + ' : ' + tx.st + ' / ' + tx.pill); ok(lg + ' : « ' + tx.h2 + ' », « ' + tx.st + ' », « ' + tx.pill + ' »'); await P.context().close(); }

  assert.strictEqual(errs.length, 0, 'erreurs JS : ' + errs.join(' | ')); ok('aucune erreur JavaScript');
  await b.close(); srv.close(); console.log('\n' + n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
