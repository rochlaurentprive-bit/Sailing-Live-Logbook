'use strict';
/* Masque terre / mer : isobathes, routage, vérification de route, lecture au toucher.
   TOUT EST SIMULÉ : le réseau réel vers EMODnet n'est pas joignable dans le bac à sable. Le service (WMS emodnet:mean_multicolour, depth_profile, depth_sample) est remplacé par des
   réponses fabriquées (routes Playwright) qui reproduisent le cas de Bruinisse / Grevelingen : mer au nord, digue (+3 m), polder (-2 m puis -5 m) au sud.
   Ce test ne dit RIEN du comportement réel du service (transparence réelle de la couche, en-têtes CORS).
   Usage : NODE_PATH=$(npm root -g) node test/land.js  (compare avec le commit de départ a2491ef si disponible) */
const assert = require('assert'), fs = require('fs'), path = require('path'), cp = require('child_process'), http = require('http'), zlib = require('zlib'), os = require('os');
const ROOT = path.join(__dirname, '..'), WWW = path.join(ROOT, 'www'), BASE = 'a2491ef';
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };
const pause = ms => new Promise(r => setTimeout(r, ms));

/* ---------- Géométrie simulée (continue, indépendante de la maille) ---------- */
const O = { w: 3.915, e: 4.085, s: 51.635, n: 51.785 };   // emprise « terre » du polder, digue comprise
const I = { w: 3.925, e: 4.075, s: 51.645, n: 51.775 };   // intérieur du polder
const ISL = { w: 3.82, e: 3.86, s: 51.52, n: 51.56 };     // île (+8 m)
const inR = (r, la, lo) => lo >= r.w && lo <= r.e && la >= r.s && la <= r.n;
let GAPS = true;                                            // digue « non résolue » : deux brèches à -2 m reliant le polder à la mer
function depthFn(la, lo) {   // valeur EMODnet : négative = sous le niveau de référence (y compris la terre des polders)
  if (inR(ISL, la, lo)) return 8;
  if (inR(O, la, lo)) {
    if (inR(I, la, lo)) return la >= 51.71 ? -2 : -5;
    if (GAPS && lo >= 3.985 && lo <= 4.015) return -2;
    return 3;
  }
  return -(5 + 10 * Math.max(0, Math.min(1, (la - 51.5) / 0.45)));   // mer : -5 m (sud) à -15 m (nord)
}
const isLand = (la, lo) => inR(O, la, lo) || inR(ISL, la, lo);       // masque « vrai » (couche WMS : transparente sur terre)
const inPolder = (la, lo) => inR({ w: I.w + 0.001, e: I.e - 0.001, s: I.s + 0.001, n: I.n - 0.001 }, la, lo);

/* ---------- PNG RGBA minimal ---------- */
const crcT = (() => { const t = []; for (let k = 0; k < 256; k++) { let c = k; for (let j = 0; j < 8; j++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[k] = c >>> 0 } return t })();
const crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0 };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]) };
function png(W, H, px) {   // px(x,y) → [r,g,b,a]
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) { raw[y * (W * 4 + 1)] = 0; for (let x = 0; x < W; x++) { const p = px(x, y), o = y * (W * 4 + 1) + 1 + x * 4; raw[o] = p[0]; raw[o + 1] = p[1]; raw[o + 2] = p[2]; raw[o + 3] = p[3] } }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// Image WMS simulée pour une emprise CRS:84 (w,s,e,n), nord en haut : transparente sur la terre, bleue sur l'eau
const wmsPng = (W, H, [w, s, e, nn], mode) => png(W, H, (x, y) => {
  if (mode === 'allTransparent') return [0, 0, 0, 0];
  if (mode === 'allOpaque') return [30, 90, 200, 255];
  const lo = w + (x + 0.5) / W * (e - w), la = nn - (y + 0.5) / H * (nn - s);
  return isLand(la, lo) ? [0, 0, 0, 0] : [30, 90, 200, 255];
});

