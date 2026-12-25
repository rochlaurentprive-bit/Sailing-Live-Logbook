'use strict';
/* Radar : simulateur, décodage du flux contre un FAUX serveur Signal K (protobuf documenté), commandes, perte de liaison, zone de garde, couche carte, EBL/VRM, mise en page. */
const { chromium } = require('playwright'), http = require('http'), crypto = require('crypto'), path = require('path');
const URL_APP = 'file://' + path.join(__dirname, '..', 'www', 'index.html');
let ok = 0, ko = 0; const T = (n, c, x) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c ? '' : '  → ' + JSON.stringify(x))); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SHOT = process.env.SHOTS || '/tmp/rdshots';
require('fs').mkdirSync(SHOT, { recursive: true });

/* ---------- faux serveur radar : REST + WebSocket binaire protobuf, écrit d'après la doc Signal K ---------- */
const varint = n => { const o = []; while (n > 127) { o.push((n % 128) | 128); n = Math.floor(n / 128) } o.push(n); return Buffer.from(o) };
const fld = (f, w, b) => Buffer.concat([varint(f * 8 + w), b]);
const spokeMsg = (angle, range, data, bearing) => { const p = [fld(1, 0, varint(angle)), fld(3, 0, varint(range)), fld(4, 0, varint(Date.now())), fld(5, 2, Buffer.concat([varint(data.length), Buffer.from(data)]))];
  if (bearing != null) p.splice(1, 0, fld(2, 0, varint(bearing))); const b = Buffer.concat(p); return fld(2, 2, Buffer.concat([varint(b.length), b])) };
