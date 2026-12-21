/* NOROHE home scene: a sailing yacht modelled in 3D and painted on a 2D canvas (no library, no WebGL).
   Every frame is a pure function of the time t, so it can be paused, replayed and frozen. */
(function () {
  'use strict';
  var PI = Math.PI, sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ramp(t, a, b) { var p = clamp((t - a) / (b - a)); return p * p * (3 - 2 * p); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function mix(a, b, p) { return [lerp(a[0], b[0], p), lerp(a[1], b[1], p), lerp(a[2], b[2], p)]; }
  function rgb(c, k, a) { return 'rgba(' + min(255, c[0] * k | 0) + ',' + min(255, c[1] * k | 0) + ',' + min(255, c[2] * k | 0) + ',' + (a == null ? 1 : a) + ')'; }

  /* ---------- the model (x towards the bow, y up, z to starboard) ---------- */
  var STERN = -5, BOW = 5.6, N = 22, LEN = 1.16;
  function beam(u) { return u < .42 ? 1.25 + .5 * sin(u / .42 * PI / 2) : 1.75 * max(0, 1 - Math.pow((u - .42) / .58, 2.1)); }
  function sheer(u) { return 1.02 + .42 * u * u + .06 * Math.pow(1 - u, 2); }
  function draft(u) { return .06 - .72 * Math.pow(max(0, sin(PI * min(1, u * .9 + .07))), .8); }
  function uOf(x) { return clamp((x - STERN) / (BOW - STERN)); }
  /* point of the hull at station u, height y, side s */
  function hullPt(u, y, s) {
    var h = sheer(u), d = draft(u), f = clamp((h - y) / (h - d)), k = Math.pow(f, 1 / 1.35);
    var x = STERN + u * (BOW - STERN) - (u < .02 ? 0 : 0) - (1 - f) * 0 - f * .55 * Math.pow(u, 6) + f * .35 * Math.pow(1 - u, 6);
    return [x, y, s * beam(u) * Math.pow(max(0, 1 - k * k), .42)];
  }
  var WHITE = [236, 244, 248], STRIPE = [240, 126, 40], NAVY = [24, 62, 100], ANTI = [120, 38, 34], TEAK = [198, 154, 104], ROOF = [226, 236, 242], GLASS = [22, 48, 72];

  function buildHull() {
    var below = [], above = [], i, j, s;
    for (s = -1; s <= 1; s += 2) for (i = 0; i < N; i++) {
      var u0 = i / N, u1 = (i + 1) / N;
      var lv = function (u) { var h = sheer(u), d = draft(u); return [h, h - .12, h * .62, .30, .14, 0, d * .35, d * .7, d]; };
      var a = lv(u0), b = lv(u1), col = [NAVY, WHITE, WHITE, STRIPE, NAVY, ANTI, ANTI, ANTI];
      for (j = 0; j < 8; j++) {
        var q = { p: [hullPt(u0, a[j], s), hullPt(u1, b[j], s), hullPt(u1, b[j + 1], s), hullPt(u0, a[j + 1], s)], c: col[j], out: [0, -.15, s] };
        (j < 5 ? above : below).push(q);
      }
    }
    /* transom */
    var t = [], h0 = sheer(0), ys = [h0, h0 * .66, h0 * .33, 0];
    for (j = 0; j < ys.length; j++) t.push(hullPt(0, ys[j], 1));
    for (j = ys.length - 1; j >= 0; j--) t.push(hullPt(0, ys[j], -1));
    above.push({ p: t, c: [214, 228, 238], out: [-1, 0, 0] });
    return { above: above, below: below };
  }
  var HULL = buildHull();

  function box(x0, x1, w0, w1, y0, y1, slope, c) {
    var a = [x0, y0, w0], b = [x1, y0, w1], cc = [x1, y0, -w1], d = [x0, y0, -w0];
    var e = [x0 + .15, y1, w0 * .82], f = [x1 - slope, y1, w1 * .78], g = [x1 - slope, y1, -w1 * .78], h = [x0 + .15, y1, -w0 * .82];
    return [{ p: [a, b, f, e], c: c, out: [0, .4, 1] }, { p: [d, cc, g, h], c: c, out: [0, .4, -1] }, { p: [b, cc, g, f], c: c, out: [1, .6, 0] }, { p: [a, d, h, e], c: c, out: [-1, .2, 0] }, { p: [e, f, g, h], c: c, out: [0, 1, 0] }];
  }
  function deckY(x) { return sheer(uOf(x)) - .02; }
  var DECK = (function () {
    var r = [], l = [], i;
    for (i = 0; i <= N; i++) { var u = i / N; r.push(hullPt(u, sheer(u), 1)); l.push(hullPt(u, sheer(u), -1)); }
    return { r: r, l: l, poly: r.concat(l.slice().reverse()) };
  })();
  var ROOFQ = box(-1.3, 2.9, 1.08, .72, 1.12, 1.68, .8, ROOF);

  /* sails: curved surfaces, shaded cell by cell */
  function mainsail(t) {
    var U = 9, V = 7, g = [];
    for (var i = 0; i <= U; i++) {
      var u = i / U, row = [];
      for (var j = 0; j <= V; j++) {
        var v = j / V, luff = [.62, 2.45 + u * 9.55, 0], leech = [lerp(-3.9, .5, u) - .75 * sin(PI * u) * .8, 2.35 + u * 9.55, lerp(-1.25, -.05, u)];
        var p = mix(luff, leech, v);
        p[2] -= (sin(PI * min(1, v * 1.05)) * (.95 - .55 * u)) * (1 + .05 * sin(t * 2.1 + u * 5)) + .05 * v * v * sin(t * 6 + u * 14);
        row.push(p);
      }
      g.push(row);
    }
    return g;
  }
  function jib(t) {
    var U = 9, V = 7, g = [];
    var tack = [BOW - .25, 1.55, 0], head = [.82, 11.1, 0], clew = [-.35, 2.05, -1.35];
    for (var i = 0; i <= U; i++) {
      var u = i / U, row = [];
      for (var j = 0; j <= V; j++) {
        var v = j / V, luff = mix(tack, head, u), leech = mix(clew, head, u);
        leech[0] += .5 * sin(PI * u) * .6;
        var p = mix(luff, leech, v);
        p[2] -= sin(PI * v * .92) * sin(PI * min(1, u * .85 + .1)) * 1.15 * (1 + .06 * sin(t * 2.4 + u * 4)) + .06 * v * v * sin(t * 7 + u * 12);
        row.push(p);
      }
      g.push(row);
    }
    return g;
  }

  /* ---------- sensors and the on-board network ---------- */
  var BUSY = .52, BZ = 1.72;
  var SENS = {
    wind: [.62, 12.75, 0], ais: [-4.75, 2.55, .7], batt: [-2.6, .5, BZ], speed: [2.2, -.62, .1], depth: [-.2, -.68, .1], cabin: [.2, 1.95, .7]
  };
  var GW = [3.35, .72, 1.35];
  var ROUTES = {
    wind: [SENS.wind, [.62, 1.7, 0], [.62, BUSY, BZ], GW],
    ais: [SENS.ais, [-4.6, 1.15, 1.2], [-3.6, BUSY, BZ], GW],
    batt: [SENS.batt, [-2.2, BUSY, BZ], GW],
    speed: [SENS.speed, [2.2, BUSY, BZ], GW],
    depth: [SENS.depth, [-.2, BUSY, BZ], GW],
    cabin: [SENS.cabin, [.2, BUSY, BZ], GW]
  };
  var ORDER = ['wind', 'ais', 'batt', 'depth', 'speed', 'cabin'];

  function star(i) { var a = sin(i * 127.1) * 43758.5, b = sin(i * 311.7) * 12543.3; return [a - Math.floor(a), b - Math.floor(b)]; }

  window.NHhero = function (el) {
    var REDUCE = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var cv = el.querySelector('canvas'), g = cv.getContext('2d'), phone = el.querySelector('.hphone'), W = 0, H = 0, dpr = 1, port = false;
    var back = document.createElement('canvas'), chips = {}, tags = {}, K = 40, CX = 0, CY = 0, lastT = 30, px = 0, tx = 0, drawnT = -9;
    ORDER.forEach(function (k) { chips[k] = el.querySelector('[data-chip="' + k + '"]'); });
    Array.prototype.forEach.call(el.querySelectorAll('[data-tag]'), function (e) { tags[e.getAttribute('data-tag')] = e; });
    var spr = {};
    function sprite(name, col) {
      var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, '#fff'); r.addColorStop(.16, '#fff'); r.addColorStop(.32, 'rgba(' + col + ',.85)'); r.addColorStop(1, 'rgba(' + col + ',0)');
      x.fillStyle = r; x.fillRect(0, 0, 64, 64); spr[name] = c;
    }
    sprite('g', '70,221,154'); sprite('a', '255,190,70'); sprite('b', '110,200,255');
    function glow(n, x, y, r, a) { if (a <= .01) return; g.globalAlpha = a; g.drawImage(spr[n], x - r, y - r, 2 * r, 2 * r); g.globalAlpha = 1; }

    /* ----- static sky and sea, painted once per size ----- */
    function paintBack() {
      back.width = cv.width; back.height = cv.height;
      var b = back.getContext('2d'); b.setTransform(dpr, 0, 0, dpr, 0, 0);
      var hz = CY - K * 2.6, s = b.createLinearGradient(0, 0, 0, hz);
      s.addColorStop(0, 'rgba(4,13,26,0)'); s.addColorStop(.55, '#0b2746'); s.addColorStop(.86, '#1c4f76'); s.addColorStop(1, '#c98a52');
      b.fillStyle = s; b.fillRect(0, 0, W, hz);
      for (var i = 0; i < (port ? 90 : 190); i++) {
        var p = star(i + 1), layer = i % 3;
        b.fillStyle = 'rgba(220,238,255,' + [.35, .6, .95][layer] + ')';
        b.beginPath(); b.arc(p[0] * W, p[1] * hz * .82, [.6, 1, 1.5][layer], 0, 7); b.fill();
      }
      var mx = W * (port ? .84 : .66), my = H * (port ? .14 : .13), mr = port ? 15 : 24, m = b.createRadialGradient(mx, my, 0, mx, my, mr * 6);
      m.addColorStop(0, 'rgba(210,235,255,.5)'); m.addColorStop(.18, 'rgba(160,205,245,.2)'); m.addColorStop(1, 'rgba(120,180,240,0)');
      b.fillStyle = m; b.fillRect(mx - mr * 6, my - mr * 6, mr * 12, mr * 12);
      var d = b.createRadialGradient(mx - mr * .35, my - mr * .35, mr * .1, mx, my, mr);
      d.addColorStop(0, '#fff'); d.addColorStop(1, '#b7d2e8'); b.fillStyle = d; b.beginPath(); b.arc(mx, my, mr, 0, 7); b.fill();
      /* far coast */
      b.fillStyle = '#0b2034'; b.beginPath(); b.moveTo(0, hz);
      for (var x = 0; x <= W; x += W / 24) b.lineTo(x, hz - max(0, sin(x / W * 9 + 1) * 10 + sin(x / W * 23) * 6) * (x < W * .3 || x > W * .72 ? 1.3 : .15));
      b.lineTo(W, hz); b.fill();
      var w = b.createLinearGradient(0, hz, 0, H);
      w.addColorStop(0, '#2c6b92'); w.addColorStop(.12, '#14486f'); w.addColorStop(.55, '#0a2b47'); w.addColorStop(1, 'rgba(5,20,34,0)');
      b.fillStyle = w; b.fillRect(0, hz, W, H - hz);
      /* moon glitter */
      for (i = 0; i < 40; i++) { p = star(i + 500); var yy = hz + p[1] * p[1] * (CY - hz) * 1.3; b.fillStyle = 'rgba(200,230,255,' + (.3 * (1 - p[1])) + ')'; b.fillRect(mx + (p[0] - .5) * (30 + (yy - hz) * 1.3), yy, 6 + p[0] * 16, 1.4); }
    }

    function size() {
      var r = cv.getBoundingClientRect(); if (!r.width) return false;
      var d = min(r.width < 700 ? 1.6 : 1.75, window.devicePixelRatio || 1);
      if (r.width !== W || r.height !== H || d !== dpr) {
        W = r.width; H = r.height; dpr = d; port = W < 700; drawnT = -9;
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        CY = H * (port ? .515 : .77); K = min((CY - H * (port ? .045 : .075)) / 12.9, W / (port ? 14.6 : 25)); CX = W * (port ? .5 : .385);
        paintBack();
      }
      return true;
    }

    /* ----- camera ----- */
    var yaw = 0, cyaw = 1, syaw = 0, pitch = .15, cp = cos(.15), sp = sin(.15), roll = 0, trim = 0, heave = 0;
    function world(p) {
      var x = p[0] * LEN, y = p[1], z = p[2];
      var y1 = y * cos(roll) - z * sin(roll), z1 = y * sin(roll) + z * cos(roll);
      var x2 = x * cos(trim) - y1 * sin(trim), y2 = x * sin(trim) + y1 * cos(trim) + heave;
      return [x2, y2, z1];
    }
    function view(w) { var x = w[0] * cyaw - w[2] * syaw, z = w[0] * syaw + w[2] * cyaw; return [x, w[1] * cp - z * sp, w[1] * sp + z * cp]; }
    function scr(v) { var s = 42 / (42 - v[2]); return [CX + v[0] * s * K, CY - v[1] * s * K, v[2]]; }
    function P(p) { return scr(view(world(p))); }          /* a point of the boat */
    function S(p) { return scr(view(p)); }                 /* a point of the sea */

    function path(pts, close) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); if (close) g.closePath(); }
    function line(pts, w, col) { path(pts); g.lineWidth = w; g.strokeStyle = col; g.stroke(); }
    var LIGHT = [-.35, .65, .68];
    function quads(list, lit, alpha) {
      var out = [];
      list.forEach(function (q) {
        var v = q.p.map(function (p) { return view(world(p)); }), o = view(q.out);
        var a = v[0], b = v[1], c = v[2], d = v[v.length - 1];
        var ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], wx = d[0] - b[0], wy = d[1] - b[1], wz = d[2] - b[2];
        var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, len = Math.hypot(nx, ny, nz) || 1;
        nx /= len; ny /= len; nz /= len;
        if (nx * o[0] + ny * o[1] + nz * o[2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
        if (nz < -.12) return;
        var l = max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]), z = 0;
        v.forEach(function (p) { z += p[2]; });
        out.push({ z: z / v.length, s: v.map(scr), k: (.42 + .66 * l) * lit, c: q.c });
      });
      out.sort(function (a, b) { return a.z - b.z; });
      out.forEach(function (q) { path(q.s, true); var f = rgb(q.c, q.k, alpha); g.fillStyle = f; g.fill(); if (alpha == null) { g.strokeStyle = f; g.lineWidth = .8; g.stroke(); } });
    }

    function sail(grid, c, lit, seams) {
      var V = grid[0].length - 1, U = grid.length - 1, sc = grid.map(function (r) { return r.map(function (p) { return view(world(p)); }); });
      var cells = [];
      for (var i = 0; i < U; i++) for (var j = 0; j < V; j++) {
        var a = sc[i][j], b = sc[i][j + 1], cc = sc[i + 1][j + 1], d = sc[i + 1][j];
        var ux = cc[0] - a[0], uy = cc[1] - a[1], uz = cc[2] - a[2], wx = d[0] - b[0], wy = d[1] - b[1], wz = d[2] - b[2];
        var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, len = Math.hypot(nx, ny, nz) || 1;
        if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        var l = max(0, (nx * -.62 + ny * .3 + nz * .72) / len);
        cells.push({ z: (a[2] + cc[2]) / 2, s: [scr(a), scr(b), scr(cc), scr(d)], k: (.5 + .62 * Math.pow(l, 1.5) + .06 * (i % 2)) * lit * (1.06 - .16 * j / V) });
      }
      cells.sort(function (a, b) { return a.z - b.z; });
      cells.forEach(function (q) { path(q.s, true); g.fillStyle = g.strokeStyle = rgb(c, q.k); g.lineWidth = 1; g.fill(); g.stroke(); });
      var s2 = sc.map(function (r) { return r.map(scr); });
      for (i = seams; i < U; i += seams) line(s2[i], 1, 'rgba(30,55,80,.32)');
      var edge = s2[0].concat(s2.map(function (r) { return r[V]; }), s2.map(function (r) { return r[0]; }).reverse());
      line(edge, 1.3, 'rgba(255,255,255,.55)');
      return s2;
    }

    function spar(a, b, w) { var p = P(a), q = P(b); g.lineCap = 'round'; line([p, q], w * K, '#5d7282'); line([[p[0] - w * K * .12, p[1]], [q[0] - w * K * .12, q[1]]], w * K * .55, '#dbe8ef'); line([[p[0] - w * K * .22, p[1]], [q[0] - w * K * .22, q[1]]], w * K * .14, '#fff'); }

    function strokeIt(w, col) { g.lineWidth = w; g.strokeStyle = col; g.stroke(); }
    /* ----- sea surface: crests in several depths ----- */
    function crests(t, z0, z1, step, front) {
      g.lineCap = 'round';
      for (var z = z0; z < z1; z += step) {
        var near = clamp((z + 22) / 34), sp2 = t * (.7 + near * .9);
        for (var x = -26; x < 28; x += 2.3) {
          var xx = x + ((sp2 * -1.1 + z * 1.7) % 2.3), ph = xx * .9 + z * 1.3 + t * 1.7;
          if (sin(xx * .37 + z * 2.1) < .1) continue;
          if (xx > -6.6 && xx < 6.8 && Math.abs(z) < 2.4) continue;
          var y = .1 * sin(ph), pts = [S([xx - .55, y - .04, z]), S([xx, y + .07, z]), S([xx + .55, y - .04, z])];
          g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); g.quadraticCurveTo(pts[1][0], 2 * pts[1][1] - pts[0][1] / 2 - pts[2][1] / 2, pts[2][0], pts[2][1]); strokeIt(.7 + near * 1.6, 'rgba(150,215,255,' + (.08 + near * (front ? .3 : .22)) * (.6 + .4 * sin(ph)) + ')');
        }
      }
    }

    function underwater(lit, t) {
      /* keel fin, bulb, rudder */
      var keel = [[1.25, -.55, 0], [-.75, -.62, 0], [-.45, -2.45, 0], [.55, -2.45, 0]], rud = [[-3.75, -.25, 0], [-4.45, -.15, 0], [-4.55, -1.75, 0], [-4.1, -1.75, 0]];
      [keel, rud].forEach(function (f) {
        var a = f.map(P), gr = g.createLinearGradient(a[1][0], a[1][1], a[0][0], a[0][1]);
        gr.addColorStop(0, rgb([60, 20, 20], lit)); gr.addColorStop(.7, rgb([150, 52, 42], lit)); gr.addColorStop(1, rgb([226, 110, 88], lit));
        path(a, true); g.fillStyle = gr; g.fill(); line([a[0], a[3]], 2, 'rgba(255,190,160,.6)');
      });
      var b0 = P([-.95, -2.55, 0]), b1 = P([1.15, -2.55, 0]), r = .24 * K;
      g.lineCap = 'round'; line([b0, b1], r * 1.8, rgb([96, 40, 36], lit)); line([[b0[0], b0[1] - r * .4], [b1[0], b1[1] - r * .4]], r * .55, rgb([200, 100, 84], lit));
      quads(HULL.below, lit, .96);
    }

    function deckParts(lit) {
      var deck = DECK.poly.map(P);
      path(deck, true);
      var gr = g.createLinearGradient(P([STERN, 1, 0])[0], 0, P([BOW, 1.4, 0])[0], 0);
      gr.addColorStop(0, rgb(TEAK, lit * .82)); gr.addColorStop(.55, rgb(TEAK, lit)); gr.addColorStop(1, rgb([224, 190, 140], lit));
      g.fillStyle = gr; g.fill();
      for (var z = -1.2; z <= 1.21; z += .4) { var pts = []; for (var x = -4.7; x <= 4.6; x += .5) { var bb = beam(uOf(x)) * .9; if (Math.abs(z) < bb) pts.push(P([x, deckY(x) + .01, z])); } if (pts.length > 1) line(pts, .7, 'rgba(70,40,15,.35)'); }
      /* cockpit well, coamings and wheel */
      var well = [[-4.35, 1.08, 1.02], [-1.6, 1.12, .95], [-1.6, 1.12, -.95], [-4.35, 1.08, -1.02]].map(P);
      path(well, true); g.fillStyle = rgb([70, 56, 46], lit); g.fill(); g.lineWidth = .14 * K; g.strokeStyle = rgb(ROOF, lit); g.stroke();
      quads(ROOFQ, lit);
      /* portholes */
      [-.6, .45, 1.5].forEach(function (x) { var w = [[x, 1.28, 1.035 - (x + 1.3) * .085], [x + .7, 1.28, .975 - (x + 1.3) * .085], [x + .66, 1.5, .94 - (x + 1.3) * .085], [x + .05, 1.5, .995 - (x + 1.3) * .085]].map(P); path(w, true); g.fillStyle = rgb(GLASS, 1); g.fill(); line([w[3], w[2]], 1.2, 'rgba(160,220,255,.8)'); });
      var hatch = [[2.6, 1.34, .4], [3.4, 1.36, .35], [3.4, 1.36, -.35], [2.6, 1.34, -.4]].map(P); path(hatch, true); g.fillStyle = rgb([120, 160, 190], lit); g.fill();
      var ring = []; for (var a = 0; a <= 16; a++) ring.push(P([-3.25, 1.78 + .56 * sin(a / 16 * 2 * PI), .56 * cos(a / 16 * 2 * PI)]));
      line([P([-3.25, 1.1, 0]), P([-3.25, 1.75, 0])], .12 * K, rgb([150, 170, 186], lit));
      for (a = 0; a < 16; a += 4) line([P([-3.25, 1.78, 0]), ring[a]], 1.2, rgb([220, 232, 240], lit));
      line(ring, .08 * K, rgb([225, 236, 244], lit));
    }

    function rails(side, lit) {
      var top = [];
      for (var i = 1; i <= N; i += 2) { var u = min(.995, i / N), a = hullPt(u, sheer(u), side), b = [a[0], a[1] + .58, a[2] * .97]; line([P(a), P(b)], 1.3, rgb([205, 220, 232], lit, .9)); top.push(P(b)); }
      top.push(P([BOW - .05, sheer(1) + .66, 0]));
      line(top, 1.4, rgb([230, 240, 248], lit, .85));
      line(top.map(function (p) { return [p[0], p[1] + .26 * K]; }), .8, rgb([200, 215, 228], lit, .5));
    }

    function sheerLine(side, lit) { var pts = []; for (var i = 0; i <= N; i++) pts.push(P(hullPt(i / N, sheer(i / N), side))); line(pts, .09 * K, rgb([222, 178, 112], lit)); line(pts.map(function (p) { return [p[0], p[1] - 1.5]; }), 1, 'rgba(255,240,210,.7)'); }

    function along(route, p) {
      var L = [], tot = 0, i;
      for (i = 1; i < route.length; i++) { var d = Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]); L.push(d); tot += d; }
      var x = p * tot;
      for (i = 0; i < L.length; i++) { if (x <= L[i] || i === L.length - 1) { var k = L[i] ? x / L[i] : 0; return [lerp(route[i][0], route[i + 1][0], k), lerp(route[i][1], route[i + 1][1], k)]; } x -= L[i]; }
    }

    function network(t) {
      var bus = ramp(t, 2.8, 4);
      /* cut-away window in the topsides: the bus is seen inside the hull */
      var win = [];
      var i; for (i = 0; i <= 12; i++) { var x = -3.9 + i * .66, u = uOf(x); win.push(P(hullPt(u, .78 * sheer(u), 1))); }
      for (i = 12; i >= 0; i--) { x = -3.9 + i * .66; u = uOf(x); win.push(P(hullPt(u, .28, 1))); }
      g.globalAlpha = ramp(t, 2.2, 3.2);
      path(win, true); g.fillStyle = 'rgba(3,16,30,.82)'; g.fill(); g.lineWidth = 1.5; g.setLineDash([6, 4]); g.strokeStyle = 'rgba(255,190,90,.9)'; g.stroke(); g.setLineDash([]);
      g.globalAlpha = 1;
      /* backbone */
      var pts = [], end = lerp(-3.6, GW[0], bus);
      for (i = 0; i <= 14; i++) pts.push(P([lerp(-3.6, end, i / 14), BUSY, BZ]));
      if (bus > 0) {
        g.lineCap = 'round';
        line(pts, .42 * K, 'rgba(70,221,154,.16)'); line(pts, .2 * K, '#0c3a2a'); line(pts, .13 * K, '#35c887');
        line(pts.map(function (p) { return [p[0], p[1] - .035 * K]; }), 1.2, 'rgba(235,255,245,.9)');
      }
      ORDER.forEach(function (k, n) {
        var wake = ramp(t, 1.2 + n * .32, 1.6 + n * .32); if (!wake) return;
        var route = ROUTES[k].map(P), drop = ramp(t, 2.6 + n * .15, 3.5 + n * .15);
        var run = route.slice(0, route.length - 1);
        if (drop > 0) {
          var seg = [run[0]]; for (var j = 1; j <= 10; j++) seg.push(along(run, j / 10 * drop));
          line(seg, .075 * K, 'rgba(8,40,30,.9)'); line(seg, .034 * K + .6, k === 'ais' || k === 'wind' ? '#7fe9c0' : '#46dd9a');
          var tee = run[run.length - 1]; if (drop === 1) { g.fillStyle = '#dbe8ef'; g.fillRect(tee[0] - .1 * K, tee[1] - .13 * K, .2 * K, .26 * K); }
        }
        if (t > 3.6) for (var m = 0; m < 2; m++) {
          var p = ((t - 3.6) * .42 + n * .137 + m * .5) % 1, q = along(route, p);
          glow('g', q[0], q[1], .34 * K + 2, ramp(t, 3.6, 4.2) * sin(PI * clamp(p * 1.08)));
        }
      });
      /* gateway box */
      var gp = P(GW), s = .5 * K, on = ramp(t, 3.6, 4.2);
      if (bus > .9) {
        glow('a', gp[0], gp[1], 1.3 * K, on * (.45 + .15 * sin(t * 5)));
        g.fillStyle = '#6e2f0c'; g.fillRect(gp[0] - s * .75, gp[1] - s * .38, s * 1.5, s * .95);
        var gr = g.createLinearGradient(0, gp[1] - s * .6, 0, gp[1] + s * .4); gr.addColorStop(0, '#ffb066'); gr.addColorStop(1, '#c05a16');
        g.fillStyle = gr; g.fillRect(gp[0] - s * .75, gp[1] - s * .56, s * 1.5, s * .95);
        for (i = 0; i < 3; i++) glow(i === 2 ? 'a' : 'g', gp[0] - s * .38 + i * s * .38, gp[1] - s * .1, s * .28, sin(t * (4 + i * 2) + i) > -.3 ? 1 : .35);
      }
      /* sensors: a lit bead and a pulsing ring */
      ORDER.forEach(function (k, n) {
        var t0 = 1.2 + n * .32, wake = ramp(t, t0, t0 + .35); if (!wake) return;
        var p = P(SENS[k]), r = .26 * K + 3, pulse = ((t - t0) * .65) % 1;
        g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,190,70,' + wake * (1 - pulse) * .9 + ')';
        g.beginPath(); g.ellipse(p[0], p[1], r * (.6 + pulse * 2), r * (.6 + pulse * 2) * .8, 0, 0, 7); g.stroke();
        glow('a', p[0], p[1], r * (1.5 + (1 - wake) * 3), wake);
        var d = g.createRadialGradient(p[0] - 2, p[1] - 2, 0, p[0], p[1], r * .48); d.addColorStop(0, '#fff'); d.addColorStop(.45, '#ffd373'); d.addColorStop(1, '#c77710');
        g.fillStyle = d; g.beginPath(); g.arc(p[0], p[1], r * .46 * wake, 0, 7); g.fill();
      });
    }

    /* Wi-Fi: rings at the gateway, packets along an arc to the phone */
    function wifi(t) {
      var on = ramp(t, 4.1, 4.6); if (!on) return;
      var a = P(GW), host = cv.getBoundingClientRect(), r = phone.getBoundingClientRect();
      var b = port ? [r.left - host.left + r.width / 2, r.top - host.top - 4] : [r.left - host.left - 4, r.top - host.top + r.height * .45];
      var c1 = port ? [a[0] + .6 * K, lerp(a[1], b[1], .55)] : [lerp(a[0], b[0], .45), a[1] + .4 * K], c2 = port ? [b[0], b[1] - 2 * K] : [lerp(a[0], b[0], .55), b[1]];
      function bz(p) { var q = 1 - p; return [q * q * q * a[0] + 3 * q * q * p * c1[0] + 3 * q * p * p * c2[0] + p * p * p * b[0], q * q * q * a[1] + 3 * q * q * p * c1[1] + 3 * q * p * p * c2[1] + p * p * p * b[1]]; }
      var pts = [], reach = ramp(t, 4.2, 5); for (var i = 0; i <= 30; i++) pts.push(bz(i / 30 * reach));
      line(pts, 7, 'rgba(255,190,70,.1)'); g.setLineDash([2, 8]); g.lineDashOffset = -t * 30; line(pts, 2.2, 'rgba(255,214,130,.85)'); g.setLineDash([]);
      for (i = 0; i < 6; i++) { var p = ((t - 4.2) * .55 + i / 6) % 1; if (p <= reach) { var q = bz(p); glow('a', q[0], q[1], .3 * K + 3, on * sin(PI * p)); } }
      for (i = 0; i < 3; i++) { var w = ((t * .9 + i / 3) % 1); g.strokeStyle = 'rgba(255,205,110,' + on * (1 - w) * .9 + ')'; g.lineWidth = 2.4; g.beginPath(); g.arc(a[0], a[1] - .3 * K, (.3 + w * 2.1) * K, -PI * .72, -PI * .2); g.stroke(); }
    }

    function leaders(t) {
      var host = cv.getBoundingClientRect();
      ORDER.forEach(function (k, n) {
        var c = chips[k]; if (!c) return;
        var a = ramp(t, 1.45 + n * .32, 1.95 + n * .32);
        c.style.opacity = a.toFixed(2); c.style.transform = 'translateY(' + ((1 - a) * 14).toFixed(1) + 'px)';
        var r = c.getBoundingClientRect(); if (!r.width || !a) return;
        var p = P(SENS[k]), x0 = r.left - host.left, x1 = r.right - host.left, y0 = r.top - host.top, y1 = r.bottom - host.top;
        var ax = p[0] > x1 ? x1 : p[0] < x0 ? x0 : (x0 + x1) / 2, ay = p[0] > x1 || p[0] < x0 ? (y0 + y1) / 2 : (p[1] < y0 ? y0 : y1);
        g.lineWidth = 1; g.strokeStyle = 'rgba(190,225,250,' + a * .65 + ')';
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(lerp(ax, p[0], .25), ay); g.lineTo(p[0], p[1]); g.stroke();
        g.fillStyle = 'rgba(255,255,255,' + a + ')'; g.beginPath(); g.arc(ax, ay, 2.5, 0, 7); g.fill();
      });
    }

    function values(t) {
      var lg = document.documentElement.lang || 'en';
      function f(v, d) { var s = v.toFixed(d); return lg === 'en' ? s : s.replace('.', ','); }
      var v = { wind: f(14.2 + sin(t * .8) * 1.3 + sin(t * 2.3) * .4, 1) + ' kn', depth: f(8.4 + sin(t * .35) * 1.6, 1) + ' m', speed: f(5.8 + sin(t * .55) * .4, 1) + ' kn', batt: f(13.1 + sin(t * .2) * .06, 2) + ' V', cabin: f(19.3 + sin(t * .12) * .2, 1) + ' °C', ais: '2' };
      ORDER.forEach(function (k) { var e = chips[k] && chips[k].querySelector('[data-v]'); if (e && e.textContent !== v[k]) e.textContent = v[k]; });
    }

    function tag(name, x, y, a) { var e = tags[name]; if (!e) return; e.style.left = x.toFixed(0) + 'px'; e.style.top = y.toFixed(0) + 'px'; e.style.opacity = a.toFixed(2); }

    function draw(t) {
      lastT = t;
      if (!size()) return;
      /* about 30 frames a second are plenty for a swell, and spare the battery */
      if (!REDUCE && t > drawnT && t - drawnT < .031) return;
      drawnT = t;
      px += (tx - px) * .06;
      yaw = .46 + sin(t * .17) * .09 + px * .2; cyaw = cos(yaw); syaw = sin(yaw);
      roll = .035 * sin(t * .9) + .015 * sin(t * 2.1); trim = .016 * sin(t * 1.25 + 1); heave = .07 * sin(t * 1.15);
      var lit = .42 + .58 * ramp(t, .4, 2.6);
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(back, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.lineJoin = 'round';
      crests(t, -24, -2.4, 2.4, false);

      /* reflection: broken strokes of light on the swell */
      var foot = P([.6, 0, 0]);
      g.lineCap = 'round';
      for (var k = 0; k < 26; k++) {
        var f = k / 26, ry = foot[1] + .5 * K + f * (H - foot[1] - .5 * K), wob = sin(k * 1.9 + t * 2.2);
        for (var m = 0; m < 2; m++) {
          var cxr = foot[0] + (m ? 1.5 : -1.3) * K * (1 - f * .3) + wob * (6 + f * 16) + sin(k * 3.7 + m) * K * .5, hw = K * (1.25 - f) * (.7 + .3 * sin(k * 2.3 + m * 4));
          if (hw > 2) line([[cxr - hw, ry], [cxr + hw, ry]], 1.5 + f * 2, m ? 'rgba(255,170,70,' + .24 * lit * (1 - f) + ')' : 'rgba(215,238,255,' + .24 * lit * (1 - f) + ')');
        }
      }

      underwater(lit, t);
      /* the water over the underwater parts */
      var wl = [], wr = [];
      for (var i = 0; i <= N; i++) { wr.push(P(hullPt(i / N, 0, 1))); }
      var tint = g.createLinearGradient(0, CY, 0, CY + 2.9 * K);
      tint.addColorStop(0, 'rgba(40,130,190,.34)'); tint.addColorStop(1, 'rgba(6,30,52,.34)');
      g.fillStyle = tint; path(wr.concat([[wr[N][0] + 3 * K, wr[N][1] + 3.2 * K], [wr[0][0] - 3 * K, wr[0][1] + 3.2 * K]]), true); g.fill();
      /* depth sounder cone */
      var sd = P(SENS.depth), so = ramp(t, 2.4, 3);
      for (i = 0; i < 3; i++) { var w = (t * .55 + i / 3) % 1; g.strokeStyle = 'rgba(120,210,255,' + so * (1 - w) * .75 + ')'; g.lineWidth = 2; g.beginPath(); g.ellipse(sd[0], sd[1] + w * 2.4 * K, (.25 + w * 1.5) * K, (.08 + w * .4) * K, 0, 0, PI); g.stroke(); }

      /* far rail, deck, hull */
      rails(-1, lit);
      deckParts(lit);
      quads(HULL.above, lit);
      sheerLine(1, lit);
      /* moonlit gloss along the topsides */
      var gl = []; for (i = 1; i < N; i++) gl.push(P(hullPt(i / N, sheer(i / N) * .74, 1)));
      line(gl, .16 * K, 'rgba(255,255,255,' + .2 * lit + ')');

      /* standing rigging behind the sails */
      var rig = 'rgba(200,222,240,' + .55 * lit + ')';
      line([P([.62, 12, 0]), P([STERN + .1, 1.1, 0])], 1, rig);
      line([P([.62, 9.3, -1.0]), P([.3, 1.15, -1.62])], 1, rig); line([P([.62, 12, 0]), P([.62, 9.3, -1.0])], 1, rig);
      /* sails */
      sail(mainsail(t), [236, 242, 247], lit, 2);
      spar([.62, 1.2, 0], [.62, 12.35, 0], .2);
      spar([.62, 2.3, 0], [-4.0, 2.22, -1.3], .17);
      sail(jib(t), [255, 160, 52], lit, 2);
      line([P([BOW - .15, 1.45, 0]), P([.72, 11.6, 0])], 1.6, 'rgba(230,240,250,' + .8 * lit + ')');
      line([P([.62, 9.3, -1.0]), P([.62, 9.3, 1.0])], .07 * K, rgb([220, 232, 240], lit));
      line([P([.62, 6.2, -1.3]), P([.62, 6.2, 1.3])], .07 * K, rgb([220, 232, 240], lit));
      line([P([.62, 12, 0]), P([.62, 9.3, 1.0]), P([.45, 6.2, 1.3]), P([.3, 1.15, 1.66])], 1.1, rig);
      line([P([.62, 9.3, 0]), P([.45, 6.2, 1.3])], .8, rig);
      /* masthead: vane and spinning cups */
      var mh = P(SENS.wind), va = sin(t * 1.7) * .25 + sin(t * .6) * .15;
      g.lineCap = 'round'; line([[mh[0] - cos(va) * K * .7, mh[1] - 4 - sin(va) * K * .2], [mh[0] + cos(va) * K * .7, mh[1] - 4 + sin(va) * K * .2]], 2.4, '#ffc04d');
      for (i = 0; i < 3; i++) { var an = t * 6 + i * 2.094; line([[mh[0], mh[1] - .5 * K], [mh[0] + cos(an) * .34 * K, mh[1] - .5 * K + sin(an) * .1 * K]], 1.3, '#dbe8ef'); g.fillStyle = '#fff'; g.beginPath(); g.arc(mh[0] + cos(an) * .34 * K, mh[1] - .5 * K + sin(an) * .1 * K, 2.2, 0, 7); g.fill(); }
      /* stern arch with the AIS antenna */
      line([P([-4.75, 1.1, .7]), P([-4.75, 2.55, .7])], 2, rgb([200, 216, 230], lit));
      rails(1, lit);

      /* bow wave, foam along the waterline, wake */
      var foam = wr.map(function (p, j) { return [p[0], p[1] + sin(j * 1.9 + t * 7) * 1.6]; });
      g.lineCap = 'round'; line(foam, .2 * K, 'rgba(190,232,255,.22)'); line(foam, 1.8, 'rgba(240,252,255,.85)');
      for (i = 0; i < 46; i++) {
        var p = star(i + 900), life = (t * (.55 + p[0] * .4) + p[1]) % 1, side = i % 2 ? 1 : -1;
        var q = i < 24 ? S([BOW - .4 - life * 4.2, .5 * sin(PI * min(1, life * 1.8)) * p[0], side * (.15 + life * (1.6 + p[1]))]) : S([STERN - life * 9, .04, (p[0] - .5) * (1.2 + life * 4.5)]);
        g.fillStyle = 'rgba(225,246,255,' + (1 - life) * .75 + ')'; g.beginPath(); g.arc(q[0], q[1], (1 - life) * (.07 * K) + .6, 0, 7); g.fill();
      }
      crests(t, 2.6, 15, 2.1, true);

      /* wind threads sliding over the sails */
      var wa = ramp(t, .8, 2.2);
      g.lineCap = 'round';
      for (i = 0; i < 7; i++) {
        var yy = 3 + i * 1.4, ph = (t * .16 + i * .29) % 1, pts = [];
        for (var j = 0; j <= 9; j++) { var u = ph * 1.6 - .5 + j * .032; pts.push(S([9 - u * 18, yy + sin(u * 7 + i) * .35 - u * .5, -1.2 + sin(u * PI) * -2 + (i % 3 - 1) * 1.4])); }
        line(pts, i % 2 ? 1.2 : 2, 'rgba(170,222,255,' + wa * .5 * sin(PI * ph) + ')');
      }

      network(t);
      wifi(t);
      leaders(t);
      values(t);
      var a1 = P([-2.9, BUSY, BZ]), a2 = P(GW);
      tag('bus', a1[0], a1[1] + .55 * K, ramp(t, 3.4, 4));
      tag('gw', a2[0] + .35 * K, a2[1] + .55 * K, ramp(t, 3.8, 4.4));
      tag('wifi', port ? a2[0] + 1.6 * K : a2[0] + 3.2 * K, port ? a2[1] + 2.4 * K : a2[1] + .2 * K, ramp(t, 4.4, 5));
      var on = ramp(t, 4.7, 5.6);
      phone.style.setProperty('--on', on.toFixed(3));
    }

    el.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') { var r = el.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width - .5; } });
    el.addEventListener('pointerleave', function () { tx = 0; });
    window.addEventListener('resize', function () { if (REDUCE) draw(lastT); });
    return { still: 30, draw: draw };
  };
})();