/* ---------- Partie 1 : fonctions pures (Node), nouvelle version contre version de départ ---------- */
function loadRouter(src) {
  const a = src.indexOf('/*ROUTER-START*/'), b = src.indexOf('/*ROUTER-END*/'); assert(a > 0 && b > a);
  const pre = 'const D2R=Math.PI/180,R2D=180/Math.PI;function hav(a,b){const R=3440.065,dLat=(b.lat-a.lat)*D2R,dLon=(b.lon-a.lon)*D2R,x=Math.sin(dLat/2)**2+Math.cos(a.lat*D2R)*Math.cos(b.lat*D2R)*Math.sin(dLon/2)**2;return 2*R*Math.asin(Math.sqrt(x))}';
  const names = ['routeAll', 'hav', 'rtMaskBuild', 'rtMaskAt', 'rtMaskBlocker', 'rtCheckRoute', 'rtLandFromRGBA', 'rtLandDiffuse'];
  return new Function(pre + src.slice(a, b) + ';return{' + names.map(k => `${k}:typeof ${k}==='function'?${k}:null`).join(',') + '}')();
}
function loadIso(src) {
  const a = src.indexOf('const isoLevels='), b = src.indexOf('async function isoLoad');
  return new Function('cfg', src.slice(a, b) + ';return isoBuild')({});
}
const NEW = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
let OLD = null; try { OLD = cp.execSync(`git show ${BASE}:www/index.html`, { cwd: ROOT, maxBuffer: 1 << 28 }).toString() } catch (e) { }
const EN = loadRouter(NEW), isoN = loadIso(NEW), EO = OLD && loadRouter(OLD), isoO = OLD && loadIso(OLD);

function makeGrid(gaps, withLand) {
  GAPS = gaps;
  const bb = { s: 51.5, n: 51.95, w: 3.8, e: 4.2 }, d = 0.01, rows = Math.round((bb.n - bb.s) / d) + 1, cols = Math.round((bb.e - bb.w) / d) + 1, v = new Float32Array(rows * cols);
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) v[i * cols + j] = depthFn(bb.s + i * d, bb.w + j * d);
  const G = { bb, rows, cols, dLa: d, dLo: d, v, cellNM: Math.max(d * 60, d * 60 * Math.cos(51.7 * Math.PI / 180)) };
  if (withLand) {   // même chaîne que dans l'appli : image simulée → rtLandFromRGBA
    const k = 3, W = cols * k, H = rows * k, bx = [bb.w - d / 2, bb.s - d / 2, bb.e + d / 2, bb.n + d / 2];
    const png0 = wmsPng(W, H, bx, 'normal'); G.__mask = { W, H, k, bx };
    const data = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const lo = bx[0] + (x + 0.5) / W * (bx[2] - bx[0]), la = bx[3] - (y + 0.5) / H * (bx[3] - bx[1]); data[(y * W + x) * 4 + 3] = isLand(la, lo) ? 0 : 255 }
    const r = EN.rtLandFromRGBA(data, W, H, G, k); assert(r.ok, r.why); G.land = r.land; G.landSt = 'wms'; G.__png = png0; G.__rgba = data;
  }
  return G;
}
const polderCells = G => { const a = []; for (let i = 0; i < G.rows; i++) for (let j = 0; j < G.cols; j++) if (inPolder(G.bb.s + i * G.dLa, G.bb.w + j * G.dLo)) a.push(i * G.cols + j); return a };
const segsIn = (segs, f) => { let c = 0; for (const L in segs) { const s = segs[L]; for (let k = 0; k < s.length; k += 4) if (f(s[k], s[k + 1]) || f(s[k + 2], s[k + 3])) c++ } return c };