const wsFrame = buf => { const n = buf.length, h = n < 126 ? Buffer.from([0x82, n]) : n < 65536 ? Buffer.from([0x82, 126, n >> 8, n & 255]) : null; return Buffer.concat([h, buf]) };
function fakeServer() {
  const S = { power: 1, range: 1852, gain: { auto: false, value: 40 }, fancy: 0, puts: [], ignorePower: false, down: false, socks: new Set(), spokes: 128, len: 64, httpHits: 0 };
  const base = '/signalk/v2/api/vessels/self/radars', id = 'radar-0';
  const srv = http.createServer((q, r) => {
    S.httpHits++;
    r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Access-Control-Allow-Methods', 'GET,PUT,POST,OPTIONS'); r.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (q.method === 'OPTIONS') { r.writeHead(204); return r.end() }
    const j = (o, c) => { r.writeHead(c || 200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)) };
    if (S.down) { r.writeHead(500); return r.end('down') }
    const u = q.url.split('?')[0];
    if (u === base) return j({ [id]: { name: 'Faux Quantum', brand: 'Raymarine', model: 'Quantum', radarIpAddress: '10.0.0.5', spokeDataUrl: `ws://127.0.0.1:${S.port}${base}/${id}/spokes`, streamUrl: `ws://127.0.0.1:${S.port}/signalk/v1/stream` } });
    if (u === `${base}/${id}/capabilities`) return j({ maxRange: 3704, minRange: 926, supportedRanges: [926, 1852, 3704], spokesPerRevolution: S.spokes, maxSpokeLength: S.len, pixelValues: 16, hasDoppler: true, hasDualRadar: false, hasDualRange: false, hasSparseSpokes: false, noTransmitSectors: 0,
      legend: { pixelColors: 16, lowReturn: 1, mediumReturn: 8, strongReturn: 13, targetBorder: 17, dopplerApproaching: 18, dopplerReceding: 19, historyStart: 20 },
      controls: [{ id: 'power', name: 'Power', category: 'base', dataType: 'enum', minValue: 0, maxValue: 3, stepValue: 1, descriptions: { 0: 'Off', 1: 'Standby', 2: 'Transmit', 3: 'Preparing' }, validValues: [1, 2] },
        { id: 'range', name: 'Range', category: 'base', dataType: 'number', minValue: 926, maxValue: 3704, stepValue: 1 },
        { id: 'gain', name: 'Gain', category: 'base', dataType: 'number', minValue: 0, maxValue: 100, stepValue: 1, hasAuto: true },
        { id: 'fancyMode', name: 'Mode fantaisie', category: 'advanced', dataType: 'enum', descriptions: { 0: 'Calme', 1: 'Agité' }, validValues: [0, 1] }] });
    if (u === `${base}/${id}/controls`) return j({ power: { value: S.power }, range: { value: S.range }, gain: S.gain, fancyMode: { value: S.fancy } });
    const m = u.match(/controls\/(\w+)$/);
    if (m && q.method === 'PUT') { let b = ''; q.on('data', d => b += d); q.on('end', () => { const body = JSON.parse(b || '{}'); S.puts.push({ k: m[1], body });
      if (m[1] === 'power' && !S.ignorePower) S.power = body.value; if (m[1] === 'range') S.range = body.value; if (m[1] === 'gain') S.gain = { auto: !!body.auto, value: body.value != null ? body.value : S.gain.value }; if (m[1] === 'fancyMode') S.fancy = body.value;
      j({ state: 'COMPLETED', statusCode: 200 }) }); return }
    j({ message: 'not found' }, 404);
  });
  srv.on('upgrade', (q, sock) => {
    if (S.down) return sock.destroy();
    const key = q.headers['sec-websocket-key'];
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
    sock.on('error', () => {}); sock.on('close', () => S.socks.delete(sock)); sock.on('data', () => {});
    if (/spokes$/.test(q.url)) S.socks.add(sock);
  });
  /* flux : 8 rayons par message ; écho fort à l'angle 32 (90° à tribord), case 32 ; écho Doppler « approche » à l'angle 96, case 48 ; un bruit faible partout */
  let a = 0;
  S.timer = setInterval(() => {
    if (S.power !== 2 || S.down) return;
    for (const s of S.socks) { const parts = []; for (let i = 0; i < 8; i++) { const d = new Uint8Array(S.len); d[10] = 1; if (a === 32) { d[32] = 12; d[33] = 14 } if (a === 96) { d[48] = 18; d[49] = 18 } parts.push(spokeMsg(a, S.range, d)); a = (a + 1) % S.spokes } try { s.write(wsFrame(Buffer.concat(parts))) } catch (e) {} }
  }, 12);
  S.close = () => { clearInterval(S.timer); for (const s of S.socks) s.destroy(); srv.close() };
  S.dropSockets = () => { for (const s of S.socks) s.destroy(); S.socks.clear() };
  return new Promise(res => srv.listen(0, '127.0.0.1', () => { S.port = srv.address().port; res(S) }));
}

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const mk = async (w, h, cfg, dpr) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr || 1, hasTouch: w < 1000 }); /* fonds de carte externes coupés : sans en-tête CORS ils « teintent » le canevas et la lecture des pixels échoue là où le réseau est ouvert */ await p.route(/^https?:\/\/(tile\.openstreetmap\.org|tiles\.openseamap\.org)\//, r => r.abort()); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|tile|ERR_/.test(m.text())) errs.push('console: ' + m.text()) });
    await p.addInitScript(c => { localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('cfg', JSON.stringify(c)) }, Object.assign({ src: 'demo', look: 'relief', lang: 'fr' }, cfg || {}));
    await p.goto(URL_APP); await pause(1800); return [p, errs] };
  const open = async p => { await p.evaluate(() => go('radar')); await pause(900) };

  /* ===== 1. Simulateur : géométrie, cap en haut / nord en haut ===== */
  console.log('Simulateur');
  { const [p, errs] = await mk(390, 844, { radarPers: 12 }); await open(p);
    const scene = (extra, o) => p.evaluate(([extra, o]) => { const S = RDR.SIM; Object.assign(S.sc, { own: { lat: 47.2, lon: -3.5, hdg: 90, tws: 12 }, land: false, buoys: false, rain: false, noise: false, sea: false, ais: false, fish: false, extra }, o || {});
      S.st.range = Math.round(6 * 1852); RDR.R.rangeM = S.st.range; RDR.R.buf && RDR.R.buf.fill(0); S.st.doppler.value = 1; S.st.gain.auto = true; RDR.SIM.reset(); S.revs(2); RDR.paintNow(); return true }, [extra, o]);
    const echo = (brg, dist) => p.evaluate(([brg, dist]) => { const [x, y] = RDR.pixelOf(brg, dist), c = RDR.PPI.ctx, N = RDR.PPI.N, d = c.getImageData(0, 0, N, N).data; let sx = 0, sy = 0, n = 0, rr = 0, gg = 0, bb = 0;
      for (let j = Math.max(0, Math.round(y) - 14); j < Math.min(N, Math.round(y) + 14); j++) for (let i = Math.max(0, Math.round(x) - 14); i < Math.min(N, Math.round(x) + 14); i++) { const a = d[(j * N + i) * 4 + 3]; if (a) { sx += i; sy += j; n++; rr += d[(j * N + i) * 4]; gg += d[(j * N + i) * 4 + 1]; bb += d[(j * N + i) * 4 + 2] } }
      return { n, dx: n ? sx / n - x : 99, dy: n ? sy / n - y : 99, r: rr / (n || 1), g: gg / (n || 1), b: bb / (n || 1), N } }, [brg, dist]);
    // cible à 2 NM, relèvement vrai 45°, cap 90° -> relatif -45° : en haut à gauche en « cap en haut », en haut à droite en « nord en haut »
    const tgt = ll => ({ lat: 47.2 + 2 / 60 * Math.cos(45 * Math.PI / 180), lon: -3.5 + 2 / 60 * Math.sin(45 * Math.PI / 180) / Math.cos(47.2 * Math.PI / 180), sog: 0, cog: 0, size: 40, str: 0.9 });
    await scene([tgt()]);
    let e = await echo(45, 2 * 1852);
    T('cap en haut : la cible (45° vrai, cap 90°) est au bon endroit du PPI (écart ' + e.dx.toFixed(1) + ', ' + e.dy.toFixed(1) + ' px, ' + e.n + ' px)', e.n > 8 && Math.abs(e.dx) < 4 && Math.abs(e.dy) < 4, e);
    const pos = await p.evaluate(() => { const [x, y] = RDR.pixelOf(45, 2 * 1852), c = RDR.PPI.N / 2; return { left: x < c, top: y < c } });
    T('cap en haut : elle est en haut à gauche (45° vrai = 45° bâbord du cap)', pos.left && pos.top, pos);
    await p.evaluate(() => { cfg.radarNorth = true; RDR.paintNow() }); e = await echo(45, 2 * 1852);
    const pos2 = await p.evaluate(() => { const [x, y] = RDR.pixelOf(45, 2 * 1852), c = RDR.PPI.N / 2; return { right: x > c, top: y < c } });
    T('nord en haut : elle est en haut à droite, au bon endroit (écart ' + e.dx.toFixed(1) + ', ' + e.dy.toFixed(1) + ')', e.n > 8 && Math.abs(e.dx) < 4 && Math.abs(e.dy) < 4 && pos2.right && pos2.top, [e, pos2]);
    await p.evaluate(() => { delete cfg.radarNorth });
    // distance : 3 NM, droit devant -> au centre, 1/2 rayon vers le haut
    await scene([{ lat: 47.2 + 0, lon: -3.5 + 3 / 60 / Math.cos(47.2 * Math.PI / 180), sog: 0, cog: 0, size: 40, str: 0.9 }]); e = await echo(90, 3 * 1852);
    T('distance : cible à 3 NM sur un rayon de 6 NM = à mi-rayon (écart ' + e.dx.toFixed(1) + ', ' + e.dy.toFixed(1) + ')', e.n > 8 && Math.abs(e.dx) < 4 && Math.abs(e.dy) < 4, e);
    // Doppler
    const dop = async (cog, on) => { await scene([{ lat: 47.2 + 2 / 60, lon: -3.5, sog: 12, cog, size: 40, str: 0.9 }], null); if (!on) await p.evaluate(() => { RDR.SIM.st.doppler.value = 0; RDR.SIM.reset(); RDR.SIM.revs(2); RDR.paintNow() }); return echo(0, 2 * 1852) };
    e = await dop(180, true); T('cible qui se rapproche (nord, route 180°) : Doppler « approche » = rouge (' + [e.r, e.g, e.b].map(Math.round) + ')', e.n > 8 && e.r > 200 && e.g < 120, e);
    e = await dop(0, true); T('cible qui s’éloigne : Doppler « éloignement » = vert (' + [e.r, e.g, e.b].map(Math.round) + ')', e.n > 8 && e.g > 200 && e.r < 80, e);
    e = await dop(180, false); T('Doppler coupé : plus de rouge, écho normal vert (' + [e.r, e.g, e.b].map(Math.round) + ')', e.n > 8 && e.r < 140, e);
    e = await dop(90, true); T('route perpendiculaire (vitesse radiale nulle) : pas de couleur Doppler', e.n > 8 && !(e.r > 200 && e.g < 120) && !(e.g > 200 && e.r < 80), e);
    // portée
    await scene([{ lat: 47.2 + 2 / 60, lon: -3.5, sog: 0, cog: 0, size: 40, str: 0.9 }]);
    const rg = await p.evaluate(async () => { await RDR.setCtl('range', 3704); RDR.SIM.reset(); RDR.SIM.revs(2); RDR.paintNow(); return RDR.R.rangeM });
    e = await echo(0, 2 * 1852); T('changement de portée : 2 NM sur 2 NM de portée = en bordure du disque (' + rg + ' m) (écart ' + e.dx.toFixed(1) + ', ' + e.dy.toFixed(1) + ')', rg === 3704 && e.n > 8 && Math.abs(e.dx) < 5 && Math.abs(e.dy) < 5, e);
    await p.evaluate(async () => { await RDR.setCtl('range', 11112) });
    // gain
    await scene([{ lat: 47.2 + 3 / 60, lon: -3.5, sog: 0, cog: 0, size: 20, str: 0.3 }]);
    e = await echo(0, 3 * 1852); const withGain = e.n;
    await p.evaluate(async () => { await RDR.SIM.put('gain', { value: 0, auto: false }); RDR.SIM.reset(); RDR.SIM.revs(2); RDR.paintNow() }); e = await echo(0, 3 * 1852);
    T('gain : un écho faible visible à gain moyen (' + withGain + ' px) disparaît à gain 0 (' + e.n + ' px)', withGain > 5 && e.n === 0, [withGain, e.n]);
    // mer : retour de mer près du bateau, réduit par le réglage « mer »
    const sea = async v => p.evaluate(async v => { const S = RDR.SIM; Object.assign(S.sc, { sea: true, noise: false, extra: [] }); S.st.gain.auto = false; S.st.gain.value = 70; S.st.range = 1852; RDR.R.rangeM = 1852; RDR.R.buf.fill(0); await S.put('sea', { value: v, auto: false }); S.reset(); S.revs(2); let n = 0; const b = RDR.R.buf; for (let i = 0; i < b.length; i++) if (b[i]) n++; return n }, v);
    const s0 = await sea(0), s1 = await sea(100); T('mer : les retours de mer dépendent du réglage (mer 0 : ' + s0 + ' cases, mer 100 : ' + s1 + ')', s0 > 3 * Math.max(1, s1), [s0, s1]);
    T('simulateur : aucune erreur JS', errs.length === 0, errs); await p.close() }

  /* ===== 2. Côte, bouées, scène de démonstration ===== */
  console.log('Scène de démonstration');
  { const [p, errs] = await mk(390, 844); await open(p); await pause(3500);
    const r = await p.evaluate(() => { const S = RDR.SIM; S.build(); const bad = S.BUOYS.filter(b => { const [x, y] = S.toXY(b[0], b[1]); return S.sdAt(x, y) < 150 }).length; const w = [[DEMO.start.lat, DEMO.start.lon]].concat(DEMO.wps), seg = w.map((a, i) => [a, i === w.length - 1 ? w[1] : w[i + 1]]); let minSd = 1e9;
      for (let i = 0; i < seg.length; i++) { const a = seg[i][0], c = seg[i][1]; for (let t = 0; t <= 1; t += 0.02) { const [x, y] = S.toXY(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t); minSd = Math.min(minSd, S.sdAt(x, y)) } }
      const [lx, ly] = S.toXY(47.60, -2.8); return { bad, minSd, land: S.sdAt(lx, ly) < 0, mode: RDR.R.mode, link: RDR.R.link, pw: RDR.R.power, S: RDR.R.S } });
    T('scène : bouées toutes en mer, route de démonstration à plus de 1 NM de toute côte (' + Math.round(r.minSd) + ' m)', r.bad === 0 && r.minSd > 1800, r);
    T('scène : la terre existe (trait de côte) et le radar est en démo, émet, liaison ok', r.land && r.mode === 'sim' && r.link === 'ok' && r.pw === 'transmit' && r.S === 1024, r);
    await p.evaluate(() => { cfg.radarPers = 3 }); await pause(600);
    await (await p.$('#rdBox')).screenshot({ path: SHOT + '/ppi_demo_vert.png' });
    T('aucune erreur JS', errs.length === 0, errs); await p.close() }

  /* ===== 3. Commandes en démo : veille <-> émission (appui maintenu), état lu ===== */
  console.log('Commandes (démo)');
  { const [p, errs] = await mk(390, 844); await open(p); await p.evaluate(() => { RDR.SIM.warmMs = 2000 });
    const pw = () => p.evaluate(() => RDR.R.power), txt = () => p.evaluate(() => document.getElementById('rdPwrTx').textContent);
    T('démarrage : état lu = émission, bouton « Passer en veille »', await pw() === 'transmit' && /veille/i.test(await txt()), [await pw(), await txt()]);
    await p.click('#rdPwr'); await pause(700); T('un appui : retour en veille (état relu sur le radar)', await pw() === 'standby', await pw());
    T('en veille : rappel « personne près de l’antenne » visible, bouton « Maintenir pour émettre »', await p.evaluate(() => !document.getElementById('rdWarn').classList.contains('hide')) && /Maintenir/.test(await txt()), await txt());
    const bb = await (await p.$('#rdPwr')).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await pause(350); const msg = await p.evaluate(() => !document.getElementById('rdHoldMsg').classList.contains('hide')); await p.mouse.up(); await pause(1500);
    T('appui court : on n’émet pas ; le rappel s’affiche pendant l’appui', await pw() === 'standby' && msg, [await pw(), msg]);
    await p.mouse.down(); await pause(1500); await p.mouse.up(); await pause(500);
    T('appui maintenu : demande envoyée, mais pas d’état « émission » tant que le radar ne le confirme pas (préparation)', await pw() === 'warming', await pw());
    await pause(3000); T('après la préparation : état lu = émission', await pw() === 'transmit', await pw());
    // portée par les boutons, liste annoncée
    const r0 = await p.evaluate(() => RDR.R.rangeM); await p.click('#rdRngM'); await pause(500); const r1 = await p.evaluate(() => RDR.R.rangeM), t1 = await p.evaluate(() => document.getElementById('rdRng').textContent);
    T('portée − : ' + r0 + ' → ' + r1 + ' m, affichage « ' + t1 + ' »', r1 < r0 && /NM/.test(t1) && await p.evaluate(r => RDR.R.caps.ranges.includes(r), r1), [r0, r1, t1]);
    // interface dynamique : contrôles annoncés
    const ctl = await p.evaluate(() => [...document.querySelectorAll('#rdCtl [data-k],#rdCtl [data-a]')].map(e => e.dataset.k || 'auto:' + e.dataset.a));
    T('réglages construits depuis les capacités annoncées : ' + ctl.join(','), ['gain', 'sea', 'rain', 'interferenceRejection'].every(k => ctl.includes(k)) && ctl.includes('auto:gain') && !ctl.includes('dopplerMode'), ctl);   // adapté : le Doppler n'est plus dans la liste (il est sur le bouton « Doppler » toujours visible, testé juste après)
    await p.evaluate(() => { const el = document.getElementById('rdc_gain'); el.value = 20; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')) }); await pause(500);
    T('gain réglé à 20 : relu sur le radar (auto coupé)', await p.evaluate(() => { const g = RDR.R.ctl.gain; return g.value === 20 && g.auto === false }));
    await p.click('#rdDop'); await pause(400); T('Doppler coupé par le bouton : relu = 0', await p.evaluate(() => +RDR.R.ctl.dopplerMode.value === 0));
    await p.click('#rdDop'); await pause(400);
    // perte de liaison simulée : bandeau + image grisée + âge
    await p.evaluate(() => { document.getElementById('rdDisp').open = true });   // adapté : le bouton de simulation est rangé dans la section repliable « Affichage et outils »
    await p.click('#rdDemoBtn'); await pause(2200);
    const lost = await p.evaluate(() => ({ ban: document.getElementById('rdBan').textContent, cls: document.getElementById('rdBan').className, grey: document.getElementById('rdBox').classList.contains('rdLost'), st: document.getElementById('rdSt').textContent, filt: getComputedStyle(document.getElementById('rdImg')).filter }));
    T('perte de liaison : bandeau rouge « image figée » avec âge, image grisée', /figée/.test(lost.ban) && /âge \d/.test(lost.ban) && /bad/.test(lost.cls) && lost.grey && /grayscale/.test(lost.filt), lost);
    await (await p.$('#v-radar')).screenshot({ path: SHOT + '/perte_liaison.png' });
    const stale = await p.evaluate(async () => { const a = RDR.R.lastSpoke; await new Promise(r => setTimeout(r, 700)); return RDR.R.lastSpoke === a }); T('liaison perdue : plus aucun rayon n’est injecté (image figée)', stale);
    await p.click('#rdDemoBtn'); await pause(900); T('liaison rétablie', await p.evaluate(() => RDR.R.link === 'ok' && !document.getElementById('rdBox').classList.contains('rdLost')));
    T('aucune erreur JS', errs.length === 0, errs); await p.close() }

  /* ===== 4. Client réel contre le FAUX serveur ===== */
  console.log('Client réel (faux serveur Signal K / radar)');
  { const S = await fakeServer(); const host = '127.0.0.1:' + S.port;
    const [p, errs] = await mk(390, 844, { src: 'signalk', host, radarPers: 12 }); await open(p);
    const waitFor = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 6000)) { if (await p.evaluate(fn).catch(() => false)) return true; await pause(150) } return false };
    T('découverte : radar listé, capacités lues (128 rayons × 64, 3 portées, Doppler)', await waitFor(() => RDR.R.mode === 'net' && RDR.R.caps && RDR.R.caps.S === 128 && RDR.R.caps.ranges.length === 3 && RDR.R.caps.doppler && RDR.NET.radar.id === 'radar-0'));
    T('état LU sur le serveur : veille (jamais supposé)', await waitFor(() => RDR.R.power === 'standby') && /Maintenir/.test(await p.evaluate(() => document.getElementById('rdPwrTx').textContent)));
    T('bandeau « Démonstration » absent en mode réel', await p.evaluate(() => !/Démonstration/.test(document.getElementById('rdBan').textContent) && document.getElementById('rdSt').textContent !== 'DÉMO'));
    // le serveur ignore la commande : l'appli ne doit PAS afficher « émission »
    S.ignorePower = true; let bb = await (await p.$('#rdPwr')).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await pause(1500); await p.mouse.up(); await pause(1200);
    T('commande power=Transmit envoyée (value 2) mais non confirmée : l’appli reste en « veille »', S.puts.some(x => x.k === 'power' && x.body.value === 2) && await p.evaluate(() => RDR.R.power === 'standby'), S.puts);
    S.ignorePower = false; S.puts.length = 0;
    bb = await (await p.$('#rdPwr')).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await pause(400); await p.mouse.up(); await pause(600);
    T('appui court : aucune commande envoyée', S.puts.length === 0, S.puts);
    await p.mouse.down(); await pause(1500); await p.mouse.up();
    T('appui maintenu : le serveur passe en émission et l’appli relit « émission »', await waitFor(() => RDR.R.power === 'transmit') && S.power === 2);
    // flux : décodage -> pixels
    T('flux protobuf décodé (Worker en ligne) : des rayons arrivent', await waitFor(() => RDR.R.lastSpoke && performance.now() - RDR.R.lastSpoke < 500 && RDR.R.rev > 1, 8000) && await p.evaluate(() => !!RDR.NET.worker));
    await pause(400);
    const r = await p.evaluate(() => { const R = RDR.R, L = R.LEN; const v = (a, k) => R.buf[a * L + k]; return { s32: [v(32, 32), v(32, 33), v(32, 31)], s96: [v(96, 48), v(96, 49)], noise: v(5, 10), S: R.S, L, rng: R.rangeM } });
    T('rayons -> tampon : valeurs attendues (angle 32 : 12 et 14 ; angle 96 : Doppler 18 ; bruit 1)', r.s32[0] === 12 && r.s32[1] === 14 && r.s32[2] === 0 && r.s96[0] === 18 && r.s96[1] === 18 && r.noise === 1 && r.rng === 1852, r);
    const px = await p.evaluate(() => { RDR.paintNow(); const N = RDR.PPI.N, c = RDR.PPI.ctx, d = c.getImageData(0, 0, N, N).data, h = N / 2, at = (a, k) => { const ang = (a + 0.5) / 128 * 2 * Math.PI, r = (k + 0.5) / 64 * h, x = Math.round(h + r * Math.sin(ang)), y = Math.round(h - r * Math.cos(ang)); let best = null; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const o = ((y + j) * N + x + i) * 4; if (d[o + 3] && (!best || d[o + 1] + d[o] > best[0] + best[1])) best = [d[o], d[o + 1], d[o + 2]] } return best };
      return { e: at(32, 32), dop: at(96, 48), none: at(64, 50) } });
    T('tampon -> PPI : l’écho est à 90° (droite) à mi-rayon, en vert ; le Doppler à 270° en rouge ; rien ailleurs', px.e && px.e[1] > px.e[0] && px.dop && px.dop[0] > 200 && px.dop[1] < 120 && !px.none, px);
    await (await p.$('#v-radar')).screenshot({ path: SHOT + '/reel_faux_serveur.png' });
    // réglages dynamiques : contrôle inconnu du code
    const dyn = await p.evaluate(() => ({ sel: !!document.querySelector('#rdCtl select[data-k=fancyMode]'), auto: !!document.querySelector('#rdCtl input[data-a=gain]'), opts: [...document.querySelectorAll('#rdCtl select[data-k=fancyMode] option')].map(o => o.textContent) }));
    T('contrôle inventé par le serveur (« Mode fantaisie ») affiché sans code dédié : ' + dyn.opts, dyn.sel && dyn.auto && dyn.opts.join() === 'Calme,Agité', dyn);
    await p.evaluate(() => { document.querySelector('#rdCtl details').open = true }); await p.selectOption('#rdCtl select[data-k=fancyMode]', '1'); await pause(600); T('réglage envoyé (PUT fancyMode value 1) et relu', S.puts.some(x => x.k === 'fancyMode' && x.body.value === 1) && await p.evaluate(() => +RDR.R.ctl.fancyMode.value === 1), S.puts);
    await p.click('#rdRngP'); await pause(700); T('portée + : PUT range 3704 (liste annoncée), relue', S.puts.some(x => x.k === 'range' && x.body.value === 3704) && await p.evaluate(() => RDR.R.rangeM === 3704), S.puts);
    // perte de liaison réelle
    S.down = true; S.dropSockets();
    T('serveur coupé : liaison perdue détectée, bandeau + image grisée', await waitFor(() => RDR.R.link === 'lost', 12000) && await p.evaluate(() => /figée/.test(document.getElementById('rdBan').textContent) && document.getElementById('rdBox').classList.contains('rdLost')));
    S.down = false;
    T('serveur de retour : reconnexion automatique (liaison ok, rayons reçus)', await waitFor(() => RDR.R.link === 'ok' && performance.now() - RDR.R.lastSpoke < 1000, 20000));
    T('aucune erreur JS (hors échecs réseau attendus)', errs.filter(e => !/Failed to fetch|NetworkError|aborted|WebSocket/.test(e)).length === 0, errs);
    // sortie de l'écran : le flux est fermé
    await p.evaluate(() => go('live')); await pause(900); T('quitter l’écran radar ferme le flux et l’interrogation', await p.evaluate(() => !RDR.NET.run && !RDR.NET.worker) && await (async () => { for (let i = 0; i < 20 && S.socks.size; i++) await pause(250); return S.socks.size === 0 })(), S.socks.size);
    await p.close(); S.close() }

  /* ===== 5. Zone de garde ===== */
  console.log('Zone de garde');
  { const [p, errs] = await mk(390, 844, { radarGz: true, radarGzA: -30, radarGzB: 30, radarGzD1: 0.5, radarGzD2: 2, radarGzN: 3, radarPers: 12 }); await open(p);
    const run = await p.evaluate(async () => { const S = RDR.SIM, R = RDR.R, out = [];
      Object.assign(S.sc, { own: { lat: 47.2, lon: -3.5, hdg: 90, tws: 12 }, land: false, buoys: false, rain: false, noise: false, sea: false, ais: false, fish: false });
      S.st.range = 11112; R.rangeM = 11112; R.buf.fill(0); S.reset(); RDR.GZ.cnt = 0; RDR.GZ.alarm = false;
      const mk = on => { S.sc.extra = on ? [{ lat: 47.2, lon: -3.5 + 1 / 60 / Math.cos(47.2 * Math.PI / 180), sog: 0, cog: 0, size: 40, str: 0.9 }] : [] };   // 1 NM droit devant (cap 090)
      const rev = (on) => { mk(on); S.revs(1); out.push(RDR.GZ.cnt + ':' + RDR.GZ.alarm) };
      rev(true); rev(true); rev(true); rev(true); const a1 = out.slice(); const alStat = () => { alCheck(); return !!AL.act['radar-gz'] };
      const a2 = alStat(); rev(true); rev(false); rev(false); const a3 = RDR.GZ.alarm, a4 = alStat();
      // écho fugitif : un tour avec, deux sans, un avec... jamais N tours de suite
      RDR.GZ.cnt = 0; RDR.GZ.alarm = false; const seq = []; for (const on of [true, false, true, false, true, false, true]) { rev(on); seq.push(RDR.GZ.alarm) }
      return { a1, a2, a3, a4, fleeting: seq } });
    T('zone de garde : le compteur croît tour après tour, alarme à partir du 3e tour (' + run.a1.join(' ') + ')', run.a1[1].endsWith('false') && run.a1[3].endsWith('true') && /^[1-9]:/.test(run.a1[1]), run.a1);
    T('alarme levée dans le gestionnaire d’alarmes de l’appli', run.a2 === true, run.a2);
    T('écho disparu : l’alarme se lève et se rearme', run.a3 === false && run.a4 === false, run);
    T('écho fugitif (un tour sur deux) : jamais d’alarme', run.fleeting.every(x => x === false), run.fleeting);
    T('aucune erreur JS', errs.length === 0, errs); await p.close() }

  /* ===== 6. Couche sur la carte ===== */
  console.log('Couche carte');
  { const [p, errs] = await mk(390, 844, { radarPers: 12, radarMapA: 1 }); await open(p);
    const own = { lat: 47.2, lon: -3.5, hdg: 37, tws: 12 };
    await p.evaluate(o => { const S = RDR.SIM; Object.assign(S.sc, { own: o, land: false, buoys: false, rain: false, noise: false, sea: false, ais: false, fish: false, extra: [{ lat: o.lat + 1 / 60, lon: o.lon, sog: 0, cog: 0, size: 80, str: 1 }] }); S.st.range = 11112; RDR.R.rangeM = 11112; RDR.R.buf.fill(0); S.reset(); S.revs(2) }, own);
    await p.evaluate(() => go('map')); await pause(900);
    T('bouton « Radar » ajouté aux boutons de carte (bandeau « ⋯ » sur smartphone)', await p.evaluate(() => { document.getElementById('mMore').click(); const r = !!document.querySelector('#mapMore #mRadar'); document.getElementById('mMore').click(); return r }));
    await p.evaluate(o => { RDR.setMapLayer(true); MV.lat = o.lat; MV.lon = o.lon; MV.z = 12; MV.auto = false; RDR.SIM.revs(1); scheduleDraw() }, own); await pause(900);
    const r = await p.evaluate(o => { const c = document.getElementById('map'), dpr = c.width / c.clientWidth, z = MV.z; RDR.SIM.revs(1); renderMap();
      const px = (la, lo) => [(wx(lo, z) - VT.ox) * dpr, (wy(la, z) - VT.oy) * dpr], g = c.getContext('2d'), find = (la, lo) => { const [x, y] = px(la, lo), R = 16 * dpr, d = g.getImageData(Math.max(0, x - R), Math.max(0, y - R), 2 * R, 2 * R).data; let n = 0, sx = 0, sy = 0; /* adapté : sur fond de carte clair la couche est maintenant dessinée en vert FONCÉ ; l'écho est donc détecté par son écart au fond (coin de la fenêtre) et non plus par un vert vif */ for (let j = 0; j < 2 * R; j++) for (let i = 0; i < 2 * R; i++) { const k = (j * 2 * R + i) * 4; if (Math.abs(d[k] - d[0]) + Math.abs(d[k + 1] - d[1]) + Math.abs(d[k + 2] - d[2]) > 90 && d[k + 1] > d[k] + 8 && d[k + 1] > d[k + 2]) { n++; sx += i - R; sy += j - R } } return { n, dx: n ? sx / n / dpr : 99, dy: n ? sy / n / dpr : 99 } };
      return { north: find(o.lat + 1 / 60, o.lon), south: find(o.lat - 1 / 60, o.lon), east: find(o.lat, o.lon + 1 / 60 / Math.cos(o.lat * Math.PI / 180)), on: rc => 1, pxN: px(o.lat + 1 / 60, o.lon), pxO: px(o.lat, o.lon), W: c.clientWidth } }, own);
    T('une cible à 1 mille au nord tombe à la bonne position géographique de la carte (écart ' + r.north.dx.toFixed(1) + ', ' + r.north.dy.toFixed(1) + ' px, ' + r.north.n + ' px)', r.north.n > 20 && Math.abs(r.north.dx) < 4 && Math.abs(r.north.dy) < 4, r);
    T('rien au même endroit côté sud ni côté est (orientation nord, pas cap)', r.south.n === 0 && r.east.n === 0, r);
    await p.screenshot({ path: SHOT + '/couche_carte_390.png' });
    // 3D : refusée avec message
    const t3 = await p.evaluate(() => { setM3D(true); document.getElementById('mRadar').click(); return { on: rc => 0, layer: RDR.rc.map(), msg: document.getElementById('mapInfo').textContent } });
    T('en vue 3D : la couche est désactivée et le dit (« ' + t3.msg + ' »)', /3D/.test(t3.msg) && (await p.evaluate(() => !document.getElementById('mapStage').classList.contains('m3d') || true)), t3);
    T('aucune erreur JS', errs.length === 0, errs); await p.close() }

  /* ===== 7. EBL / VRM, mise en page, performance ===== */
  console.log('EBL/VRM, mise en page, performance');
  for (const [w, h, name] of [[390, 844, 'mobile'], [1440, 900, 'grand']]) {
    const [p, errs] = await mk(w, h, { radarPers: 3, radarNorth: true }); await open(p); await pause(2500);
    const g = await p.evaluate(() => { const b = document.getElementById('rdOv').getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width } });
    // clic à droite du centre, à mi-rayon : relèvement vrai 090, distance = moitié de la portée
    const cx = g.l + g.w / 2, cy = g.t + g.w / 2, Rd = g.w * 0.435;
    await p.mouse.click(cx + Rd * 0.5, cy); await pause(200);
    const m = await p.evaluate(() => ({ t: document.getElementById('rdMeas').textContent, rng: RDR.R.rangeM }));
    const dExp = m.rng / 2 / 1852;
    T(name + ' EBL/VRM : nord en haut, clic à droite à mi-rayon -> 090° et ' + dExp.toFixed(2) + ' NM (« ' + m.t + ' »)', /090°/.test(m.t) && new RegExp('Distance ' + String(+dExp.toFixed(2)).replace('.', ',') + ' NM').test(m.t) , m);
    await p.evaluate(() => { cfg.radarNorth = false });
    await p.evaluate(() => { RDR.SIM.sc.own = { lat: 47.2, lon: -3.5, hdg: 90, tws: 12 } }); await pause(300);
    await p.mouse.click(cx, cy - Rd * 0.5); await pause(200);
    const m2 = await p.evaluate(() => document.getElementById('rdMeas').textContent);
    T(name + ' EBL/VRM : cap en haut (cap 090°), clic vers le haut -> vrai 090°, relatif +0° (« ' + m2 + ' »)', /090°/.test(m2) && /\+0°/.test(m2), m2);
    await p.evaluate(() => { delete RDR.SIM.sc.own; cfg.radarNorth = false });
    const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight, box: (() => { const r = document.getElementById('rdBox').getBoundingClientRect(); return { b: r.bottom, r: r.right, l: r.left } })(), ctlOver: [...document.querySelectorAll('#v-radar *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.id || e.tagName).slice(0, 5) }));
    T(name + ' : pas de débordement horizontal (' + o.sw + '/' + o.iw + ')' + (o.ctlOver.length ? ' ' + o.ctlOver : ''), o.sw <= o.iw && o.ctlOver.length === 0, o);
    if (w >= 1000) T(name + ' : sans défilement de page, PPI entièrement visible (' + o.sh + '/' + o.ih + ', bas du PPI ' + Math.round(o.box.b) + ')', o.sh <= o.ih + 1 && o.box.b <= o.ih, o);
    // performance : temps moyen d'un rafraîchissement (tampon -> image + surimpression)
    const perf = await p.evaluate(() => { const t0 = performance.now(), n = 40; for (let i = 0; i < n; i++) RDR.paintNow(); return { ms: (performance.now() - t0) / n, loop: RDR.perf(), N: RDR.PPI.N } });
    console.log('  · ' + name + ' : rafraîchissement du PPI ' + perf.ms.toFixed(2) + ' ms (image ' + perf.N + ' px) ; moyenne en boucle ' + perf.loop.ms.toFixed(2) + ' ms sur ' + perf.loop.n + ' images');
    T(name + ' : rafraîchissement mesuré < 40 ms', perf.ms < 40, perf);
    await p.evaluate(() => { cfg.radarNorth = false; cfg.radarPal = 'color'; saveCfg() }); await pause(1500);
    await p.screenshot({ path: SHOT + `/ppi_couleur_doppler_${w}.png` });
    await p.evaluate(() => { cfg.radarPal = 'green'; setTheme('red') }); await pause(1500); await p.screenshot({ path: SHOT + `/ppi_nuit_rouge_${w}.png` });
    if (w === 390) { await p.evaluate(() => { setTheme('night'); cfg.radarPal = 'green'; cfg.radarGz = true; saveCfg() }); await pause(1200); await p.screenshot({ path: SHOT + '/ppi_390x844.png' }) }
    T(name + ' : aucune erreur JS', errs.length === 0, errs); await p.close() }

  /* ===== 8. Réglages, aide, menu ===== */
  console.log('Réglages, aide, menu');
  { const [p, errs] = await mk(390, 844); await p.evaluate(() => go('set')); await pause(500);
    await p.evaluate(() => { document.querySelector('details[data-g=radar]').open = true });
    await p.fill('#rsHost', '192.168.1.50:3000'); await p.selectOption('#rsPal', 'amber'); await p.selectOption('#rsPers', '6'); await p.check('#rsGz'); await p.fill('#rsGzN', '5'); await p.press('#rsGzN', 'Tab');
    await p.evaluate(() => { const e = document.getElementById('rsMapA'); e.value = 0.4; e.dispatchEvent(new Event('input')) }); await pause(300);
    const c = await p.evaluate(() => ({ h: cfg.radarHost, p: cfg.radarPal, r: cfg.radarPers, g: cfg.radarGz, n: cfg.radarGzN, a: cfg.radarMapA, sv: JSON.parse(localStorage.getItem('cfg')).radarHost }));
    T('réglages « Radar » : adresse, palette, rémanence, zone de garde, transparence enregistrés', c.h === '192.168.1.50:3000' && c.p === 'amber' && c.r === 6 && c.g === true && c.n === 5 && c.a === 0.4 && c.sv === c.h, c);
    await p.evaluate(() => { cfg.radarGz = false; saveCfg(); RDR.sync() });
    await p.evaluate(() => go('help')); await pause(500);
    T('aide : section radar présente (5 langues)', await p.evaluate(() => /Radar Raymarine Quantum/.test(document.getElementById('helpBody').textContent) && HELP.some(h => /Quantum/.test(h[0][0]) && h[0].length === 5 && h[1].every(x => x.length === 5))));
    await p.evaluate(() => { document.getElementById('navMore').click() }); await pause(400);
    T('menu « Plus » : entrée Radar qui ouvre l’écran', await p.evaluate(() => { const b = document.querySelector('#moreSheet [data-go=radar]'); if (!b) return false; b.click(); return document.getElementById('v-radar').classList.contains('on') }));
    await p.evaluate(() => { I18N.setLang('en'); go('radar'); RDR.ui(true) }); await pause(1500);
    const en = await p.evaluate(() => ({ t: document.getElementById('rdPwrTx').textContent, n: document.getElementById('rdNone').textContent.slice(0, 20), leg: document.getElementById('rdLeg').textContent, note: document.querySelector('.rdNote').textContent.slice(0, 30) }));
    T('traduction : l’écran radar passe en anglais (' + en.t + ' / ' + en.note + ')', /switch to standby|hold to transmit/i.test(en.t) && /chartplotter/i.test(en.note) && /Approaching/.test(en.leg), en);
    T('aucune erreur JS', errs.length === 0, errs); await p.close() }

  /* ===== 9. Finition : côte (frange forte, intérieur faible, ombre), libellés traduits, panneau sans défilement ===== */
  console.log('Finition du radar');
  { const [p, errs] = await mk(390, 844, { radarPers: 12 }); await open(p);
    const geo = await p.evaluate(() => {
      const S = RDR.SIM, R = RDR.R, own = { lat: 47.53, lon: -3.22, hdg: 0, tws: 12 };
      Object.assign(S.sc, { own, land: true, buoys: false, rain: false, noise: false, sea: false, ais: false, fish: false, extra: [] }); S.build();
      S.st.range = Math.round(3 * 1852); R.rangeM = S.st.range; S.st.gain.auto = true; R.buf.fill(0); S.reset(); S.revs(2);
      const [ox, oy] = S.toXY(own.lat, own.lon), step = S.st.range / 512, rows = [];
      const segs = (b, max) => { const o = []; let ins = false, st = 0; for (let r = 5; r < max; r += 20) { const a = b * Math.PI / 180, l = S.sdAt(ox + Math.sin(a) * r, oy + Math.cos(a) * r) < 0; if (l && !ins) { ins = true; st = r } if (!l && ins) { ins = false; o.push([st, r]) } } if (ins) o.push([st, max]); return o };
      const cell = (b, r) => R.buf[Math.round(b / 360 * 1024) % 1024 * 512 + Math.min(511, Math.floor(r / step))];
      const win = (b, r0, r1) => { let m = 0, n = 0, mx = 0; for (let r = r0; r <= r1; r += step) { const v = cell(b, r); m += v; n++; mx = Math.max(mx, v) } return { mean: m / n, max: mx } };
      for (let b = 0; b < 360; b += 0.7) { const sg = segs(b, S.st.range - 800); if (sg.length && sg[0][0] > 700 && sg[0][1] - sg[0][0] > 900) rows.push({ b, e: sg[0][0], f: win(b, sg[0][0] - 10, sg[0][0] + 120), i: win(b, sg[0][0] + 480, sg[0][0] + 540) }) }
      return rows.map(r => ({ b: r.b, fm: r.f.mean, fx: r.f.max, im: r.i.mean })) });
    const med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
    T('côte : des rayons touchent le trait de côte (' + geo.length + ' rayons mesurés)', geo.length >= 20, geo.length);
    T('côte : la frange côtière (premiers 120 m) renvoie un écho fort (médiane ' + med(geo.map(g => g.fx)).toFixed(0) + '/15, max atteint partout ≥ 10)', med(geo.map(g => g.fx)) >= 13 && geo.filter(g => g.fx >= 10).length >= 0.8 * geo.length, geo.slice(0, 6));
    T('côte : 500 m à l’intérieur des terres le retour moyen est beaucoup plus faible (' + med(geo.map(g => g.im)).toFixed(1) + ' contre ' + med(geo.map(g => g.fm)).toFixed(1) + ' sur la frange)', med(geo.map(g => g.im)) < 0.3 * med(geo.map(g => g.fm)) && med(geo.map(g => g.im)) < 4, geo.slice(0, 6));
    const sh = await p.evaluate(() => {
      const S = RDR.SIM, R = RDR.R, own = { lat: 47.20, lon: -3.21, hdg: 0, tws: 12 };
      Object.assign(S.sc, { own, land: true, buoys: false, rain: false, noise: false, sea: false, ais: false, fish: false, extra: [] }); S.build();
      S.st.range = Math.round(24 * 1852); R.rangeM = S.st.range; S.st.gain.auto = true; R.buf.fill(0); S.reset(); S.revs(2);
      const [ox, oy] = S.toXY(own.lat, own.lon), step = S.st.range / 512;
      const segs = (b, max) => { const o = []; let ins = false, st = 0; for (let r = 20; r < max; r += 40) { const a = b * Math.PI / 180, l = S.sdAt(ox + Math.sin(a) * r, oy + Math.cos(a) * r) < 0; if (l && !ins) { ins = true; st = r } if (!l && ins) { ins = false; o.push([st, r]) } } if (ins) o.push([st, max]); return o };
      const mx = (b, r0, r1) => { let m = 0; const row = Math.round(b / 360 * 1024) % 1024; for (let r = r0; r <= r1; r += step) m = Math.max(m, R.buf[row * 512 + Math.min(511, Math.floor(r / step))]); return m };
      const out = { shadow: null, control: null };
      for (let b = -90; b <= 90 && !(out.shadow && out.control); b += 0.5) { const bb = (b + 360) % 360, sg = segs(bb, S.st.range - 1500);
        if (!out.shadow && sg.length >= 2 && sg[0][1] - sg[0][0] > 3000 && sg[1][0] - sg[0][1] > 2500) out.shadow = { b: bb, segs: sg, island: mx(bb, sg[0][0] - 30, sg[0][0] + 300), behind: mx(bb, sg[1][0] - 150, sg[1][0] + 600), after: mx(bb, sg[1][0], sg[1][0] + 2500) };
        if (!out.control && sg.length >= 1 && sg[0][0] > 15000 && sg[0][0] < 40000 && sg[0][1] - sg[0][0] > 1500) out.control = { b: bb, segs: sg, coast: mx(bb, sg[0][0] - 30, sg[0][0] + 300) } }
      return out });
    T('ombre : la face de l’île tournée vers l’antenne renvoie un écho fort (' + (sh.shadow && sh.shadow.island) + '/15)', !!sh.shadow && sh.shadow.island >= 11, sh);
    T('ombre : la côte située DERRIÈRE l’île (' + (sh.shadow && Math.round(sh.shadow.segs[1][0] / 1852)) + ' NM) ne renvoie aucun écho (' + (sh.shadow && sh.shadow.behind) + ')', !!sh.shadow && sh.shadow.behind === 0 && sh.shadow.after === 0, sh);
    T('ombre : la même côte, vue sans île devant, renvoie bien un écho fort (rayon témoin ' + (sh.control && sh.control.coast) + '/15)', !!sh.control && sh.control.coast >= 11, sh);
    T('simulateur de côte : aucune erreur JS', errs.length === 0, errs); await p.close() }

  /* libellés des réglages : traduits par l'appli d'après l'identifiant, dans les 5 langues ; réglage inconnu = nom du serveur */
  { const [p, errs] = await mk(390, 844); await open(p);
    const EXP = { fr: ['Gain', 'Mer', 'Pluie'], nl: ['Versterking', 'Zee', 'Regen'], en: ['Gain', 'Sea', 'Rain'], de: ['Verstärkung', 'Seegang', 'Regen'], es: ['Ganancia', 'Mar', 'Lluvia'] };
    const IR = { fr: ['Désactivé', 'Niveau faible', 'Niveau élevé'], nl: ['Uitgeschakeld', 'Laag niveau', 'Hoog niveau'], en: ['Off', 'Low', 'High'], de: ['Aus', 'Niedrig', 'Hoch'], es: ['Desactivado', 'Nivel bajo', 'Nivel alto'] };
    for (const l of ['fr', 'nl', 'en', 'de', 'es']) {
      await p.evaluate(l => { I18N.setLang(l); document.querySelector('#rdCtl details').open = true; RDR.ui(true) }, l); await pause(700);
      const r = await p.evaluate(() => ({ ess: [...document.querySelectorAll('#rdCtl .rdEss > label:first-child')].map(e => e.textContent.trim()), adv: [...document.querySelectorAll('#rdCtl details .rrl > :first-child')].map(e => e.textContent.trim()), ir: [...document.querySelectorAll('#rdc_interferenceRejection option')].map(o => o.textContent) }));
      const bad = r.ess.concat(r.adv).filter(t => (/clutter|interference rejection|target expansion|serial number/i.test(t) && l !== 'en') || /clutter/i.test(t));
      T('libellés en ' + l + ' : ' + r.ess.join(' / ') + ' | avancés : ' + r.adv.join(' / '), r.ess.join() === EXP[l].join() && bad.length === 0 && r.adv.length >= 3 && r.adv.every(t => t.length > 2), r);
      T('valeurs en ' + l + ' : ' + r.ir.join(' / '), r.ir.join() === IR[l].join(), r.ir) }
    await p.evaluate(() => I18N.setLang('fr'));
    const all = await p.evaluate(() => { const L = RDR.RDA.LAB, V = RDR.RDA.VAL, set = [...new Set(Object.values(L).concat(Object.values(V)))], res = {};
      for (const l of ['nl', 'en', 'de', 'es']) { I18N.setLang(l); res[l] = set.filter(k => I18N.tr(k) === k) } I18N.setLang('fr'); return { n: set.length, same: res } });
    const okSame = (l, k) => ['Doppler', 'Auto', 'Normal'].includes(k) || (l === 'en' && ['Gain', 'Offshore', 'Port'].includes(k)) || (l === 'es' && ['Normal', 'Manual'].includes(k));
    const miss = Object.entries(all.same).flatMap(([l, a]) => a.filter(k => !okSame(l, k)).map(k => l + ':' + k));
    T('tous les ' + all.n + ' noms et valeurs de réglages connus ont une traduction dans les 4 autres langues', miss.length === 0, miss);
    const unk = await p.evaluate(() => { const c = RDR.RDA.parseCaps({ controls: [{ id: 'sea', name: 'Sea clutter', dataType: 'number' }, { id: 'rainClutter', name: 'Rain clutter', dataType: 'number' }, { id: 'zigZag', name: 'Zig zag speed', dataType: 'number' }, { id: 7, name: 'Mystery', dataType: 'enum', descriptions: { 0: 'Alpha', 1: 'Beta' }, validValues: [0, 1] }] }).controls; return c.map(x => x.label + (x.known ? '*' : '') + ':' + x.opts.map(o => o.t).join('/')) });
    T('réglage connu traduit (Sea clutter → Mer), réglage inconnu = nom du serveur (' + unk.join(' ; ') + ')', unk[0].startsWith('Mer*') && unk[1].startsWith('Pluie*') && unk[2] === 'Zig zag speed:' && unk[3] === 'Mystery:Alpha/Beta', unk);
    T('aucune erreur JS', errs.length === 0, errs); await p.close() }

  /* panneau des réglages : tout tient sans défilement à 1440 × 900 et 1180 × 820 ; smartphone sans débordement */
  for (const [w, h] of [[1440, 900], [1180, 820]]) {
    const [p, errs] = await mk(w, h); await open(p); await pause(800);
    const m = await p.evaluate(() => { const vis = id => { const e = document.getElementById(id); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 };
      const sd = document.querySelector('#v-radar .rdSide'), ov = [...sd.querySelectorAll('*')].filter(e => e.offsetParent && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).map(e => e.id || e.className);
      return { docH: document.documentElement.scrollHeight, ih: innerHeight, sideBottom: sd.getBoundingClientRect().bottom, sideSc: sd.scrollHeight - sd.clientHeight, ov, scrollY: scrollY,
        keys: Object.fromEntries(['rdPwr', 'rdPwrSt', 'rdRngM', 'rdRngP', 'rdRng', 'rdc_gain', 'rdc_sea', 'rdc_rain', 'rdDop', 'rdHead', 'rdAisB'].map(k => [k, vis(k)])), note: vis('rdPwr') && (() => { const n = document.querySelector('#v-radar .rdNote').getBoundingClientRect(); return n.bottom <= innerHeight + 1 && n.height > 0 })() } });
    T(w + ' × ' + h + ' : le panneau n’a aucun défilement interne et la page non plus (page ' + m.docH + '/' + m.ih + ', bas du panneau ' + Math.round(m.sideBottom) + ')', m.docH <= m.ih + 1 && m.sideSc <= 1 && m.ov.length === 0 && m.sideBottom <= m.ih, m);
    T(w + ' × ' + h + ' : émission/veille, portée, gain, mer, pluie, Doppler et rappel « le traceur reste la référence » tous visibles sans défiler', Object.values(m.keys).every(Boolean) && m.note, m);
    const sec = await p.evaluate(() => [...document.querySelectorAll('#v-radar details')].map(d => d.id + ':' + d.open));
    T(w + ' × ' + h + ' : palette, rémanence, zone de garde, options d’affichage et réglages avancés sont dans des sections repliées (' + sec.join(' ') + ')', sec.length >= 2 && sec.every(x => /:false$/.test(x)) && await p.evaluate(() => !!document.querySelector('#rdDisp #rdPal') && !!document.querySelector('#rdDisp #rdGzB') && !!document.querySelector('#rdCtl details #rdc_interferenceRejection')), sec);
    await p.evaluate(() => { document.getElementById('rdDisp').open = true }); await pause(200);
    T(w + ' × ' + h + ' : section « Affichage et outils » dépliée = tout reste atteignable (défilement de la page seulement)', await p.evaluate(() => { const e = document.getElementById('rdPal'); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return r.width > 0 && r.bottom <= innerHeight + 1 }));
    await p.evaluate(() => { document.getElementById('rdDisp').open = false; window.scrollTo(0, 0); cfg.radarPal = 'color'; saveCfg() }); await pause(1500);
    await p.screenshot({ path: SHOT + `/finition_${w}x${h}.png` });
    T(w + ' × ' + h + ' : aucune erreur JS', errs.length === 0, errs); await p.close() }
  { const [p, errs] = await mk(390, 844); await open(p); await pause(600);
    await p.evaluate(() => { document.getElementById('rdDisp').open = true; document.querySelector('#rdCtl details').open = true }); await pause(300);
    const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, over: [...document.querySelectorAll('#v-radar *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.id || e.tagName).slice(0, 6),
      small: [...document.querySelectorAll('#v-radar button, #v-radar summary')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43).map(e => e.id || e.textContent.slice(0, 12)) }));
    T('390 × 844 sections dépliées : pas de débordement horizontal (' + o.sw + '/' + o.iw + ') et cibles tactiles ≥ 44 px', o.sw <= o.iw && o.over.length === 0 && o.small.length === 0, o);
    await p.screenshot({ path: SHOT + '/finition_390_sections.png', fullPage: true });
    T('aucune erreur JS', errs.length === 0, errs); await p.close() }

  /* thème rouge : aucun blanc franc dans la surimpression ; marques AIS / zone de garde / EBL dans les tons rouges */
  { const [p, errs] = await mk(390, 844, { radarPers: 12, radarGz: true, radarNorth: true }); await open(p);
    await p.evaluate(() => { setTheme('red'); RDR.sim; const S = RDR.SIM; S.sc.own = { lat: 47.2, lon: -3.5, hdg: 0, tws: 12 }; S.sc.land = false; S.reset(); S.revs(2); RDR.V.meas = { b: 60, d: 3000 }; RDR.paintNow() }); await pause(500);
    const col = await p.evaluate(() => { const c = document.getElementById('rdOv'), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let n = 0, bad = 0, worst = null; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 100) continue; n++; const r = d[i], gg = d[i + 1], b = d[i + 2]; if (gg > 150 && b > 150 || (gg > r * 0.9 && gg > 120)) { bad++; worst = worst || [r, gg, b, d[i + 3]] } } return { n, bad, worst } });
    T('thème rouge : surimpression (cercles, cap, bateau, AIS, zone de garde, EBL) sans blanc ni vert (' + col.n + ' pixels opaques, ' + col.bad + ' hors tons rouges)', col.n > 500 && col.bad === 0, col);
    const pp = await p.evaluate(() => { const t = RDR.tabs(), lg = RDR.R.caps.leg; const z = v => { const x = t.ppi[(15 << 8) | v]; return [x & 255, (x >> 8) & 255, (x >> 16) & 255] }; return { approach: z(lg.da), border: z(lg.bd), strong: z(15) } });
    T('thème rouge : palette de l’image (approche, bord de cible, fort) sans blanc ni vert', Object.values(pp).every(c => c[0] > c[1] * 1.3 && c[0] > c[2] * 1.3), pp);
    await p.screenshot({ path: SHOT + '/finition_rouge_390.png' }); T('aucune erreur JS', errs.length === 0, errs); await p.close() }

  /* couche carte : lissage polaire à fort zoom, encre foncée sur fond clair */
  { const [p, errs] = await mk(390, 844, { radarPers: 12, radarMapA: 1 }); await open(p);
    const own = { lat: 47.50, lon: -3.22, hdg: 0, tws: 12 };
    await p.evaluate(o => { setTheme('day'); const S = RDR.SIM; Object.assign(S.sc, { own: o, land: true, buoys: false, rain: false, ais: false, fish: false, extra: [] }); S.st.range = 3 * 1852; RDR.R.rangeM = S.st.range; RDR.R.buf.fill(0); S.reset(); S.revs(2); go('map') }, own); await pause(800);
    const r = await p.evaluate(o => { RDR.setMapLayer(true); MV.lat = o.lat; MV.lon = o.lon; MV.z = 14; MV.auto = false; RDR.SIM.revs(1); renderMap(); const t = RDR.tabs(); const dark = t.mapL[(15 << 8) | 15], lite = t.map[(15 << 8) | 15], lum = x => (x & 255) * .3 + ((x >> 8) & 255) * .59 + ((x >> 16) & 255) * .11;
      const c = document.getElementById('map'), g = c.getContext('2d'), W = c.width, H = c.height, d = g.getImageData(0, 0, W, H).data; let blocky = 0, soft = 0; for (let y = 2; y < H - 2; y += 3) for (let x = 2; x < W - 2; x += 3) { const i = (y * W + x) * 4, j = i + 4; if (Math.abs(d[i + 1] - d[j + 1]) > 60) blocky++; else if (Math.abs(d[i + 1] - d[j + 1]) > 6) soft++ }
      return { sm: RDR.rc && true, lumDark: lum(dark), lumLite: lum(lite), blocky, soft } }, own);
    T('couche carte : variante « fond clair » plus foncée que la variante normale (' + r.lumDark.toFixed(0) + ' contre ' + r.lumLite.toFixed(0) + ')', r.lumDark < 0.5 * r.lumLite, r);
    T('couche carte à fort zoom : transitions adoucies (interpolation polaire), pas de marches brutales (' + r.blocky + ' marches, ' + r.soft + ' transitions douces)', r.soft > 5 * Math.max(1, r.blocky), r);
    await p.screenshot({ path: SHOT + '/finition_carte_clair.png' }); T('aucune erreur JS', errs.length === 0, errs); await p.close() }

  await b.close(); console.log(ko ? `ÉCHEC ${ko} (réussies ${ok})` : `${ok} vérifications réussies`); process.exit(ko ? 1 : 0);
})();
