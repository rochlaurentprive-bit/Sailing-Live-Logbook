'use strict';
/* Test du moteur de routage avec masque de navigabilité (grille simulée : EMODnet est injoignable dans le bac à sable).
   Usage : node test/route-mask.js */
const assert = require('assert'), fs = require('fs'), path = require('path'), cp = require('child_process');
const html = fs.readFileSync(path.join(__dirname, '..', 'www', 'index.html'), 'utf8');
function load(src) {
  const a = src.indexOf('/*ROUTER-START*/'), b = src.indexOf('/*ROUTER-END*/'); assert(a > 0 && b > a);
  const pre = 'const D2R=Math.PI/180,R2D=180/Math.PI;function hav(a,b){const R=3440.065,dLat=(b.lat-a.lat)*D2R,dLon=(b.lon-a.lon)*D2R,x=Math.sin(dLat/2)**2+Math.cos(a.lat*D2R)*Math.cos(b.lat*D2R)*Math.sin(dLon/2)**2;return 2*R*Math.asin(Math.sqrt(x))}';
  return new Function(pre + src.slice(a, b) + ';return{routeAll,hav,rtMaskBuild:typeof rtMaskBuild===\'function\'?rtMaskBuild:null,rtMaskAt:typeof rtMaskAt===\'function\'?rtMaskAt:null,rtMaskBlocker:typeof rtMaskBlocker===\'function\'?rtMaskBlocker:null,rtCheckRoute:typeof rtCheckRoute===\'function\'?rtCheckRoute:null}')();
}
const E = load(html);
let n = 0; const ok = m => { n++; console.log('  ✓ ' + m); };

// Grille simulée : 0,01° de maille, eau à 20 m, une île (terre) et un haut-fond (1,5 m) entre départ et arrivée
const bb = { s: 47.0, n: 48.0, w: -4.0, e: -2.0 }, dLa = 0.01, dLo = 0.01, rows = Math.round(1 / dLa) + 1, cols = Math.round(2 / dLo) + 1;
const v = new Float32Array(rows * cols).fill(-20);
for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
  const la = bb.s + i * dLa, lo = bb.w + j * dLo;
  if (la >= 47.42 && la <= 47.58 && lo >= -3.2 && lo <= -2.8) v[i * cols + j] = 8;                   // île
  if (la >= 47.58 && la <= 47.66 && lo >= -3.2 && lo <= -2.8) v[i * cols + j] = -1.5;                // haut-fond au nord de l'île
}
const G = { bb, rows, cols, dLa, dLo, v, cellNM: Math.max(dLa * 60, dLo * 60 * Math.cos(47.5 * Math.PI / 180)) };
const A = { lat: 47.5, lon: -3.6 }, B = { lat: 47.5, lon: -2.4 }, smp = () => ({ tws: 12, wdir: 0, hs: 0 });
const T0 = Date.UTC(2026, 5, 1, 8), V = 6, pts = [A, B];

console.log('Moteur : masque de navigabilité');
const free = E.routeAll(pts, T0, V, smp, { motorBelow: 0 });
assert(!free.error);
const M = E.rtMaskBuild(G, { avoidLand: true, minDepth: 2.8 });
assert(M.bad.some(x => x));
let cross = 0; for (let i = 1; i < free.path.length; i++) { const a = free.path[i - 1], b = free.path[i], k = 200; for (let q = 0; q <= k; q++) if (E.rtMaskAt(M, a.lat + (b.lat - a.lat) * q / k, a.lon + (b.lon - a.lon) * q / k)) { cross++; break } }
assert(cross > 0); ok('sans masque, la route directe traverse bien l\'île / le haut-fond (' + cross + ' segments)');

const res = E.routeAll(pts, T0, V, smp, { motorBelow: 0, mask: M });
assert(!res.error, res.error); assert(res.path.length > 2);
assert(res.dist > free.dist * 1.01); ok('avec masque, la route contourne (' + res.dist.toFixed(1) + ' NM contre ' + free.dist.toFixed(1) + ' en ligne droite)');
let bad = 0; const step = G.cellNM * 0.1;
for (let i = 1; i < res.path.length; i++) {
  const a = res.path[i - 1], b = res.path[i], k = Math.max(1, Math.ceil(E.hav(a, b) / step));
  for (let q = 0; q <= k; q++) if (E.rtMaskAt(M, a.lat + (b.lat - a.lat) * q / k, a.lon + (b.lon - a.lon) * q / k)) { bad++; break }
}
assert.strictEqual(bad, 0); ok('aucun segment (échantillonné au 1/10 de maille) ne coupe une cellule interdite');
assert(Math.abs(res.path[res.path.length - 1].lat - B.lat) < 1e-9 && Math.abs(res.path[res.path.length - 1].lon - B.lon) < 1e-9); ok('la route atteint l\'arrivée');
const chk = E.rtCheckRoute(G, res.path, 2.8); assert.strictEqual(chk.length, 0); ok('vérification finale : aucun tronçon sous 2,8 m');
const chk2 = E.rtCheckRoute(G, free.path, 2.8); assert(chk2.length >= 1 && chk2.some(x => x.land)); ok('vérification finale de la route directe : ' + chk2.length + ' tronçon(s) signalé(s), dont terre');
const M0 = E.rtMaskBuild(G, { avoidLand: true, minDepth: 0 }); assert(!M0.bad[Math.round((47.62 - bb.s) / dLa) * cols + Math.round((-3 - bb.w) / dLo)]); assert(M0.bad[Math.round((47.5 - bb.s) / dLa) * cols + Math.round((-3 - bb.w) / dLo)]); ok('profondeur minimale 0 : seule la terre est interdite ; avec 2,8 m le haut-fond de 1,5 m l\'est aussi');
const Mn = E.rtMaskBuild({ ...G, v: new Float32Array(rows * cols).fill(NaN) }, { avoidLand: true, minDepth: 2.8 }); assert(!Mn.bad.some(x => x)); ok('profondeur inconnue (NaN) : cellule non interdite');

console.log('Moteur : sans masque, résultat identique à la version précédente');
let prev = null; try { prev = load(cp.execSync('git show a5152e9:www/index.html', { cwd: path.join(__dirname, '..'), maxBuffer: 1 << 28 }).toString()) } catch (e) { }
const strip = r => JSON.stringify({ d: r.dist, h: r.hours, p: r.path.map(q => [q.lat, q.lon, q.t, q.hdg, q.stw, q.sog]) });
const cases = [[{ motorBelow: 0 }, smp], [{ motorBelow: 5 }, () => ({ tws: 3, wdir: 40 })], [{ motorBelow: 0, maxTws: 10 }, smp]];
if (prev) { cases.forEach(([o, s], i) => { assert.strictEqual(strip(E.routeAll(pts, T0, V, s, o)), strip(prev.routeAll(pts, T0, V, s, o))); }); ok('3 cas sans masque identiques à la version précédente (commit a5152e9)'); } else console.log('  (commit a5152e9 indisponible : comparaison ignorée)');
console.log('\n' + n + ' vérifications réussies');