console.log('Pur : isobathes, masque de routage, vérification de route (grille simulée, digue non résolue)');
const Gm = makeGrid(true, true), Gn = makeGrid(true, false);
const PC = polderCells(Gm); assert(PC.length > 100 && PC.every(k => Gm.v[k] < 0 && Gm.land[k] === 1)); ok('masque simulé : les ' + PC.length + ' cellules du polder (valeurs -2 / -5 m) sont « terre »');
assert(Gm.land[(Math.round((51.8 - 51.5) / 0.01)) * Gm.cols + 20] === 0 && Gm.land[(Math.round((51.55 - 51.5) / 0.01)) * Gm.cols + Math.round((3.84 - 3.8) / 0.01)] === 1); ok('mer = 0, île = 1');
const sIn = (segs) => segsIn(segs, (la, lo) => inPolder(la, lo));
const isoNew = isoN(Gm);
assert.strictEqual(sIn(isoNew), 0); ok('isobathes avec masque : aucun segment dans le polder');
if (isoO) { const c = sIn(isoO(Gn)); assert(c > 0, 'avant : ' + c); ok('AVANT (commit ' + BASE + ') : ' + c + ' extrémités de segments d\'isobathe dans le polder (le défaut)'); }
// sans polder : identique
GAPS = true; const bbS = Gm.bb;
{
  const G0 = { ...Gm, v: Float32Array.from(Gm.v, (x, k) => (Gm.land[k] === 1 && x < 0) ? -12 : x) };   // polder remplacé par de la mer
  G0.land = new Uint8Array(Gm.land.length); for (let k = 0; k < G0.land.length; k++) G0.land[k] = G0.v[k] > 0 ? 1 : 0;
  const a = JSON.stringify(isoN(G0)); if (isoO) assert.strictEqual(a, JSON.stringify(isoO({ ...G0, land: undefined }))); assert(a.length > 100); ok('sans polder : isobathes identiques à la version de départ (' + (isoO ? 'comparaison octet à octet' : 'commit absent : comparaison ignorée') + ')');
  const M1 = EN.rtMaskBuild(G0, { avoidLand: true, minDepth: 1 }), M0 = isoO ? EO.rtMaskBuild({ ...G0, land: undefined }, { avoidLand: true, minDepth: 1 }) : null;
  if (M0) assert.deepStrictEqual(Array.from(M1.bad), Array.from(M0.bad)); ok('sans polder : masque de routage identique à la version de départ');
}
// routage : du nord de la digue au sud, ligne droite à travers les brèches et le polder
const A = { lat: 51.86, lon: 4.0 }, B = { lat: 51.55, lon: 4.0 }, smp = () => ({ tws: 12, wdir: 0, hs: 0 }), T0 = Date.UTC(2026, 5, 1, 8), V = 6, pts = [A, B], MIN = 1.0;
const samples = (path, cb) => { let c = 0; const step = Gm.cellNM * 0.1; for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], k = Math.max(1, Math.ceil(EN.hav(a, b) / step)); for (let q = 0; q <= k; q++) if (cb(a.lat + (b.lat - a.lat) * q / k, a.lon + (b.lon - a.lon) * q / k)) { c++; break } } return c };
if (EO) {
  const bO = EO.rtMaskBlocker(EO.rtMaskBuild(Gn, { avoidLand: true, minDepth: MIN }), pts), rO = EO.routeAll(pts, T0, V, smp, { motorBelow: 0, blocked: bO });
  assert(!rO.error); const cO = samples(rO.path, inPolder); assert(cO > 0, 'avant : ' + cO); ok('AVANT (commit ' + BASE + ') : la route traverse le polder de -5 m (' + cO + ' segments dedans), le masque d\'alors le prend pour de l\'eau');
}
const bN = EN.rtMaskBlocker(EN.rtMaskBuild(Gm, { avoidLand: true, minDepth: MIN }), pts), rN = EN.routeAll(pts, T0, V, smp, { motorBelow: 0, blocked: bN });
assert(!rN.error, rN.error); assert.strictEqual(samples(rN.path, inPolder), 0); assert.strictEqual(samples(rN.path, (la, lo) => inR(O, la, lo)), 0); ok('APRÈS : la route (' + rN.dist.toFixed(1) + ' NM) contourne tout le polder, digue et brèches comprises');
const free = EN.routeAll(pts, T0, V, smp, { motorBelow: 0 });
const straight = [{ ...A, t: T0 }, { ...B, t: T0 + 3600000 * 4 }];   // ligne droite par les brèches : seule la terre « polder » est en jeu
const chk = EN.rtCheckRoute(Gm, straight, MIN); assert(chk.length >= 1 && chk.some(x => x.land)); ok('rtCheckRoute signale « terre » sur le tracé qui traverse le polder (' + chk.length + ' tronçon(s))');
if (EO) { const c0 = EO.rtCheckRoute(Gn, straight, MIN); assert(c0.length === 0 || !c0.some(x => x.land)); ok('AVANT : le même contrôle ne signalait aucune terre (polder pris pour de l\'eau)') }
assert.strictEqual(EN.rtCheckRoute(Gm, rN.path, MIN).length, 0); ok('rtCheckRoute : aucun tronçon sur la route contournée');
// masque invalide
{
  const W = Gm.__mask.W, H = Gm.__mask.H, k = Gm.__mask.k, all = v => { const d = new Uint8ClampedArray(W * H * 4); for (let i = 3; i < d.length; i += 4) d[i] = v; return d };
  assert(!EN.rtLandFromRGBA(all(0), W, H, Gm, k).ok); ok('image entièrement transparente (eaux profondes « terre ») : masque rejeté');
  assert(!EN.rtLandFromRGBA(all(255), W, H, Gm, k).ok); ok('image entièrement opaque (la couche peint aussi la terre) : masque rejeté');
}
// repli par diffusion
{
  const Gc = makeGrid(false, false), h = EN.rtLandDiffuse(Gc, 8); assert(h);
  assert(polderCells(Gc).every(k => h[k] === 1)); ok('repli par diffusion (digue fermée) : tout le polder est classé terre');
  const sea = []; for (let k = 0; k < Gc.v.length; k++) if (Gc.v[k] < 0 && !polderCells(Gc).includes(k) && !inR(O, Gc.bb.s + ((k / Gc.cols) | 0) * 0.01, Gc.bb.w + (k % Gc.cols) * 0.01)) sea.push(k);
  assert(sea.every(k => h[k] === 0)); ok('repli : la mer reste « mer » (' + sea.length + ' cellules)');
  const hg = EN.rtLandDiffuse(Gn, 8); assert(polderCells(Gn).every(k => hg[k] === 0)); ok('LIMITE documentée : si la digue n\'est pas résolue (brèches négatives), le polder relié à la mer reste « eau » avec le repli');
  const shallow = { ...Gc, v: new Float32Array(Gc.v.length).fill(-3) }; assert.strictEqual(EN.rtLandDiffuse(shallow, 8), null); ok('repli : sans eau assez profonde dans la grille, aucune diffusion (retour null : pas de fausse terre généralisée)');
}

/* ---------- Partie 2 : application réelle (Playwright), EMODnet simulé par des routes ---------- */
function serve(file) {
  const srv = http.createServer((q, r) => { const f = q.url === '/' ? file : path.join(WWW, q.url.split('?')[0]); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end() } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream'); r.end(fs.readFileSync(f)) });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}
async function mkPage(browser, url, mode, delay) {   // mode WMS : 'ok' | 'down' | 'allTransparent' | 'allOpaque' ; delay : ms ajoutés aux réponses depth_profile
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.addInitScript(() => { localStorage.setItem('cfg', JSON.stringify({ src: 'demo', demoSpeed: 1, lang: 'fr', draft: 0.5, rtMargin: 0.5 })); localStorage.setItem('ackResp', '1'); localStorage.setItem('piInit', '1'); localStorage.setItem('mapIso', '1'); });
  const P = await c.newPage(); P.errs = []; P.on('pageerror', e => P.errs.push(e.message)); P.wmsHits = 0; P.wmsMode = mode; P.delay = delay || 0;
  await P.route('**/ows.emodnet-bathymetry.eu/**', async r => {
    const u = new URL(r.request().url()), q = u.searchParams; P.wmsHits++;
    if (P.wmsMode === 'down' || q.get('layers') !== 'emodnet:mean_multicolour' || q.get('crs') !== 'CRS:84') return r.abort();
    const bb = q.get('bbox').split(',').map(Number), W = +q.get('width'), H = +q.get('height');
    r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: wmsPng(W, H, bb, P.wmsMode) });
  });
  await P.route('**/rest.emodnet-bathymetry.eu/depth_profile**', async r => {
    if (P.delay) await pause(P.delay);
    const m = /LINESTRING\(([-\d.]+)%20([-\d.]+),([-\d.]+)%20([-\d.]+)\)/.exec(r.request().url()) || /LINESTRING\(([-\d.]+) ([-\d.]+),([-\d.]+) ([-\d.]+)\)/.exec(decodeURIComponent(r.request().url()));
    const ns = +/nSamples=(\d+)/.exec(r.request().url())[1], w0 = +m[1], la = +m[2], w1 = +m[3], a = [];
    for (let k = 0; k < ns; k++) a.push(depthFn(la, w0 + (w1 - w0) * k / (ns - 1)));
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(a) });
  });
  await P.route('**/rest.emodnet-bathymetry.eu/depth_sample**', r => {
    const m = /POINT\(([-\d.]+)(?:%20| )([-\d.]+)\)/.exec(r.request().url()), v = depthFn(+m[2], +m[1]);
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ avg: v, min: v - 1, max: v + 1 }) });
  });
  await P.goto(url); await pause(1200); return P;
}
const gotoMap = async P => { await P.evaluate(() => { go('map') }); await pause(800); return P.evaluate(() => { MV.auto = false; MV.lat = 51.71; MV.lon = 4.0; MV.z = 11; ISO.G = null; ISO.segs = null; $('#mapIso').checked = true; }) };
const isoRun = async P => { await P.evaluate(() => { for (const k in gridCache) delete gridCache[k]; ISO.G = null; ISO.segs = null; ISO.busy = false; window.__p = isoLoad() }); await P.evaluate(() => window.__p); for (let k = 0; k < 100 && await P.evaluate(() => ISO.busy || !ISO.segs); k++) await pause(200); await pause(200); };
const PINFO = `(()=>{const f=(la,lo)=>${inPolder.toString()};return f})()`;

(async () => {
  const { chromium } = require('playwright'), browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const srvN = await serve(path.join(WWW, 'index.html')), UN = 'http://127.0.0.1:' + srvN.address().port + '/';
  let srvO = null, UO = null; if (OLD) { const f = path.join(os.tmpdir(), 'land_old_index.html'); fs.writeFileSync(f, OLD); srvO = await serve(f); UO = 'http://127.0.0.1:' + srvO.address().port + '/' }
  const polderFn = `const inR=${inR.toString()},I=${JSON.stringify(I)};const inP=(la,lo)=>inR({w:I.w+0.001,e:I.e-0.001,s:I.s+0.001,n:I.n-0.001},la,lo);`;
  const segCount = P => P.evaluate(new Function('return (()=>{' + polderFn + 'let c=0;for(const L in ISO.segs){const s=ISO.segs[L];for(let k=0;k<s.length;k+=4)if(inP(s[k],s[k+1])||inP(s[k+2],s[k+3]))c++}return c})()'));
  const segTotal = P => P.evaluate(() => { let c = 0; for (const L in ISO.segs) c += ISO.segs[L].length / 4; return c });

  console.log('Application (EMODnet simulé) : masque disponible');
  GAPS = true;
  let P = await mkPage(browser, UN, 'ok'); await gotoMap(P); await isoRun(P);
  let r = await P.evaluate(() => ({ st: ISO.G && ISO.G.landSt, msg: $('#isoMsg') && !$('#isoMsg').hidden ? $('#isoMsg').textContent : '' }));
  assert.strictEqual(r.st, 'wms'); assert.strictEqual(r.msg, ''); assert(P.wmsHits >= 1); ok('grille chargée avec le masque (une image WMS), aucun message d\'avertissement');
  assert(await segTotal(P) > 50, JSON.stringify(await P.evaluate(() => ({ b: viewBBox(), g: ISO.G && [ISO.G.rows, ISO.G.cols, ISO.G.dLa], z: MV.z })))); assert.strictEqual(await segCount(P), 0); ok('isobathes affichées : ' + await segTotal(P) + ' segments, aucun dans le polder');
  assert(await P.evaluate(() => { const G = ISO.G, i = Math.round((51.68 - G.bb.s) / G.dLa), j = Math.round((4.0 - G.bb.w) / G.dLo); return G.land[i * G.cols + j] === 1 && G.v[i * G.cols + j] < 0 })); ok('cellule du polder (51.68, 4.00) : valeur négative ET terre');
  await P.screenshot({ path: '/tmp/land_iso_new.png' });
  // routage
  const route = async P => { await P.evaluate(() => { for (const k in gridCache) delete gridCache[k]; go('route'); $('#rA').value = '51.86, 4.0'; $('#rB').value = '51.55, 4.0'; $('#rV').value = ''; $('#rT').value = toLocalInput(NOW()); $('#rWx').value = 'demo'; $('#rWave').value = 'none'; $('#rMotor').value = 0; return computePlan(true) }); await pause(2500); return P.evaluate(new Function('return (()=>{' + polderFn + 'const R=plan.routes.map(x=>({e:x.error,sh:x.shoals&&x.shoals.length,land:x.shoals&&x.shoals.some(s=>s.land),inP:x.route?x.route.filter((p,i,a)=>{if(!i)return false;const q=a[i-1];for(let t=0;t<=20;t++){if(inP(q.la+(p.la-q.la)*t/20,q.lo+(p.lo-q.lo)*t/20))return true}return false}).length:-1,d:x.stats&&x.stats.dist}));return{R,st:$("#rtMaskSt").textContent,warns:plan.warns.join(" | ")}})()')) };
  r = await route(P);
  assert(r.R.every(x => !x.e && x.inP === 0 && x.sh === 0), JSON.stringify(r)); ok('routage (3 stratégies) : aucun segment dans le polder, aucun tronçon signalé ; distance ' + r.R[0].d.toFixed(1) + ' NM');
  assert(!r.st.includes('Masque terre / mer indisponible') && !r.warns.includes('Masque terre / mer indisponible')); ok('aucun avertissement de masque dans le routage');
  // lecture au toucher
  const tap = (P, la, lo) => P.evaluate(async ([a, b]) => { await depthTap({ lat: a, lon: b }); return $('#mapInfo').textContent }, [la, lo]);
  let t1 = await tap(P, 51.68, 4.0); assert(t1.startsWith('Terre (sous le niveau de la mer : polder)'), t1); ok('toucher dans le polder : « ' + t1 + ' »');
  let t2 = await tap(P, 51.85, 4.0); assert(t2.startsWith('Profondeur ≈ 1'), t2); ok('toucher en mer : « ' + t2.slice(0, 50) + '… »');
  let t3 = await tap(P, 51.54, 3.84); assert(t3.startsWith('Terre ferme (altitude'), t3); ok('toucher sur l\'île (+8 m) : « ' + t3.slice(0, 45) + '… »');
  // cache hors ligne
  r = await P.evaluate(async () => {
    const G = ISO.G; await odStore(G); const m = ODEP[ODEP.length - 1]; for (const k in ODEP_MEM) delete ODEP_MEM[k];
    const H = await odGet(m); let same = H && H.landSt === 'wms' && H.land.length === G.land.length; if (same) for (let k = 0; k < G.land.length; k++) if (H.land[k] !== G.land[k]) { same = false; break }
    // ancienne grille enregistrée sans masque : repli à la lecture
    const body = JSON.stringify({ bb: G.bb, rows: G.rows, cols: G.cols, dLa: G.dLa, dLo: G.dLo, cellNM: G.cellNM, v: Array.from(G.v, x => Math.round(x * 10) / 10) });
    const c = await caches.open('depth-v1'); await c.put('https://offline.local/depth/old1', new Response(body, { headers: { 'content-type': 'application/json' } })); ODEP.push({ id: 'old1', bb: G.bb, t: 0, bytes: body.length });
    const H2 = await odGet({ id: 'old1' }); return { same, st2: H2 && H2.landSt };
  });
  assert(r.same); ok('cache hors ligne : le masque est enregistré puis relu à l\'identique'); assert(['heur', 'none'].includes(r.st2)); ok('ancienne grille hors ligne sans masque : repli (' + r.st2 + ') appliqué à la lecture');
  assert.deepStrictEqual(P.errs, []);
  await P.context().close();

  console.log('Application : indicateur de chargement');
  P = await mkPage(browser, UN, 'ok', 200); await gotoMap(P);
  await P.evaluate(() => { for (const k in gridCache) delete gridCache[k]; ISO.busy = false; window.__p = isoLoad() }); await pause(500);
  r = await P.evaluate(() => ({ msg: $('#isoMsg').textContent, busy: ISO.busy }));
  assert(r.busy && /Isobathes : \d+\/\d+ · chargement en cours/.test(r.msg), r.msg); ok('pendant le chargement : « ' + r.msg + ' »');
  r = await P.evaluate(() => { ISO.segs = { 5: [51.7, 4, 51.71, 4.01] }; const calls = []; const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { calls.push(k) }), set: (t, k, v) => (t[k] = v, true) }); isoDraw(g, ({ lat, lon }) => [lon, lat], 390, 600); return calls });
  assert(!r.includes('stroke') && !r.includes('beginPath')); ok('pendant le chargement, isoDraw ne trace aucune courbe (pas de tracé partiel)');
  for (let k = 0; k < 60 && await P.evaluate(() => ISO.busy); k++) await pause(200); await pause(200); P.delay = 0; await gotoMap(P); await isoRun(P);
  r = await P.evaluate(() => { const calls = []; const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { calls.push(k) }), set: (t, k, v) => (t[k] = v, true) }); isoDraw(g, ({ lat, lon }) => [(lon - ISO.G.bb.w) / (ISO.G.bb.e - ISO.G.bb.w) * 380, (ISO.G.bb.n - lat) / (ISO.G.bb.n - ISO.G.bb.s) * 580], 390, 600); return { calls: calls.filter(x => x === 'stroke').length, busy: ISO.busy, segs: ISO.segs && Object.keys(ISO.segs).map(k => k + ':' + ISO.segs[k].length).join(), z: MV.z, chk: $('#mapIso').checked, calls2: calls.length } });
  assert(!r.busy && r.calls > 0, JSON.stringify(r)); ok('chargement terminé : les courbes sont tracées (' + r.calls + ' traits)');
  await P.context().close();

  console.log('Application : masque indisponible (service en panne / CORS)');
  for (const [lab, mode] of [['service injoignable', 'down'], ['image entièrement transparente', 'allTransparent'], ['image entièrement opaque', 'allOpaque']]) {
    GAPS = false;   // digue fermée : le repli peut classer le polder
    P = await mkPage(browser, UN, mode); await gotoMap(P); await isoRun(P);
    r = await P.evaluate(() => ({ st: ISO.G && ISO.G.landSt, msg: $('#isoMsg').hidden ? '' : $('#isoMsg').textContent, c: (() => { const G = ISO.G, i = Math.round((51.68 - G.bb.s) / G.dLa), j = Math.round((4.0 - G.bb.w) / G.dLo); return G.land[i * G.cols + j] })() }));
    assert.strictEqual(r.st, 'heur'); assert(r.msg.startsWith('Masque terre / mer indisponible : les zones situées sous le niveau de la mer (polders) peuvent être prises pour de l\'eau'), r.msg); assert.strictEqual(r.c, 1);
    assert.strictEqual(await segCount(P), 0); ok(lab + ' : repli par diffusion (polder = terre, 0 segment dans le polder) et message « ' + r.msg.slice(0, 40) + '… »');
    if (mode === 'down') {
      r = await route(P); assert(r.st.includes('Masque terre / mer indisponible') && r.st.includes('Repli prudent actif'), r.st); assert(r.warns.includes('Masque terre / mer indisponible')); assert(r.R.every(x => !x.e && x.inP === 0)); ok('routage : message non bloquant dans l\'état et dans les avertissements, routes calculées sans erreur');
      const t = await tap(P, 51.68, 4.0); ok('toucher dans le polder sans masque : « ' + t.slice(0, 80) + '… »'); assert(t.startsWith('Terre (sous le niveau de la mer : polder)') && t.includes('estimation prudente'), t);
      await P.evaluate(() => { cfg.landHeur = false; for (const k in gridCache) delete gridCache[k] });
      await gotoMap(P); await isoRun(P); r = await P.evaluate(() => ISO.G.landSt); assert.strictEqual(r, 'none'); assert(await segCount(P) > 0, JSON.stringify(await P.evaluate(() => ({ g: ISO.G && [ISO.G.rows, ISO.G.cols, ISO.G.dLa], t: ISO.segs && Object.keys(ISO.segs).map(k => k + ':' + ISO.segs[k].length)}))));  ok('heuristique désactivée (cfg.landHeur = false) : comportement d\'avant conservé (segments dans le polder), message toujours affiché');
      assert.deepStrictEqual(P.errs, []);
    }
    await P.context().close();
  }
  // AVANT : version de départ
  if (UO) {
    GAPS = true;
    console.log('Application : AVANT (commit de départ ' + BASE + ')');
    P = await mkPage(browser, UO, 'ok'); await gotoMap(P);
    await isoRun(P);
    const c = await segCount(P); assert(c > 0); ok('isobathes avec la version de départ : ' + c + ' segments dans le polder (défaut reproduit)');
    r = await route(P); assert(r.R.some(x => x.inP > 0), JSON.stringify(r.R)); ok('routage version de départ : la route traverse le polder (' + r.R.map(x => x.inP).join(' / ') + ' segments dedans selon la stratégie)');
    const t = await tap(P, 51.68, 4.0); assert(t.startsWith('Profondeur ≈ 5.0 m'), t); ok('toucher dans le polder, version de départ : « ' + t.slice(0, 30) + '… » (une profondeur sur terre)');
    await P.context().close();
  }
  await browser.close(); srvN.close(); srvO && srvO.close();
  console.log('\n' + n + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1) });
