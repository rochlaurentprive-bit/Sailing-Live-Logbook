/* NOROHE home scene: a sailing yacht modelled in 3D and painted on a 2D canvas (no library, no WebGL).
   Every frame is a pure function of the time t, so it can be paused, replayed and frozen. */
(function () {
  'use strict';
  var PI = Math.PI, TAU = 2 * PI, sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min, pow = Math.pow, abs = Math.abs;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ramp(t, a, b) { var p = clamp((t - a) / (b - a)); return p * p * (3 - 2 * p); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function mix(a, b, p) { return [lerp(a[0], b[0], p), lerp(a[1], b[1], p), lerp(a[2], b[2], p)]; }
  function rgba(c, a) { return 'rgba(' + min(255, c[0] | 0) + ',' + min(255, c[1] | 0) + ',' + min(255, c[2] | 0) + ',' + (a == null ? 1 : a) + ')'; }
  function rnd(i) { var a = sin(i * 127.1) * 43758.5; return a - Math.floor(a); }

  /* ---------- the model: a generic modern cruiser, in metres (x to the bow, y up, z to starboard) ----------
     Hull 10.2 m, beam 3.5 m, draught 1.95 m; rig I 12.6, J 3.65, P 12.0, E 4.1 (9/10 fractional sloop). */
  var STERN = -5.1, BOW = 5.1, N = 36, PITCH = .12;          /* the camera looks slightly down */
  var MAST = 1.35, BOOM = 2.9, HEAD = 15.15;               /* mast position, gooseneck height, masthead */
  var TACK = [5.0, 1.52, 0], HOUND = [MAST + .12, 13.75, 0]; /* the forestay: stem fitting to hounds */
  var CLEW = [.72, 2.42, -1.5];                            /* genoa clew: just aft of the mast, sheeted to port */
  function beam(u) { return u < .4 ? 1.5 + .25 * sin(u / .4 * PI / 2) : 1.75 * max(0, 1 - pow((u - .4) / .6, 2.3)); }
  function sheer(u) { return 1.1 + .24 * u * u; }
  function draft(u) { return .07 - .56 * pow(max(0, sin(PI * min(1, u * .86 + .06))), .75) - .1 * pow(u, 6); }
  function uOf(x) { return clamp((x - STERN) / (BOW - STERN)); }
  /* point of the hull at station u, height y, side s: tall slab topsides, firm bilge, plumb stem */
  function hullPt(u, y, s) {
    var h = sheer(u), d = draft(u), f = clamp((h - y) / (h - d));
    var half = beam(u) * pow(max(0, 1 - pow(f, 3.4)), .44) * (1 - .24 * f * pow(u, 4));
    var x = STERN + u * (BOW - STERN) - f * .2 * pow(u, 8) + f * .28 * pow(1 - u, 12);
    return [x, y, s * half];
  }
  function levels(u) { var h = sheer(u), d = draft(u); return [h, h - .08, h * .84, h * .66, h * .5, .34, .23, .1, .01, -.1, d * .4, d * .72, d]; }
  var RAIL = [150, 166, 182], WHITE = [234, 241, 247], STRIPE = [242, 122, 32], NAVY = [24, 56, 94], ANTI = [92, 30, 38], ROOF = [232, 240, 246];
  var COL = [RAIL, WHITE, WHITE, WHITE, WHITE, STRIPE, WHITE, NAVY, ANTI, ANTI, ANTI, ANTI];
  var SPLIT = 8; /* strips below this index are above the water */

  /* mainsail and genoa: rows up the sail (foot to head), columns from luff to leech */
  var SR = 14, SC = 8;
  function mainsail(t) {
    var g = [], i, j;
    for (i = 0; i <= SR; i++) {
      var u = i / SR, row = [];
      var luff = [MAST - .12, BOOM + .12 + u * 11.95, -.02];
      var leech = [lerp(MAST - 4.08, MAST - .42, u) - .5 * pow(sin(PI * u * .93), .9), BOOM + .02 + u * 12.05, lerp(-.82, -.2, u) - .18 * sin(PI * u)];
      for (j = 0; j <= SC; j++) {
        var v = j / SC, p = mix(luff, leech, v);
        p[2] -= sin(PI * pow(v, .78)) * (.58 - .26 * u) * sin(PI * min(1, u * .92 + .08)) * (1 + .03 * sin(t * 1.7 + u * 4)) + .04 * v * v * v * sin(t * 8 - v * 5 + u * 13);
        row.push(p);
      }
      g.push(row);
    }
    return g;
  }
  function genoa(t) {
    var g = [], i, j;
    for (i = 0; i <= SR; i++) {
      var u = i / SR, row = [], luff = mix(TACK, HOUND, .025 + u * .955), leech = mix(CLEW, HOUND, u * .98);
      luff[2] -= .12 * sin(PI * u);                       /* a little sag of the forestay */
      leech[0] += .16 * sin(PI * u); leech[2] -= .2 * sin(PI * u);
      for (j = 0; j <= SC; j++) {
        var v = j / SC, p = mix(luff, leech, v);
        p[2] -= sin(PI * pow(v, .72)) * (.62 - .3 * u) * sin(PI * min(1, u * .86 + .09)) * (1 + .04 * sin(t * 2 + u * 4)) + .04 * v * v * v * sin(t * 9 - v * 6 + u * 11);
        p[1] -= .2 * sin(PI * v) * pow(1 - u, 5);
        row.push(p);
      }
      g.push(row);
    }
    return g;
  }

  /* ---------- sensors and the on-board network ---------- */
  var BUSY = .27;
  function busPt(x) { return [x, BUSY, hullPt(uOf(x), BUSY, 1)[2] + .03]; }
  var SENS = { wind: [MAST, HEAD + .12, 0], ais: [-4.95, 3.9, .95], batt: [-1.9, .62, 1.78], speed: [2.95, -.52, .2], depth: [1.8, -.58, .2], cabin: [.1, 1.82, .78] };
  var GW = [-.55, .66, 1.8];
  var ROUTES = {
    wind: [SENS.wind, [MAST, 1.3, 0], busPt(MAST), GW],
    ais: [SENS.ais, [-4.95, 1.0, 1.5], busPt(-3.9), GW],
    batt: [SENS.batt, busPt(-1.6), GW],
    speed: [SENS.speed, busPt(2.95), GW],
    depth: [SENS.depth, busPt(1.8), GW],
    cabin: [SENS.cabin, busPt(.3), GW]
  };
  var ORDER = ['wind', 'ais', 'batt', 'depth', 'speed', 'cabin'];

  window.NHhero = function (el) {
    var REDUCE = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var cv = el.querySelector('canvas'), g = cv.getContext('2d'), phone = el.querySelector('.hphone');
    var W = 0, H = 0, dpr = 1, port = false, K = 40, CX = 0, CY = 0, HZ = 0, MX = 0, MY = 0, MR = 24;
    var lastT = 30, px = 0, tx = 0, tilt = 0, scroll = 0, drawnT = -9, slow = 0, prev = 0, count = 0, level = 0, lite = false, qual = 1;
    var back = document.createElement('canvas'), shift = '', chips = {}, tags = {}, vals = {};
    var focus = '', points = el.nhPoints = {};
    el.addEventListener('nh:focus', function () { drawnT = -9; if (REDUCE) draw(lastT); });
    ORDER.forEach(function (k) { chips[k] = el.querySelector('[data-chip="' + k + '"]'); });
    Array.prototype.forEach.call(el.querySelectorAll('[data-tag]'), function (e) { tags[e.getAttribute('data-tag')] = e; });

    back.setAttribute('aria-hidden', 'true'); back.style.pointerEvents = 'none';
    cv.parentNode.insertBefore(back, cv);
    var water = document.createElement('canvas'); water.className = 'hsea'; water.setAttribute('aria-hidden', 'true');
    cv.parentNode.insertBefore(water, cv);
    var SEA = window.NHsea, sea = SEA.make(water), wv = SEA.waves(30);
    /* light sprites */
    var spr = {};
    function sprite(name, col, core) {
      var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,' + core + ')'); r.addColorStop(.1, 'rgba(255,255,255,' + core * .85 + ')'); r.addColorStop(.22, 'rgba(' + col + ',.7)'); r.addColorStop(.5, 'rgba(' + col + ',.16)'); r.addColorStop(1, 'rgba(' + col + ',0)');
      x.fillStyle = r; x.fillRect(0, 0, 64, 64); spr[name] = c;
    }
    sprite('g', '60,230,160', 1); sprite('a', '255,184,70', 1); sprite('b', '100,200,255', 1); sprite('w', '210,232,255', 1); sprite('r', '255,60,50', 1); sprite('n', '40,255,150', 1); sprite('soft', '120,190,255', 0);
    function glow(n, x, y, r, a) { if (a <= .01) return; g.globalAlpha = min(1, a); g.drawImage(spr[n], x - r, y - r, 2 * r, 2 * r); g.globalAlpha = 1; }

    /* ----- sky and far sea, painted once per size ----- */
    function paintBack() {
      back.width = cv.width; back.height = cv.height;
      var b = back.getContext('2d'); b.setTransform(dpr, 0, 0, dpr, 0, 0);
      function blob(x, y, rx, ry, col, a) { b.save(); b.translate(x, y); b.scale(1, ry / rx); var r = b.createRadialGradient(0, 0, 0, 0, 0, rx); r.addColorStop(0, 'rgba(' + col + ',' + a + ')'); r.addColorStop(.55, 'rgba(' + col + ',' + a * .4 + ')'); r.addColorStop(1, 'rgba(' + col + ',0)'); b.fillStyle = r; b.fillRect(-rx, -rx, 2 * rx, 2 * rx); b.restore(); }
      var s = b.createLinearGradient(0, 0, 0, HZ);
      s.addColorStop(0, 'rgba(4,11,24,0)'); s.addColorStop(.3, '#06172e'); s.addColorStop(.66, '#0f3157'); s.addColorStop(.88, '#2a5f88'); s.addColorStop(.965, '#6c7d93'); s.addColorStop(1, '#8d8a8c');
      b.fillStyle = s; b.fillRect(0, 0, W, HZ);
      /* faint milky way and stars */
      for (var i = 0; i < 9; i++) blob(W * (.02 + i * .085), HZ * (.55 - i * .055), W * .13, HZ * .09, '130,170,230', .09);
      for (i = 0; i < (port ? 130 : 280); i++) {
        var sx = rnd(i + 1) * W, sy = pow(rnd(i + 301), 1.3) * HZ * .86, l = i % 5;
        b.fillStyle = 'rgba(215,235,255,' + (l ? .25 + .1 * l : .95) + ')'; b.beginPath(); b.arc(sx, sy, l ? .4 + l * .14 : 1.35, 0, TAU); b.fill();
      }
      /* moon, halo and lit clouds */
      blob(MX, MY, MR * 11, MR * 11, '120,175,240', .28); blob(MX, MY, MR * 4, MR * 4, '190,220,255', .5);
      var d = b.createRadialGradient(MX - MR * .35, MY - MR * .35, MR * .1, MX, MY, MR);
      d.addColorStop(0, '#fff'); d.addColorStop(.7, '#e3f0fb'); d.addColorStop(1, '#a9c8e4'); b.fillStyle = d; b.beginPath(); b.arc(MX, MY, MR, 0, TAU); b.fill();
      [[-.3, -.25, .2], [.28, .1, .28], [-.05, .42, .14], [.42, -.38, .12]].forEach(function (c) { b.fillStyle = 'rgba(110,145,185,.22)'; b.beginPath(); b.arc(MX + c[0] * MR, MY + c[1] * MR, c[2] * MR, 0, TAU); b.fill(); });
      [[.02, 1.5, 9, .34], [-4.5, 2.5, 11, .2], [3.8, 3.4, 8, .18], [-12, 1, 9, .12], [-6, 8, 14, .1], [7, 7, 12, .12]].forEach(function (c, n) {
        for (var j = 0; j < 7; j++) { var cx = MX + c[0] * MR + (j - 3) * c[2] * MR * .2 + rnd(n * 9 + j) * MR, cy = MY + c[1] * MR + (rnd(n * 7 + j + 40) - .5) * MR * .8; blob(cx, cy, c[2] * MR * .26, MR * (.2 + .28 * rnd(j + n)), '150,185,230', c[3] * .7); blob(cx, cy - MR * .12, c[2] * MR * .18, MR * .09, '235,245,255', c[3] * .55); }
      });
      /* horizon glow */
      blob(MX - W * .08, HZ, W * .5, HZ * .14, '255,170,90', .55); blob(MX, HZ, W * .16, HZ * .05, '255,225,170', .7);
      /* far coasts, two planes */
      [['#173a58', 1, 3.1], ['#081a2b', 1.75, 8.3]].forEach(function (c, n) {
        b.fillStyle = c[0]; b.beginPath(); b.moveTo(0, HZ + 1);
        for (var x = 0; x <= W; x += 6) { var u = x / W, m = n ? max(0, 1 - u / .26) + max(0, (u - .8) / .2) : max(0, 1 - u / .46) * .8 + max(0, (u - .6) / .4) * .5; b.lineTo(x, HZ + 1 - m * K * c[1] * (.55 + .3 * sin(u * 23 + c[2]) + .15 * sin(u * 71 + n))); }
        b.lineTo(W, HZ + 1); b.fill();
      });
      for (i = 0; i < 6; i++) { var lx = W * (.02 + .1 * rnd(i + 77)); b.fillStyle = 'rgba(255,205,120,.9)'; b.fillRect(lx, HZ - 3 - rnd(i) * 4, 1.5, 1.5); b.fillStyle = 'rgba(255,190,100,.22)'; b.fillRect(lx, HZ + 2, 1.5, 6 + rnd(i + 3) * 9); }
      /* under the sea canvas: the same far haze, then nothing (no seam possible) */
      var w = b.createLinearGradient(0, HZ, 0, H);
      w.addColorStop(0, '#56718c'); w.addColorStop(.05, '#1b4668'); w.addColorStop(.4, '#08243f'); w.addColorStop(.86, 'rgba(3,15,30,0)');
      b.fillStyle = w; b.fillRect(0, HZ, W, H - HZ);
      blob(MX, HZ, W * .4, K * .55, '190,190,200', .35); blob(MX, HZ + 2, W * .12, K * .3, '235,240,250', .5);
    }

    function size() {
      var r = cv.getBoundingClientRect(); if (!r.width) return false;
      var d = min(r.width < 700 ? 1.6 : 1.75, window.devicePixelRatio || 1) * qual;
      if (abs(r.width - W) > .5 || abs(r.height - H) > .5 || d !== dpr) {
        W = r.width; H = r.height; dpr = d; port = W < 700; drawnT = -9;
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        if (port) { CY = H * .49; K = min((CY - H * .058) / 15.9, W / 12.2); CX = W * .47; }
        else { CY = H * .797; K = min((CY - H * .036) / 15.9, W / 22); CX = W * .385; }
        HZ = CY - 44 * (sp / cp) * K; MX = W * (port ? .84 : .655); MY = H * (port ? .115 : .13); MR = port ? 14 : 25;
        paintBack();
      }
      return true;
    }

    /* ----- camera ----- */
    var cyaw = 1, syaw = 0, cp = cos(PITCH), sp = sin(PITCH), roll = 0, trim = 0, heave = 0;
    function world(p) {
      var x = p[0], y = p[1], z = p[2], cr = cos(roll), sr = sin(roll), ct = cos(trim), st = sin(trim);
      var y1 = y * cr - z * sr, z1 = y * sr + z * cr;
      return [x * ct - y1 * st, x * st + y1 * ct + heave, z1];
    }
    function view(w) { var x = w[0] * cyaw - w[2] * syaw, z = w[0] * syaw + w[2] * cyaw; return [x, w[1] * cp - z * sp, w[1] * sp + z * cp]; }
    function scr(v) { var s = 44 / (44 - v[2]); return [CX + v[0] * s * K, CY - v[1] * s * K, v[2]]; }
    function P(p) { return scr(view(world(p))); }          /* a point of the boat */
    function S(p) { return scr(view(p)); }                 /* a point of the sea */
    function V(p) { return view(world(p)); }

    function trace(pts) { g.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); }
    function path(pts, close) { g.beginPath(); trace(pts); if (close) g.closePath(); }
    function line(pts, w, col) { path(pts); g.lineWidth = w; g.strokeStyle = col; g.stroke(); }
    function fill(pts, col) { path(pts, true); g.fillStyle = col; g.fill(); }
    /* gradient running along a list of screen points, one colour per point */
    function grad(pts, cols, vertical) {
      var k = vertical ? 1 : 0, a = pts[0][k], b = pts[pts.length - 1][k];
      if (abs(b - a) < 1) b = a + 1;
      var gr = vertical ? g.createLinearGradient(0, a, 0, b) : g.createLinearGradient(a, 0, b, 0), last = 0;
      for (var i = 0; i < pts.length; i++) { var o = max(last, clamp((pts[i][k] - a) / (b - a))); gr.addColorStop(o, cols[i]); last = o; }
      return gr;
    }
    function norm(a, b, c, d) {
      var ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], wx = d[0] - b[0], wy = d[1] - b[1], wz = d[2] - b[2];
      var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1;
      return [nx / l, ny / l, nz / l];
    }
    /* moon from the upper right, warm horizon from behind, blue bounce from the water */
    var LM = [.3, .66, .69];
    function shade(c, n, lit, gloss) {
      var dif = max(0, n[0] * LM[0] + n[1] * LM[1] + n[2] * LM[2]), up = max(0, n[1]), down = max(0, -n[1]);
      var spec = pow(max(0, n[0] * .17 + n[1] * .42 + n[2] * .89), 22) * (gloss || 0);
      var k = (.27 + .8 * pow(dif, 1.4)) * lit, warm = pow(1 - abs(n[2]), 3) * 70 * lit;
      return [c[0] * k + 8 * up + 6 * down * lit + warm + 110 * spec, c[1] * k + 20 * up + 46 * down * lit + warm * .6 + 115 * spec, c[2] * k + 40 * up + 86 * down * lit + warm * .3 + 125 * spec];
    }
    /* a smooth surface: rows of 3D points; one gradient-filled band between two neighbouring rows */
    function surface(rows, colOf, lit, o) {
      var v = rows.map(function (r) { return r.map(V); }), s = v.map(function (r) { return r.map(scr); });
      var bands = [], j, i, last = rows[0].length - 1;
      for (j = 0; j < v.length - 1; j++) {
        var cols = [], mids = [], z = 0, n0 = v[j].length;
        for (i = 0; i <= last; i = i === last ? last + 1 : min(last, i + (o.every || 1))) {
          var i0 = max(0, i - 1), i1 = min(n0 - 1, i + 1);
          var n = norm(v[j][i0], v[j][i1], v[j + 1][i1], v[j + 1][i0]);
          if (n[2] * o.face < 0) { n = [-n[0], -n[1], -n[2]]; }
          cols.push(rgba(shade(colOf(j, i), n, lit, o.gloss), o.alpha));
          mids.push([(s[j][i][0] + s[j + 1][i][0]) / 2, (s[j][i][1] + s[j + 1][i][1]) / 2]); z += v[j][i][2];
        }
        bands.push({ z: z / cols.length, j: j, pts: s[j].concat(s[j + 1].slice().reverse()), mids: mids, cols: cols });
      }
      if (o.sort) bands.sort(function (a, b) { return a.z - b.z; });
      bands.forEach(function (q) {
        /* a second, half-pixel lower pass closes the hairline between two bands */
        path(q.pts, true); g.fillStyle = grad(q.mids, q.cols, o.vertical);
        if (o.alpha == null) { g.translate(0, .7); g.fill(); g.translate(0, -.7); }
        g.fill();
      });
      return s;
    }

    var hullRows = (function () {
      var rows = [], j, i, n = levels(0).length;
      for (j = 0; j < n; j++) rows.push([]);
      for (i = 0; i <= N; i++) { var u = 1 - pow(1 - i / N, 1.25), lv = levels(u); for (j = 0; j < n; j++) rows[j].push(hullPt(u, lv[j], 1)); }
      return rows;
    })();
    var topRows = hullRows.slice(0, SPLIT + 2), lowRows = hullRows.slice(SPLIT + 1);
    var deckR = hullRows[0], deckL = deckR.map(function (p) { return [p[0], p[1], -p[2]]; });
    function deckY(x) { return sheer(uOf(x)) - .01; }
    /* coachroof: low and streamlined, from the companionway to the foredeck */
    function roofH(u) { return (.5 - .2 * u) * pow(max(0, 1 - pow(u, 3)), .8) + .015; }
    function roofW(u) { return 1.18 - .72 * u * u; }
    var RX0 = -1.6, RLEN = 5.0;
    var roofRows = [[1, 0], [.95, .55], [.82, .9], [.5, 1.04], [0, 1.1], [-.5, 1.04], [-.82, .9], [-.95, .55], [-1, 0]].map(function (q) {
      var rw = [];
      for (var i = 0; i <= 14; i++) { var u = i / 14, x = RX0 + u * RLEN; rw.push([x, deckY(x) + q[1] * roofH(u), q[0] * roofW(u) * (u > .97 ? .5 : 1)]); }
      return rw;
    });

    function twinkle(t) {
      for (var i = 0; i < 26; i++) { var x = rnd(i + 2000) * W, y = rnd(i + 2100) * HZ * .7, a = pow(max(0, sin(t * (.9 + rnd(i) * 1.6) + i * 1.7)), 6); if (a > .05) glow('w', x, y, 3 + 5 * rnd(i + 7), a); }
      var c = (t + 7) % 11.5;
      if (c < .9) {
        var p = c / .9, x0 = W * (.12 + .3 * rnd(Math.floor((t + 7) / 11.5))), y0 = HZ * .08, hx = x0 + p * W * .2, hy = y0 + p * HZ * .24;
        var tl = g.createLinearGradient(hx - W * .07, hy - HZ * .084, hx, hy); tl.addColorStop(0, 'rgba(200,225,255,0)'); tl.addColorStop(1, 'rgba(240,248,255,' + sin(PI * p) + ')');
        g.lineCap = 'round'; line([[hx - W * .07, hy - HZ * .084], [hx, hy]], 1.8, tl); glow('w', hx, hy, 7, sin(PI * p));
      }
    }

    /* ----- below the surface: rays, seabed, sounder, keel, rudder ----- */
    function seabed(t) {
      var sd = P(SENS.depth), base = CY + 3.05 * K, so = ramp(t, 2.4, 3.2), x0 = CX - 6.5 * K, x1 = CX + 6.5 * K;
      function bed(x) { var d = (x - sd[0]) / (2.4 * K); return base - .6 * K * Math.exp(-d * d) + sin(x / K * 2.1) * .08 * K + sin(x / K * 5.3) * .035 * K; }
      var pts = []; for (var x = x0; x <= x1; x += K * .35) pts.push([x, bed(x)]);
      var gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, 'rgba(90,150,170,0)'); gr.addColorStop(.5, 'rgba(120,185,190,' + .2 * so + ')'); gr.addColorStop(1, 'rgba(90,150,170,0)');
      line(pts, 1.4, gr);
      var depth = bed(sd[0]) - sd[1];
      /* the sounder's beam: several faint fans, so that it has no edge */
      var cone = g.createLinearGradient(0, sd[1], 0, sd[1] + depth); cone.addColorStop(0, 'rgba(120,220,255,' + .075 * so + ')'); cone.addColorStop(1, 'rgba(120,220,255,0)');
      for (var q = .45; q <= 1.3; q += .2) fill([sd, [sd[0] + q * K, sd[1] + depth], [sd[0] - q * K, sd[1] + depth]], cone);
      for (var i = 0; i < 3; i++) {
        var w = (t * .6 + i / 3) % 1, rx = (.12 + w * 1.05) * K;
        g.strokeStyle = 'rgba(150,225,255,' + so * (1 - w * .6) * .8 + ')'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(sd[0], sd[1] + w * depth, rx, rx * .26, 0, 0, PI); g.stroke();
        if (w > .8) { var e = []; for (x = sd[0] - 1.4 * K; x <= sd[0] + 1.4 * K; x += K * .2) e.push([x, bed(x) - 1]); line(e, 2.2, 'rgba(160,235,255,' + so * (w - .8) / .2 * .85 + ')'); }
      }
    }
    function bubbles(t) {
      var i;
      for (i = 0; i < (lite ? 10 : 24); i++) {
        var p = (t * (.12 + .12 * rnd(i)) + rnd(i + 40)) % 1, bx = CX + (rnd(i + 60) - .5) * 12 * K + sin(t * 2 + i) * 3, by = CY + 2.6 * K - p * 2.3 * K;
        g.strokeStyle = 'rgba(180,230,255,' + .5 * sin(PI * p) + ')'; g.lineWidth = 1; g.beginPath(); g.arc(bx, by, 1 + 1.6 * rnd(i + 80), 0, TAU); g.stroke();
      }
    }
    function fin(pts, lit) {
      var a = pts.map(P), gr = g.createLinearGradient(a[1][0], a[1][1], a[0][0], a[0][1] + K * .4);
      gr.addColorStop(0, rgba([40 * lit, 16 * lit, 26 * lit])); gr.addColorStop(.55, rgba([104 * lit, 36 * lit, 46 * lit])); gr.addColorStop(1, rgba([172 * lit, 76 * lit, 78 * lit]));
      path(a, true); g.fillStyle = gr; g.fill(); g.lineCap = 'round'; line([a[0], a[a.length - 1]], 1.6, 'rgba(255,200,190,' + .6 * lit + ')');
    }
    function underwater(lit) {
      /* fin keel with an L bulb, spade rudder, saildrive */
      fin([[.95, -.42, .02], [-.35, -.46, .02], [-.28, -1.8, .02], [.38, -1.8, .02]], lit);
      var b0 = P([-.95, -1.86, .02]), b1 = P([.62, -1.86, .02]), r = .17 * K, mx = (b0[0] + b1[0]) / 2, my = (b0[1] + b1[1]) / 2, len = Math.hypot(b1[0] - b0[0], b1[1] - b0[1]) / 2;
      g.save(); g.translate(mx, my); g.rotate(Math.atan2(b1[1] - b0[1], b1[0] - b0[0]));
      var bg = g.createLinearGradient(0, -r, 0, r); bg.addColorStop(0, rgba([206 * lit, 120 * lit, 112 * lit])); bg.addColorStop(.4, rgba([112 * lit, 42 * lit, 48 * lit])); bg.addColorStop(1, rgba([30 * lit, 12 * lit, 22 * lit]));
      g.fillStyle = bg; g.beginPath(); g.ellipse(0, 0, len, r, 0, 0, TAU); g.fill(); g.restore();
      line([P([-2.0, -.32, 0]), P([-2.0, -.72, 0])], .14 * K, rgba([120 * lit, 134 * lit, 150 * lit]));
      line([P([-1.82, -.74, 0]), P([-2.2, -.74, 0])], .13 * K, rgba([150 * lit, 166 * lit, 182 * lit]));
      line([P([-2.24, -.54, 0]), P([-2.24, -.94, 0])], .05 * K, rgba([214 * lit, 170 * lit, 96 * lit]));
      fin([[-3.78, -.3, .02], [-4.32, -.24, .02], [-4.38, -1.5, .02], [-4.08, -1.5, .02]], lit);
      surface(lowRows, function () { return [128, 40, 46]; }, lit, { face: 1, gloss: .3, alpha: .97, every: 4 });
    }

    /* the wide open stern: two quarters, closed by the folded platform */
    function transom(lit) {
      var lv = levels(0), a = [], b = [], i;
      for (i = 0; i <= SPLIT; i++) { a.push(P(hullPt(0, lv[i], 1))); b.push(P(hullPt(0, lv[i], -1))); }
      var face = a.concat(b.slice().reverse());
      var gr = g.createLinearGradient(b[0][0], 0, a[0][0], 0); gr.addColorStop(0, rgba([120 * lit, 142 * lit, 170 * lit])); gr.addColorStop(1, rgba([196 * lit, 212 * lit, 232 * lit]));
      fill(face, gr); line(face.concat([face[0]]), 1.2, 'rgba(230,242,255,' + .8 * lit + ')');
      /* under way the bathing platform is folded up: a panel lying in the transom itself, inside its outline */
      var pa = [], pb = [];
      for (i = 1; i < SPLIT; i++) { pa.push(P(hullPt(0, lv[i], .8))); pb.push(P(hullPt(0, lv[i], -.8))); }
      var panel = pa.concat(pb.slice().reverse());
      if (panel.length > 3) { fill(panel, rgba([214 * lit, 225 * lit, 238 * lit])); line(panel.concat([panel[0]]), 1.2, 'rgba(70,96,128,' + .7 * lit + ')'); }
    }
    /* ----- hull details ----- */
    function hullDetails(lit, t) {
      var i, warm = ramp(t, .5, 1.8);
      /* long rectangular ports in the topsides */
      [[-3.95, -2.75], [-1.75, .15], [.85, 2.35]].forEach(function (w, n) {
        function q(x, k) { var u = uOf(x); return P(hullPt(u, sheer(u) * k, 1.012)); }
        var m = (w[0] + w[1]) / 2, pts = [q(w[0], .57), q(m, .57), q(w[1], .57), q(w[1] + .1, .74), q(m, .74), q(w[0] + .02, .74)];
        fill(pts, '#08182a'); line(pts.concat([pts[0]]), 1, 'rgba(150,190,220,' + .7 * lit + ')');
        line([pts[5], pts[4]], 1, 'rgba(220,240,255,' + .55 * lit + ')');
        if (n === 1) fill(pts, 'rgba(255,184,90,' + .28 * warm + ')');
      });
      /* soft chine running forward from the transom */
      var chine = []; for (i = 0; i <= 14; i++) { var u = i / 14 * .62; chine.push(P(hullPt(u, .46 + .12 * u, 1.015))); }
      line(chine, 1.6, 'rgba(255,255,255,' + .55 * lit + ')'); line(chine.map(function (p) { return [p[0], p[1] + 2]; }), 1.4, 'rgba(30,60,96,' + .3 * lit + ')');
    }

    /* ----- deck, coachroof, cockpit ----- */
    function deck(lit) {
      var ring = deckR.concat(deckL.slice().reverse()).map(P);
      var a = P([STERN, 1.2, 0]), b = P([BOW, 1.4, 0]);
      var gr = g.createLinearGradient(a[0], 0, b[0], 0);
      gr.addColorStop(0, rgba([128 * lit, 144 * lit, 164 * lit])); gr.addColorStop(.6, rgba([184 * lit, 198 * lit, 214 * lit])); gr.addColorStop(1, rgba([214 * lit, 228 * lit, 242 * lit]));
      fill(ring, gr);
      line(deckR.map(function (p) { return P([p[0], p[1] + .01, p[2] * .9]); }), 1.2, 'rgba(255,255,255,' + .4 * lit + ')');
      line(deckL.map(P), .07 * K, rgba([150 * lit, 166 * lit, 184 * lit]));
      /* genoa tracks and cars */
      [1, -1].forEach(function (s) { line([P([-.4, deckY(-.4) + .02, s * 1.38]), P([1.0, deckY(1) + .02, s * 1.3])], .07 * K, rgba([50 * lit, 62 * lit, 78 * lit])); });
      /* wide cockpit: synthetic teak sole, coamings, benches */
      var well = [[-4.9, 1.14, 1.3], [-1.75, 1.14, 1.18], [-1.75, 1.14, -1.18], [-4.9, 1.14, -1.3]].map(P);
      fill(well, rgba([116 * lit, 86 * lit, 62 * lit])); line(well.concat([well[0]]), .12 * K, rgba([220 * lit, 232 * lit, 242 * lit]));
      for (var z = -.9; z <= .91; z += .3) line([P([-4.8, 1.15, z]), P([-1.85, 1.15, z * .92])], .7, 'rgba(40,24,12,.6)');
      [1, -1].forEach(function (s) { line([P([-4.25, 1.42, s * 1.36]), P([-1.8, 1.42, s * 1.22])], .2 * K, rgba([230 * lit, 240 * lit, 248 * lit])); });
    }
    function coachroof(lit, t) {
      surface(roofRows, function () { return ROOF; }, lit * 1.04, { face: 1, gloss: .55, sort: true, every: 2 });
      var warm = ramp(t, .5, 1.8) * (.94 + .06 * sin(t * 3.1));
      function side(x, k) { var u = (x - RX0) / RLEN; return P([x, deckY(x) + roofH(u) * k, roofW(u) * (1.02 - (k > .6 ? .09 : .01))]); }
      /* one long dark window on each side of the house, lit from inside */
      var lo = [], hi = [], i; for (i = 0; i <= 8; i++) { var x = -1.25 + i * .46; lo.push(side(x, .3)); hi.push(side(x - .06, .3 + .5 * sin(PI * clamp(.12 + i / 10)))); }
      var win = lo.concat(hi.reverse());
      glow('a', lo[4][0], lo[4][1], 1.1 * K, warm * .42);
      var gr = g.createLinearGradient(0, hi[4][1], 0, lo[4][1]); gr.addColorStop(0, '#0b2238'); gr.addColorStop(1, rgba([255, 172, 70], .85 * warm));
      fill(win, '#0b2238'); fill(win, gr); line(win.concat([win[0]]), 1.3, 'rgba(30,50,74,.95)'); line(hi, 1, 'rgba(230,245,255,.6)');
      [[1.55, .4], [3.55, .26]].forEach(function (h) {
        var y = deckY(h[0]) + roofH((h[0] - RX0) / RLEN) * 1.12 + .02;
        var q = [[h[0] - .26, y, h[1] * .8], [h[0] + .26, y - .03, h[1] * .75], [h[0] + .26, y - .03, -h[1] * .75], [h[0] - .26, y, -h[1] * .8]].map(P);
        fill(q, rgba([66 * lit, 112 * lit, 152 * lit])); line(q.concat([q[0]]), 1.1, 'rgba(230,245,255,.75)');
      });
    }
    /* navy canvas on three stainless hoops over the companionway: soft windscreen forward, side windows, open aft */
    function sprayhood(lit) {
      var K0 = 14, yr = deckY(-1.6) + roofH(0), i, r;
      function arc(x, h, hw, foot) { var a = [], i; for (i = 0; i <= K0; i++) { var an = i / K0 * PI, yb = deckY(x) + foot; a.push([x, yb + (yr + h - yb) * pow(sin(an), .42), cos(an) * hw * (1 - .05 * pow(sin(an), 2))]); } return a; }
      var front = []; for (i = 0; i <= K0; i++) { var an = i / K0 * PI, x = -.38 - .3 * pow(1 - sin(an), 2), u = (x + 1.6) / 5; front.push([x, deckY(x) + roofH(u) * (.55 + .5 * sin(an)), cos(an) * roofW(u) * .99]); }
      var rows = [front, arc(-1.05, .5, 1.08, .2), arc(-1.55, .62, 1.16, .24), arc(-2.02, .56, 1.18, .34)], faces = [];
      for (r = 0; r < 3; r++) for (i = 0; i < K0; i++) {
        var q = [rows[r][i], rows[r + 1][i], rows[r + 1][i + 1], rows[r][i + 1]], v = q.map(V), n = norm(v[0], v[1], v[2], v[3]);
        if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
        faces.push({ z: (v[0][2] + v[1][2] + v[2][2] + v[3][2]) / 4, pts: v.map(scr), n: n, glass: (r === 0 && i >= 3 && i < K0 - 3) || (r === 1 && (i === 2 || i === K0 - 3)) });
      }
      faces.sort(function (a, b) { return a.z - b.z; });
      faces.forEach(function (f) {
        if (f.glass) { fill(f.pts, 'rgba(150,200,232,' + .5 * lit + ')'); line([f.pts[0], f.pts[1]], .8, 'rgba(226,242,255,' + .55 * lit + ')'); return; }
        var col = rgba(shade([40, 70, 118], f.n, lit * 1.3, .4)); fill(f.pts, col); line(f.pts.concat([f.pts[0]]), .7, col);
      });
      line(rows[1].map(P), .8, 'rgba(130,166,214,' + .8 * lit + ')'); line(rows[2].map(P), .8, 'rgba(130,166,214,' + .6 * lit + ')');
      /* the aft hoop doubles as a grab rail, on two short stainless legs a side */
      var inox = rgba([214 * lit, 228 * lit, 240 * lit]);
      line(rows[3].map(P), max(1.4, .05 * K), inox);
      [0, K0].forEach(function (k) { line([rows[3][k], rows[2][k], rows[1][k]].map(P), max(1, .032 * K), inox); });
    }
    /* twin wheels on their pedestals, cockpit table */
    function cockpit(lit) {
      [-1, 1].forEach(function (s) {
        var c = [-3.95, 2.02, s * .82], ring = [], a;
        for (a = 0; a <= 24; a++) ring.push(P([c[0] + .06 * sin(a / 24 * TAU), c[1] + .52 * sin(a / 24 * TAU), c[2] + .52 * cos(a / 24 * TAU)]));
        line([P([-3.86, 1.15, s * .82]), P(c)], .17 * K, rgba([188 * lit, 204 * lit, 220 * lit]));
        for (a = 0; a < 24; a += 4) line([P(c), ring[a]], 1, rgba([215 * lit, 230 * lit, 242 * lit]));
        line(ring, .07 * K, rgba([74 * lit, 86 * lit, 104 * lit])); line(ring, .025 * K, rgba([244 * lit, 250 * lit, 255 * lit]));
        var bn = P([-3.8, 2.15, s * .82]); glow('g', bn[0], bn[1], .16 * K, .7);
      });
      var tb = [[-3.3, 1.72, .2], [-2.35, 1.72, .2], [-2.35, 1.72, -.2], [-3.3, 1.72, -.2]].map(P);
      line([P([-2.8, 1.15, 0]), P([-2.8, 1.72, 0])], .1 * K, rgba([180 * lit, 196 * lit, 212 * lit]));
      fill(tb, rgba([164 * lit, 122 * lit, 84 * lit])); line(tb.concat([tb[0]]), 1.2, rgba([232 * lit, 240 * lit, 250 * lit]));
      /* no winches drawn: at this size they read wrong, the owner asked to leave them out */
    }
    /* stanchions and two lifelines, pulpit, pushpit */
    function rails(side, lit) {
      var top = [], mid = [];
      for (var i = 4; i < N - 2; i += 4) { var u = i / N, a = hullPt(u, sheer(u), side), b = [a[0], a[1] + .62, a[2] * .97]; line([P(a), P(b)], 1.2, rgba([205 * lit, 220 * lit, 234 * lit])); top.push(P(b)); mid.push(P([a[0], a[1] + .32, a[2] * .985])); }
      var bu = .9, bq = hullPt(bu, sheer(bu), side), tip = [BOW + .02, sheer(1) + .7, side * .12], low = [BOW - .02, sheer(1) + .36, side * .1];
      top.push(P(tip)); mid.push(P(low));
      line(top, 1.1, 'rgba(236,246,255,' + .8 * lit + ')'); line(mid, .7, 'rgba(190,215,235,' + .6 * lit + ')');
      line([P([bq[0], bq[1], bq[2]]), P([bq[0], bq[1] + .68, bq[2] * .97]), P(tip), P([BOW - .05, sheer(1), side * .06])], 2, rgba([226 * lit, 238 * lit, 250 * lit]));
      var q = hullPt(.02, sheer(0), side), c = [q[0] + .1, q[1] + .72, q[2] * .96], e = [q[0] + 1.05, q[1] + .72, side * (beam(.11) - .04)];
      line([P([q[0] + .1, q[1], q[2] * .96]), P(c), P(e), P([e[0], q[1], e[2]])], 2, rgba([226 * lit, 238 * lit, 250 * lit]));
    }
    /* stern arch with a solar panel and the AIS antenna, a plain pennant */
    function arch(lit, t) {
      var steel = rgba([218 * lit, 232 * lit, 246 * lit]);
      [-1, 1].forEach(function (s) { line([P([-4.55, 1.12, s * 1.45]), P([-4.95, 3.0, s * 1.2])], .09 * K, steel); line([P([-4.05, 1.12, s * 1.45]), P([-4.95, 2.45, s * 1.28])], .05 * K, steel); });
      var pv = [[-5.45, 3.0, 1.25], [-4.45, 3.1, 1.25], [-4.45, 3.1, -1.25], [-5.45, 3.0, -1.25]].map(P);
      fill(pv, rgba([22 * lit, 52 * lit, 104 * lit])); line(pv.concat([pv[0]]), 1.6, steel);
      for (var i = 1; i < 4; i++) line([P([-5.45, 3.0, 1.25 - i * .625]), P([-4.45, 3.1, 1.25 - i * .625])], .8, 'rgba(150,200,255,.55)');
      line([P([-4.95, 3.02, 1.25]), P([-4.95, 3.1, -1.25])], .8, 'rgba(150,200,255,.55)');
      line([P([-4.95, 3.05, .95]), P(SENS.ais)], 1.8, steel);
      var f0 = P([-5.05, 2.3, -1.3]), f1 = P([-5.05, 1.1, -1.3]); line([f1, f0], 1.5, steel);
      var fl = [f0]; for (i = 1; i <= 5; i++) fl.push([f0[0] - i * .13 * K, f0[1] + i * .035 * K + sin(t * 7 - i) * i * .018 * K]);
      for (i = 5; i >= 0; i--) fl.push([fl[i][0], fl[i][1] + .32 * K * (1 - i * .07)]);
      fill(fl, rgba([242 * lit, 122 * lit, 34 * lit]));
    }
    function bowGear(lit) {
      var y = sheer(1);
      line([P([4.6, y + .04, .06]), P([BOW + .28, y + .02, .05])], .12 * K, rgba([170 * lit, 186 * lit, 202 * lit]));
      line([P([BOW + .3, y, .05]), P([BOW + .12, y - .42, .05]), P([BOW + .34, y - .34, .22])], .07 * K, rgba([196 * lit, 208 * lit, 222 * lit]));
      line([P([BOW + .12, y - .42, .05]), P([BOW + .34, y - .34, -.12])], .07 * K, rgba([150 * lit, 164 * lit, 180 * lit]));
    }

    /* ----- sails ----- */
    function sail(grid, lit, t, main) {
      var v = grid.map(function (r) { return r.map(V); }), s = v.map(function (r) { return r.map(scr); });
      var outline = s[0].concat(s.map(function (r) { return r[SC]; }), s.slice().reverse().map(function (r) { return r[0]; }), []);
      outline = s[0].concat(s.map(function (r) { return r[SC]; }), s[SR].slice().reverse(), s.map(function (r) { return r[0]; }).reverse());
      var j, i;
      /* a point of the sail surface, u from foot to head and w from luff to leech */
      function at(u, w) {
        var y = clamp(u) * SR, x = clamp(w) * SC, i0 = min(SR - 1, y | 0), j0 = min(SC - 1, x | 0), a = y - i0, b = x - j0;
        return [lerp(lerp(s[i0][j0][0], s[i0][j0 + 1][0], b), lerp(s[i0 + 1][j0][0], s[i0 + 1][j0 + 1][0], b), a), lerp(lerp(s[i0][j0][1], s[i0][j0 + 1][1], b), lerp(s[i0 + 1][j0][1], s[i0 + 1][j0 + 1][1], b), a)];
      }
      function curve(u0, w0, u1, w1) { var c = []; for (var k = 0; k <= 8; k++) c.push(at(lerp(u0, u1, k / 8), lerp(w0, w1, k / 8))); return c; }
      for (j = 0; j < SC; j++) {
        var colr = [], mids = [];
        for (i = 0; i <= SR; i += 2) {
          var i0 = max(0, min(i, SR - 1) - (i ? 1 : 0)), i1 = min(SR - 1, i0 + 2);
          var n = norm(v[i0][j], v[i0][j + 1], v[i1][j + 1], v[i1][j]); if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
          var l = clamp(n[0] * .75 + n[1] * .2 + n[2] * .48), u = i / SR;
          var k = (.68 + .42 * pow(l, 1.4)) * lit * (main ? 1.02 - .08 * u : 1.1 - .1 * u) * (main ? .9 + .1 * j / SC : 1.02 - .1 * j / SC);
          /* the moon shines through the cloth towards the leech */
          var th = pow(clamp(1 - abs(u - .66) * 1.8), 2) * clamp((j + .5) / SC * 1.5 - .35) * 34 * lit;
          colr.push(rgba([226 * k + th * .7, 234 * k + th * .85 + 6, 242 * k + th + 14]));
          mids.push([(s[i][j][0] + s[i][j + 1][0]) / 2, (s[i][j][1] + s[i][j + 1][1]) / 2]);
        }
        /* each band runs on to the leech, so that the next one covers its edge: no hairline, no stroke */
        path(s.map(function (r) { return r[j]; }).concat(s.map(function (r) { return r[min(SC, j + 2)]; }).reverse()), true);
        g.fillStyle = grad(mids, colr, true); g.fill();
      }
      /* tri-radial cut: two fans from the tack and the clew meet on a centre seam (chevrons), the upper cloths run down from the head
         to the top of those fans, then three black draft stripes */
      var seam = 'rgba(60,80,112,.34)';
      [.04, .085, .135, .19, .25, .31].forEach(function (e) { line(curve(0, 0, e, .5), .8, seam); line(curve(0, 1, e, .5), .8, seam); });
      line(curve(0, 0, .37, .5), .9, seam); line(curve(0, 1, .37, .5), .9, seam);
      line(curve(0, .5, .37, .5), .9, seam);
      /* upper two thirds: radial cloths running down from the head, in tiers joined by curved double seams; each tier down
         has more, narrower cloths; every other cloth catches the light a little differently */
      var tiers = main ? [[0, .41, 14], [.41, .6, 11], [.6, .76, 8], [.76, .89, 5]] : [[0, .53, 13], [.53, .74, 9], [.74, .89, 5]];
      /* the camber of the cloth: a section of the sail hollows away from us, deepest about 40 % aft of the luff; seen from below it
         sags, in proportion to the width of the sail at that height. Seams, battens and stripes all follow this one curve. */
      function joint(u, w) { return u - .027 * (1 - .72 * u) * sin(PI * pow(clamp(w), .75)); }
      function camber(u0, u1) { var c = []; for (var k = 0; k <= 18; k++) c.push(at(joint(lerp(u0, u1, k / 18), k / 18), k / 18)); return c; }
      /* soft light on the forward part of the hollow, soft shade towards the leech */
      for (var z = 0; z < 16; z++) {
        var wa = z / 16, lum = sin(2 * PI * pow(wa + 1 / 32, .75));
        fill(curve(0, wa, 1, wa).concat(curve(1, wa + 1 / 16, 0, wa + 1 / 16)), lum > 0 ? 'rgba(255,255,255,' + .13 * lum * lit + ')' : 'rgba(30,48,80,' + -.15 * lum + ')');
      }
      function cloth(w, ua, ub) {
        var c = [], lo = ua ? joint(ua, w) : .74 * min(w, 1 - w), hi = joint(ub, w);
        for (var k = 0; k <= 7; k++) { var f = k / 7; c.push(at(lerp(lo, hi, f), w + .045 * (w - .5) * sin(PI * f))); }
        return c;
      }
      tiers.forEach(function (tr) {
        for (var q = 0; q < tr[2]; q++) {
          if (q % 2) fill(cloth(q / tr[2], tr[0], tr[1]).concat(cloth((q + 1) / tr[2], tr[0], tr[1]).reverse()), 'rgba(255,255,255,' + .11 * lit + ')');
          if (q) line(cloth(q / tr[2], tr[0], tr[1]), .8, seam);
        }
      });
      tiers.slice(1).concat([[.89]]).forEach(function (tr) {
        [0, .009].forEach(function (d) { var c = []; for (var k = 0; k <= 18; k++) c.push(at(joint(tr[0] + d, k / 18), k / 18)); line(c, .8, seam); });
      });
      /* head patch: two nested curved layers */
      [[.89, .025, .2], [.945, .02, .26]].forEach(function (h) {
        var c = []; for (var k = 0; k <= 10; k++) c.push(at(h[0] - h[1] * sin(PI * k / 10), k / 10));
        fill(c.concat([at(1, 1), at(1, 0)]), 'rgba(110,132,168,' + h[2] * lit + ')'); line(c, .8, seam);
      });
      /* black draft stripes on the genoa only, following the hollow */
      if (!main) [.3, .53, .74].forEach(function (u) { line(camber(u, u), max(1, .045 * K), 'rgba(14,24,42,.82)'); });
      if (main) {
        /* full-batten mainsail: five battens with their pockets, each from luff to leech */
        [.14, .32, .5, .68, .85].forEach(function (u) {
          var b = camber(u, u + .022), pw = max(3.2, .12 * K);
          line(b, pw, 'rgba(128,146,176,' + .75 * lit + ')'); line(b, pw * .55, rgba([238 * lit, 244 * lit, 251 * lit]));
          [b[0], b[b.length - 1]].forEach(function (p) { g.fillStyle = 'rgba(105,124,156,.9)'; g.beginPath(); g.arc(p[0], p[1], pw * .55, 0, TAU); g.fill(); });
        });
      }
      line(outline.concat([outline[0]]), 1, 'rgba(255,255,255,' + .5 * lit + ')');
      var leech = s.map(function (r) { return r[SC]; }), foot = s[0];
      if (main) line(leech, 1.4, 'rgba(120,140,170,' + .8 * lit + ')');
      else {
        /* sacrificial sun strip of a furling genoa, along leech and foot */
        var strip = leech.map(function (p, k) { return at(k / SR, .9); });
        fill(leech.concat(strip.reverse()), rgba([236 * lit, 118 * lit, 34 * lit]));
        fill(foot.concat(curve(.035, 1, .035, 0)), rgba([220 * lit, 108 * lit, 32 * lit]));
      }
      /* reinforced corners */
      var corners = main ? [[0, 0], [0, 1], [1, 0]] : [[0, 0], [0, 1], [1, 0]];
      corners.forEach(function (c) { var du = c[0] ? -.07 : .06, dw = c[1] ? -.2 : .18; fill([at(c[0], c[1]), at(c[0] + du, c[1]), at(c[0] + du * .4, c[1] + dw * .5), at(c[0], c[1] + dw)], 'rgba(120,142,176,' + .42 * lit + ')'); var q = at(c[0] + du * .14, c[1] + dw * .12); g.strokeStyle = rgba([230 * lit, 240 * lit, 250 * lit]); g.lineWidth = 1.2; g.beginPath(); g.arc(q[0], q[1], max(1.6, .055 * K), 0, TAU); g.stroke(); });
      /* telltales: leech of the main, luff of the genoa */
      (main ? [[.45, 1], [.72, 1]] : [[.3, .14], [.56, .14]]).forEach(function (c, n) {
        var p = at(c[0], c[1]), pts = [p];
        for (var q = 1; q <= 5; q++) pts.push([p[0] - q * K * .08, p[1] + q * K * .018 + sin(t * 9 - q * 1.3 + n) * q * K * .012]);
        g.lineCap = 'round'; line(pts, 1.2, main ? 'rgba(235,80,60,.95)' : n % 2 ? 'rgba(30,190,120,.95)' : 'rgba(235,70,60,.95)');
      });
      return at;
    }
    /* headsail furler at the stem, at its real size on a ten-metre boat: a small drum (about 16 cm across, 12 cm tall)
       a hand's breadth above the stem fitting, two thin flanges, the furling line leading aft, and the slim foil up the forestay */
    function furler(lit) {
      var x = TACK[0] + .02, y0 = sheer(1), dir = [HOUND[0] - TACK[0], HOUND[1] - TACK[1]], n = Math.sqrt(dir[0] * dir[0] + dir[1] * dir[1]);
      function on(d) { return P([x + dir[0] / n * d, y0 + .02 + dir[1] / n * d, 0]); }   /* a point up the stay, d metres above the stem fitting */
      var lo = on(.14), hi = on(.27), r = .08 * K, e = .4;
      g.lineCap = 'butt';
      line([on(0), lo], max(1.2, .035 * K), rgba([214 * lit, 228 * lit, 242 * lit]));                 /* toggle and link plates */
      line([lo, hi], r * 2, rgba([34 * lit, 44 * lit, 60 * lit]));                                       /* the drum, dark with its line */
      [lo, hi].forEach(function (d) {                                                                    /* flanges */
        g.fillStyle = rgba([232 * lit, 242 * lit, 252 * lit]); g.beginPath(); g.ellipse(d[0], d[1], r * 1.25, r * 1.25 * e, 0, 0, TAU); g.fill();
      });
      line([hi, on(.75)], max(1.4, .045 * K), rgba([206 * lit, 220 * lit, 236 * lit]));                  /* foot of the foil */
      var a = P([x - .9, y0 + .2, .5]);                                                                  /* furling line to the first stanchion */
      line([[lo[0] - r, (lo[1] + hi[1]) / 2], a], 1, rgba([236 * lit, 140 * lit, 60 * lit], .85));
      g.lineCap = 'round';
    }
    function spar(a, b, w, lit) { var p = P(a), q = P(b), o = w * K; g.lineCap = 'round'; line([p, q], o, rgba([96 * lit, 114 * lit, 134 * lit])); line([[p[0] + o * .1, p[1] - o * .05], [q[0] + o * .1, q[1] - o * .05]], o * .58, rgba([206 * lit, 222 * lit, 236 * lit])); line([[p[0] + o * .22, p[1] - o * .12], [q[0] + o * .22, q[1] - o * .12]], o * .18, rgba([255, 255, 255], lit)); }

    /* standing rigging of one side: cap shroud over two swept spreaders, lower shroud */
    var SP1 = 6.1, SP2 = 10.0;
    function shrouds(side, lit, col) {
      var chain = [MAST - .5, deckY(MAST - .5), side * 1.66], t1 = [MAST - .55, SP1 + .06, side * 1.3], t2 = [MAST - .45, SP2 + .04, side * .98];
      var steel = rgba([224 * lit, 236 * lit, 248 * lit]);
      [[SP1, t1], [SP2, t2]].forEach(function (q) { var a = P([MAST, q[0], 0]), b = P(q[1]); g.lineCap = 'round'; line([a, b], .16 * K, 'rgba(30,48,70,.85)'); line([a, b], .09 * K, steel); g.fillStyle = steel; g.beginPath(); g.arc(b[0], b[1], max(1.6, .07 * K), 0, TAU); g.fill(); });
      line([P(chain), P(t1), P(t2), P(HOUND)], 1.2, col); line([P([chain[0] + .12, chain[1], side * 1.56]), P([MAST, SP1 - .06, side * .04])], 1, col);
      line([P([chain[0] - .06, chain[1], side * 1.62]), P([MAST, SP2 - .06, side * .03])], .6, col);
    }
    /* winter in harbour (js/noel.js): warm lamps up the forestay to the masthead and down the backstay, and a little snow */
    function garland(t) {
      var mast = [MAST, HEAD - .05, 0], run = [[TACK, HOUND, 15], [HOUND, mast, 2], [mast, [-3.9, 4.6, 0], 14], [[-3.9, 4.6, 0], [-5.0, 1.45, -1.3], 4]], n = 0, r = max(4.5, .2 * K), on = ramp(t, .6, 2);
      run.forEach(function (s) {
        for (var i = 1; i <= s[2]; i++, n++) {
          var p = P(mix(s[0], s[1], (i - .5) / s[2])), a = on * (REDUCE ? .92 : .74 + .26 * sin(t * 1.25 + n * 2.3));
          glow('a', p[0], p[1], r * 1.5, a);
          g.fillStyle = 'rgba(255,236,190,' + a.toFixed(2) + ')'; g.beginPath(); g.arc(p[0], p[1], max(1.1, .035 * K), 0, TAU); g.fill();
        }
      });
    }
    function snow(t) {
      var n = lite || port ? 26 : 48;
      for (var i = 0; i < n; i++) {
        var fall = (rnd(i + 3100) + t * (.022 + .022 * rnd(i + 3200))) % 1, x = rnd(i + 3000) * W + sin(t * .7 + i) * 12;
        g.fillStyle = 'rgba(240,248,255,' + (sin(PI * fall) * (.35 + .4 * rnd(i + 3300))).toFixed(2) + ')';
        g.beginPath(); g.arc(x, fall * H, .7 + 1.5 * rnd(i + 3400), 0, TAU); g.fill();
      }
    }
    function rig(t, lit) {
      var wire = 'rgba(214,232,250,' + .72 * lit + ')', far = 'rgba(180,205,232,' + .5 * lit + ')', i;
      var sb = [-3.9, 4.6, 0];
      line([P([MAST - .05, HEAD - .05, 0]), P(sb), P([-5.0, 1.15, -1.3])], 1, far);      /* backstay, split low down */
      shrouds(-1, lit, far);
      /* genoa: forward of the mast, its luff on the forestay */
      sail(genoa(t), lit, t, false);
      var fs0 = P([TACK[0] + .02, TACK[1] - .12, 0]), fs1 = P(HOUND);
      line([fs0, P(mix(TACK, HOUND, .5).map(function (c, k) { return k === 2 ? -.12 : c; })), fs1], max(2, .07 * K), 'rgba(196,212,230,' + .95 * lit + ')');
      /* sheet: clew, car on the port track, then aft to the cockpit coaming */
      line([P(CLEW), P([.15, deckY(.15) + .06, -1.36]), P([-3.2, 1.44, -1.3])], 1.5, rgba([236 * lit, 140 * lit, 60 * lit]));
      /* mainsail abaft the mast, then the spars */
      sail(mainsail(t), lit, t, true);
      var end = [MAST - 4.22, BOOM - .08, -.85], goose = [MAST - .08, BOOM, 0];
      spar([MAST, deckY(MAST) + .36, 0], [MAST, HEAD, 0], .24, lit);
      spar(goose, end, .2, lit);
      /* lazy bag along the boom, and the lazy jacks */
      function onBoom(k, up) { var p = mix(goose, end, k); p[1] += up; p[2] += .1; return p; }
      var bag = [onBoom(.03, .06), onBoom(.3, .02), onBoom(.62, .02), onBoom(.97, .02), onBoom(.95, .3), onBoom(.62, .4), onBoom(.3, .48), onBoom(.05, .56)].map(P);
      fill(bag, rgba([230 * lit, 112 * lit, 30 * lit])); line(bag.slice(4), 1.4, 'rgba(255,205,150,' + .9 * lit + ')'); line([P(onBoom(.04, .22)), P(onBoom(.94, .13))], 1, 'rgba(90,40,10,.55)');
      [[.3, .46], [.62, .38], [.9, .3]].forEach(function (b) { line([P([MAST - .1, 9.3, .06]), P([MAST - 1.1, 6.0, -.12]), P(onBoom(b[0], b[1]))], .7, 'rgba(220,236,252,' + .5 * lit + ')'); });
      /* rigid vang and mainsheet down to the coachroof */
      line([P([MAST - .1, 1.95, 0]), P(onBoom(.27, -.08))], .09 * K, rgba([188 * lit, 204 * lit, 220 * lit]));
      var sh = onBoom(.93, -.1), foot = [-2.25, 1.2, 0];   /* from the boom end to the cockpit sole, clear of the sprayhood */
      line([P(sh), P([foot[0], foot[1], .22])], 1.2, rgba([236 * lit, 240 * lit, 246 * lit])); line([P(sh), P([foot[0], foot[1], -.22])], 1.2, rgba([236 * lit, 240 * lit, 246 * lit]));
      /* windward shrouds, in front of the sails */
      shrouds(1, lit, wire);
      line([P(sb), P([-5.0, 1.15, 1.3])], 1.1, wire);
      /* masthead: VHF whip, vane and cups of the wind instrument */
      var mh = P([MAST, HEAD, 0]), tip = P(SENS.wind), va = sin(t * 1.7) * .22 + sin(t * .6) * .14;
      line([P([MAST - .22, HEAD, 0]), P([MAST - .34, HEAD + .85, 0])], 1.2, '#dbe8ef');
      g.lineCap = 'round'; line([mh, tip], 1.8, '#dbe8ef');
      line([[tip[0] - cos(va) * K * .5, tip[1] - .22 * K - sin(va) * K * .16], [tip[0] + cos(va) * K * .5, tip[1] - .22 * K + sin(va) * K * .16]], 2, '#ffc04d');
      for (i = 0; i < 3; i++) { var an = t * 6 + i * 2.094, cx = tip[0] + cos(an) * .28 * K, cy = tip[1] - .46 * K + sin(an) * .09 * K; line([[tip[0], tip[1] - .46 * K], [cx, cy]], 1.1, '#dbe8ef'); g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 1.7, 0, TAU); g.fill(); }
    }

    /* navigation lights and their reflections */
    function lights(t, lit) {
      var on = ramp(t, .3, 1.2);
      /* under sail, seen from 17 degrees abaft the starboard beam: the green sidelight and the stern light only */
      var L = [['n', [BOW - .95, sheer(.9) + .5, .62], '60,255,160', .3], ['w', [STERN - .02, 1.75, -.55], '220,235,255', .42]];
      L.forEach(function (l, i) {
        var p = P(l[1]); glow(l[0], p[0], p[1], l[3] * K + 4, on);
        g.fillStyle = 'rgba(255,255,255,' + on + ')'; g.beginPath(); g.arc(p[0], p[1], max(1.4, .06 * K), 0, TAU); g.fill();
      });
    }

    /* ----- the on-board network ----- */
    function glyph(k, x, y, r) {
      g.strokeStyle = g.fillStyle = '#ffe2a6'; g.lineWidth = max(1, r * .15); g.lineCap = 'round';
      function l(a) { g.beginPath(); trace(a.map(function (p) { return [x + p[0] * r, y + p[1] * r]; })); g.stroke(); }
      if (k === 'wind') { l([[-.55, -.3], [.25, -.3], [.4, -.45]]); l([[-.55, 0], [.55, 0]]); l([[-.55, .3], [.15, .3], [.3, .45]]); }
      else if (k === 'ais') { l([[0, -.55], [.4, .45], [0, .2], [-.4, .45], [0, -.55]]); }
      else if (k === 'batt') { l([[-.5, -.28], [.42, -.28], [.42, .3], [-.5, .3], [-.5, -.28]]); l([[.56, -.08], [.56, .1]]); l([[-.28, -.06], [-.28, .1]]); l([[-.04, -.06], [-.04, .1]]); }
      else if (k === 'depth') { l([[-.55, -.3], [-.27, -.45], [0, -.3], [.27, -.45], [.55, -.3]]); l([[0, -.1], [0, .5]]); l([[-.22, .28], [0, .5], [.22, .28]]); }
      else if (k === 'speed') { l([[-.45, -.35], [-.1, 0], [-.45, .35]]); l([[.05, -.35], [.42, 0], [.05, .35]]); }
      else { l([[0, -.5], [0, .2]]); g.beginPath(); g.arc(x, y + r * .34, r * .2, 0, TAU); g.fill(); }
    }
    function along(route, p) {
      var L = [], tot = 0, i;
      for (i = 1; i < route.length; i++) { var d = Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]); L.push(d); tot += d; }
      var x = p * tot;
      for (i = 0; i < L.length; i++) { if (x <= L[i] || i === L.length - 1) { var k = L[i] ? x / L[i] : 0; return [lerp(route[i][0], route[i + 1][0], k), lerp(route[i][1], route[i + 1][1], k)]; } x -= L[i]; }
    }
    function comet(route, p, sprName, r, a) { for (var k = lite ? 3 : 6; k >= 0; k--) { var q = p - k * .016; if (q < 0) continue; var c = along(route, q); glow(sprName, c[0], c[1], r * (1 - k * .11), a * (1 - k * .14)); } }

    function network(t) {
      var bus = ramp(t, 2.8, 4), i;
      /* cut-away in the topsides: frames and the backbone inside */
      var op = ramp(t, 2.1, 3.1), top = [], bot = [];
      for (i = 0; i <= 18; i++) { var x = -4.25 + i * .43, u = uOf(x), e = pow(sin(PI * clamp((i + .7) / 19.4)), .25); top.push(P(hullPt(u, lerp(.29, .45, e), 1.015))); bot.push(P(hullPt(u, lerp(.27, .08, e), 1.015))); }
      var win = top.concat(bot.slice().reverse());
      g.globalAlpha = op;
      var inside = g.createLinearGradient(0, top[9][1], 0, bot[9][1]); inside.addColorStop(0, '#02101d'); inside.addColorStop(1, '#0b2e40');
      fill(win, inside);
      for (i = 1; i < 18; i += 3) line([top[i], bot[i]], .07 * K, 'rgba(120,170,200,.3)');
      line(win.concat([win[0]]), 3.4, 'rgba(150,195,225,.8)'); line(top, 1.2, 'rgba(255,255,255,.9)');
      g.globalAlpha = 1;
      var pts = [], x1 = lerp(-3.9, 2.95, bus);
      for (i = 0; i <= 14; i++) pts.push(P(busPt(lerp(-3.9, x1, i / 14))));
      g.lineCap = 'round';
      if (bus > 0) {
        line(pts, .28 * K, 'rgba(60,230,160,.14)'); line(pts, .13 * K, '#06281c'); line(pts, .085 * K, '#2fbd7f');
        line(pts.map(function (p) { return [p[0], p[1] - .03 * K]; }), 1, 'rgba(225,255,240,.9)');
      }
      ORDER.forEach(function (k, n) {
        var wake = ramp(t, 1.2 + n * .32, 1.6 + n * .32); if (!wake) return;
        var route = ROUTES[k].map(P), drop = ramp(t, 2.6 + n * .15, 3.5 + n * .15), run = route.slice(0, route.length - 1);
        if (drop > 0) {
          var seg = [run[0]]; for (var j = 1; j <= 12; j++) seg.push(along(run, j / 12 * drop));
          line(seg, max(2.4, .065 * K), 'rgba(3,26,20,.85)'); line(seg, max(1, .026 * K), '#58e3a8');
          var tee = run[run.length - 1];
          if (drop === 1) { g.fillStyle = '#5d7282'; g.fillRect(tee[0] - .09 * K, tee[1] - .11 * K, .18 * K, .22 * K); g.fillStyle = '#e8f4fb'; g.fillRect(tee[0] - .09 * K, tee[1] - .11 * K, .18 * K, .08 * K); }
        }
        var on = focus === k, quiet = focus && !on;
        if (on && drop === 1) { line(route, max(9, .2 * K), 'rgba(90,255,190,' + (.2 + .12 * sin(t * 6)) + ')'); line(route, max(2.2, .055 * K), '#d8fff0'); }
        if (t > 3.6) {
          if (on) for (var m = 0; m < 3; m++) comet(route, ((t - 3.6) * .7 + m / 3) % 1, 'g', .56 * K + 5, 1);
          else comet(route, ((t - 3.6) * .34 + n * .167) % 1, 'g', .36 * K + 3, ramp(t, 3.6, 4.2) * (quiet ? .35 : 1));
        }
      });
      /* gateway box */
      var gp = P(GW), s = .52 * K, on = ramp(t, 3.6, 4.2);
      if (bus > .9) {
        glow('a', gp[0], gp[1], 1.35 * K, on * (.6 + .2 * sin(t * 4)));
        g.fillStyle = '#5c2608'; g.fillRect(gp[0] - s * .68, gp[1] - s * .38, s * 1.5, s * .95);
        var gr = g.createLinearGradient(0, gp[1] - s * .6, 0, gp[1] + s * .4); gr.addColorStop(0, '#ffbe7a'); gr.addColorStop(1, '#b84f10');
        g.fillStyle = gr; g.fillRect(gp[0] - s * .78, gp[1] - s * .58, s * 1.5, s * .95);
        g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(gp[0] - s * .78, gp[1] - s * .58, s * 1.5, 1.4);
        for (i = 0; i < 3; i++) glow(i === 2 ? 'a' : 'n', gp[0] - s * .42 + i * s * .38, gp[1] - s * .1, s * .3, sin(t * (4 + i * 2) + i) > -.3 ? 1 : .35);
      }
    }
    /* sensors: a small lens with its own pictogram, a fine ripple */
    function sensors(t) {
      ORDER.forEach(function (k, n) {
        var t0 = 1.2 + n * .32, wake = ramp(t, t0, t0 + .35); if (!wake) return;
        var p = P(SENS[k]), on = focus === k, r = (port ? .36 : .27) * K * (.6 + .4 * wake) * (on ? 1.45 : 1), pulse = ((t - t0) * (on ? 1.1 : .5)) % 1;
        points[k] = [p[0], p[1]];
        if (on) { glow('a', p[0], p[1], r * 3.6, .95); g.strokeStyle = 'rgba(255,236,190,' + (1 - pulse) + ')'; g.lineWidth = 2.5; g.beginPath(); g.arc(p[0], p[1], r * (1.2 + pulse * 2.2), 0, TAU); g.stroke(); }
        glow('a', p[0], p[1], r * (2 + (1 - wake) * 4), wake * .55);
        g.lineWidth = 1; g.strokeStyle = 'rgba(255,215,140,' + wake * (1 - pulse) * .85 + ')';
        g.beginPath(); g.arc(p[0], p[1], r * (1 + pulse * 1.5), 0, TAU); g.stroke();
        var d = g.createLinearGradient(0, p[1] - r, 0, p[1] + r); d.addColorStop(0, '#2b4a66'); d.addColorStop(1, '#06121f');
        g.fillStyle = d; g.beginPath(); g.arc(p[0], p[1], r, 0, TAU); g.fill();
        g.lineWidth = 1.4; g.strokeStyle = 'rgba(255,196,96,' + wake + ')'; g.stroke();
        glyph(k, p[0], p[1], r);
      });
    }

    /* Wi-Fi: rings at the gateway, packets along an arc to the phone */
    function wifi(t) {
      var on = ramp(t, 4.1, 4.6); if (!on) return;
      var a = P(GW), host = cv.getBoundingClientRect(), r = phone.getBoundingClientRect();
      var b = port ? [r.left - host.left + r.width * .62, r.top - host.top + 2] : [r.left - host.left + 2, r.top - host.top + r.height * .42];
      var c1 = port ? [a[0] + 3.5 * K, a[1] + 1.6 * K] : [a[0] + 3.5 * K, a[1] + 2 * K], c2 = port ? [b[0] + 1.6 * K, b[1] - 3.5 * K] : [b[0] - 3 * K, b[1] + 2.5 * K];
      function bz(p) { var q = 1 - p; return [q * q * q * a[0] + 3 * q * q * p * c1[0] + 3 * q * p * p * c2[0] + p * p * p * b[0], q * q * q * a[1] + 3 * q * q * p * c1[1] + 3 * q * p * p * c2[1] + p * p * p * b[1]]; }
      var pts = [], reach = ramp(t, 4.2, 5), i; for (i = 0; i <= 40; i++) pts.push(bz(i / 40 * reach));
      g.lineCap = 'round';
      line(pts, 11, 'rgba(255,184,70,.09)'); line(pts, 5, 'rgba(255,190,90,.18)'); line(pts, 1.6, 'rgba(255,226,170,.95)');
      for (i = 0; i < 4; i++) { var p = ((t - 4.2) * .42 + i / 4) % 1; if (p > reach) continue; for (var k = 5; k >= 0; k--) { var q = bz(max(0, p - k * .014)); glow('a', q[0], q[1], (.34 * K + 4) * (1 - k * .12), on * (1 - k * .15) * sin(PI * p)); } }
      for (i = 0; i < 3; i++) { var w = (t * .8 + i / 3) % 1; g.strokeStyle = 'rgba(255,214,130,' + on * (1 - w) * .9 + ')'; g.lineWidth = 2; g.beginPath(); g.arc(a[0], a[1] - .35 * K, (.3 + w * 1.9) * K, -PI * .7, -PI * .22); g.stroke(); }
      glow('a', b[0], b[1], .8 * K, on * reach * (.6 + .4 * sin(t * 6)));
      if (focus && reach === 1) for (i = 0; i < 2; i++) { var fp = (t * .95 + i / 2) % 1, fq = bz(fp); glow('a', fq[0], fq[1], .7 * K + 8, sin(PI * fp)); }
      var m = bz(port ? .56 : .6);
      tag('wifi', m[0] + (port ? -.6 : 1.3) * K, m[1] + (port ? .3 : .35) * K, ramp(t, 4.4, 5));
    }

    function leaders(t) {
      var host = cv.getBoundingClientRect();
      ORDER.forEach(function (k, n) {
        var c = chips[k]; if (!c) return;
        var a = ramp(t, 1.45 + n * .32, 1.95 + n * .32);
        c.style.opacity = (a * (focus && focus !== k ? .6 : 1)).toFixed(2); c.style.transform = 'translateY(' + ((1 - a) * 14).toFixed(1) + 'px)';
        if (port || !a) return;        /* on a phone the pictograms pair chips and sensors: no lines */
        var r = c.getBoundingClientRect(); if (!r.width) return;
        var p = P(SENS[k]), x0 = r.left - host.left, x1 = r.right - host.left, y0 = r.top - host.top, y1 = r.bottom - host.top;
        var ax = p[0] > x1 ? x1 : p[0] < x0 ? x0 : (x0 + x1) / 2, ay = p[0] > x1 || p[0] < x0 ? (y0 + y1) / 2 : (p[1] < y0 ? y0 : y1);
        var dx = p[0] - ax, dy = p[1] - ay, d = Math.hypot(dx, dy) || 1, ex = p[0] - dx / d * .34 * K, ey = p[1] - dy / d * .34 * K;
        var gr = g.createLinearGradient(ax, ay, ex, ey); gr.addColorStop(0, 'rgba(225,242,255,' + a * .85 + ')'); gr.addColorStop(1, 'rgba(255,205,120,' + a * .6 + ')');
        var way = [[ax, ay], [lerp(ax, ex, .28), ay], [ex, ey]];
        if (focus === k) { line(way, 7, 'rgba(255,196,96,.28)'); line(way, 2.2, 'rgba(255,232,180,.98)'); }
        else { if (focus) g.globalAlpha = .4; line(way, 1, gr); g.globalAlpha = 1; }
        g.fillStyle = 'rgba(255,255,255,' + a + ')'; g.beginPath(); g.arc(ax, ay, 2.3, 0, TAU); g.fill();
      });
    }

    /* the card the app shows when an AIS target is tapped on the chart (same lines, same order, same words). Demo target of the chart screen,
       made-up MMSI. It draws away from our 6.1 kn: the range and bearing follow from its speed and course, and there is no closest approach. */
    var AISW = { en: ['class', 'Cargo', 'Under way using engine', 'kn', 'hdg', '°T', 'bearing', 'Not closing'],
      fr: ['classe', 'Cargo', 'En route au moteur', 'nds', 'cap', '°V', 'relèvement', 'Pas de rapprochement'],
      nl: ['klasse', 'Vrachtschip', 'Varend onder motor', 'kn', 'koers', '°W', 'peiling', 'Geen nadering'],
      de: ['Klasse', 'Frachter', 'Fahrt unter Motor', 'kn', 'Kurs', '°rw', 'Peilung', 'Keine Annäherung'],
      es: ['clase', 'Carguero', 'En marcha a motor', 'nd', 'rumbo', '°V', 'demora', 'Sin aproximación'],
      da: ['klasse', 'Fragtskib', 'Under motor', 'kn', 'kurs', '°r', 'pejling', 'Ingen tilnærmelse'],
      sv: ['klass', 'Lastfartyg', 'Går för motor', 'kn', 'kurs', '°r', 'bäring', 'Ingen annalkande'],
      nb: ['klasse', 'Lasteskip', 'Går for motor', 'kn', 'kurs', '°r', 'peiling', 'Ingen tilnærming'],
      fi: ['luokka', 'Rahtilaiva', 'Kulkee koneella', 'kn', 'suunta', '°T', 'suuntima', 'Ei lähesty'],
      it: ['classe', 'Cargo', 'In navigazione a motore', 'kn', 'prua', '°V', 'rilevamento', 'Non si avvicina'],
      el: ['κλάση', 'Φορτηγό', 'Πλέει με μηχανή', 'kn', 'πορεία', '°Α', 'διόπτευση', 'Δεν πλησιάζει'],
      pt: ['classe', 'Cargueiro', 'A navegar a motor', 'nós', 'rumo', '°V', 'marcação', 'Sem aproximação'] };
    function aisCard(t, lg, f) {
      var w = AISW[lg] || AISW.en, s = REDUCE ? 0 : Math.floor(t % 45), sog = [11.2, 11.2, 11.3, 11.2, 11.1][Math.floor(s / 4) % 5], cog = 300 + [0, 0, 1, 0, -1][Math.floor(s / 5) % 5];
      var x = .6 * sin(335 * PI / 180) + (11.2 * sin(300 * PI / 180) - 6.1 * sin(25 * PI / 180)) * s / 3600, y = .6 * cos(335 * PI / 180) + (11.2 * cos(300 * PI / 180) - 6.1 * cos(25 * PI / 180)) * s / 3600;
      var rows = ['MMSI 123456789 · ' + w[0] + ' A', w[1] + ' · 90 m', w[2], f(sog, 1) + ' ' + w[3] + ' · ' + w[4] + ' ' + cog + w[5],
        f(Math.hypot(x, y), 2) + ' NM · ' + w[6] + ' ' + Math.round((Math.atan2(x, y) * 180 / PI + 360) % 360) + w[5], w[7]];
      return '<strong>CARGO NORDIC<i aria-hidden="true">☆</i></strong>' + rows.map(function (r) { return '<em>' + r + '</em>'; }).join('');
    }

    function values(t) {
      var lg = document.documentElement.lang || 'en';
      function f(v, d) { var x = v.toFixed(d); return lg === 'en' ? x : x.replace('.', ','); }
      /* the very figures that are on the phone screens (sitetools/v2/hero-shots.js): they do not move */
      var v = { wind: f(14.8, 1) + ' kn', depth: f(10, 1) + ' m', speed: f(6.1, 1) + ' kn', batt: f(13.13, 2) + ' V', cabin: f(19.4, 1) + ' °C', ais: aisCard(t, lg, f) };
      ORDER.forEach(function (k) {
        var e = vals[k] || (vals[k] = chips[k] && chips[k].querySelector('[data-v]'));
        if (!e) return;
        if (k === 'ais') { if (e.getAttribute('data-h') !== v.ais) { e.innerHTML = v.ais; e.setAttribute('data-h', v.ais); } return; }
        if (e.textContent === v[k]) return;
        var first = e.textContent === '--'; e.textContent = v[k];
        if (!first && !REDUCE && e.animate) e.animate([{ transform: 'translateY(.35em)', opacity: .2, color: '#7fffc4' }, { transform: 'none', opacity: 1, color: '#7fffc4', offset: .4 }, { transform: 'none', opacity: 1 }], { duration: 650, easing: 'ease-out' });
      });
    }

    function tag(name, x, y, a) { var e = tags[name]; if (!e) return; e.style.left = x.toFixed(0) + 'px'; e.style.top = y.toFixed(0) + 'px'; e.style.opacity = a.toFixed(2); }

    function draw(t) {
      lastT = t;
      if (!size()) return;
      /* about 30 frames a second are plenty for a swell, and spare the battery */
      if (!REDUCE && t > drawnT && t - drawnT < .031) return;
      drawnT = t;
      var t0 = window.performance ? performance.now() : 0, i;
      focus = el.getAttribute('data-focus') || '';
      var rect = cv.getBoundingClientRect();
      scroll = REDUCE ? 0 : Math.max(-1, Math.min(1, -rect.top / (rect.height || 1)));
      px += ((tx || tilt) - px) * .07;
      var yaw = -.3 + (REDUCE ? 0 : sin(t * .17) * .05 + px * .2 + scroll * .1);       /* seen from the starboard quarter */ cyaw = cos(yaw); syaw = sin(yaw);
      /* the boat rides the very waves the sea is made of */
      wv = SEA.waves(t);
      var hA = SEA.height(wv, -3.4, 0, SEA.LONG), hM = SEA.height(wv, 0, 0, SEA.LONG), hF = SEA.height(wv, 3.4, 0, SEA.LONG);
      heave = (hA + 2 * hM + hF) / 4; trim = Math.atan((hF - hA) / 6.8) * .9;
      roll = -.075 - (SEA.height(wv, 0, 1.7, SEA.LONG) - SEA.height(wv, 0, -1.7, SEA.LONG)) / 3.4 * .6;   /* heeled to leeward (port) */
      var lit = .42 + .58 * ramp(t, .3, 2.4);
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      var sh2 = 'translate3d(' + (-px * 16).toFixed(1) + 'px,0,0) scale(1.03)';
      if (sh2 !== shift) { back.style.transformOrigin = '50% ' + HZ.toFixed(0) + 'px'; back.style.transform = shift = sh2; }
      sea.draw({ W: W, H: H, CX: CX, CY: CY, K: K, MX: MX, MY: MY, cyaw: cyaw, syaw: syaw, cp: cp, sp: sp, t: t, lit: lit, wide: !port, scale: min(window.devicePixelRatio || 1, port ? 1.3 : 1) * (level ? (level === 1 ? .65 : .45) : 1) }, wv);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineJoin = 'round';
      twinkle(t);
      /* nothing is drawn below the surface: at night the sea is opaque, and a keel showing through it looked wrong (owner's remark) */
      var wr = hullRows[SPLIT].map(P);
      /* far rail, deck, hull, coachroof, rig */
      rails(-1, lit);
      deck(lit);
      surface(topRows, function (j) { return COL[j]; }, lit, { face: 1, gloss: .85, every: 3 });
      var sh = hullRows[0].map(P);
      line(sh, .05 * K, rgba([246 * lit, 250 * lit, 255 * lit]));
      transom(lit);
      hullDetails(lit, t);
      /* the water throws moving light back on the topsides */
      for (i = 0; i < 9; i++) {
        var u = .14 + i * .085, c = (sin(t * 2.2 + i * 1.9) + 1) / 2, a0 = P(hullPt(u, .2 + .07 * sin(t + i), 1.02)), a1 = P(hullPt(u + .05, .23 + .06 * sin(t * 1.4 + i), 1.02));
        g.lineCap = 'round'; line([a0, a1], 1.4, 'rgba(170,230,255,' + .45 * c * lit + ')');
      }
      line(wr, 1.6, 'rgba(5,16,30,.8)');
      coachroof(lit, t);
      sprayhood(lit);
      bowGear(lit);
      rig(t, lit);
      cockpit(lit);
      arch(lit, t);
      rails(1, lit);
      furler(lit);
      lights(t, lit);
      if (window.NHnoel) garland(t);

      /* broken foam on the waterline and spray at the stem (the wave and the wake are in the sea itself) */
      for (i = 0; i < (lite ? 60 : 130); i++) {
        var lf = (rnd(i + 900) + t * (.22 + .1 * rnd(i + 901))) % 1, ux = 1 - lf;                       /* slides from the bow aft */
        var hp = hullPt(ux, 0, 1), fp = P([hp[0], -.02 + rnd(i + 902) * .07 + (ux > .9 ? (ux - .9) * 1.6 * rnd(i + 903) : 0), hp[2] + .04 + rnd(i + 904) * .16]);
        var al = (.25 + .6 * rnd(i + 905)) * (.35 + .65 * ux) * sin(PI * clamp(lf * 1.06));
        if (al <= 0) continue;
        g.fillStyle = 'rgba(232,247,255,' + al.toFixed(2) + ')'; g.beginPath(); g.ellipse(fp[0], fp[1], (.03 + .11 * rnd(i + 906)) * K, (.012 + .025 * rnd(i + 907)) * K, 0, 0, TAU); g.fill();
      }
      /* the bow wave: water heaped against the stem, curling over and falling away aft */
      for (i = 0; i < (lite ? 70 : 170); i++) {
        var lw = (rnd(i + 960) + t * (.75 + .3 * rnd(i + 961))) % 1, uw = .99 - .2 * lw * lw - .05 * rnd(i + 962);
        var hw = hullPt(uw, 0, 1), crest = .36 * sin(PI * clamp(.12 + lw * .8)) * (1 - .45 * lw);
        var wp = P([hw[0], crest * pow(rnd(i + 963), .6) - .03, hw[2] + .05 + lw * .75 * rnd(i + 964)]);
        g.fillStyle = 'rgba(226,244,255,' + (sin(PI * clamp(lw * .95 + .03)) * (.3 + .55 * rnd(i + 965))).toFixed(2) + ')';
        g.beginPath(); g.ellipse(wp[0], wp[1], (.025 + .09 * rnd(i + 966)) * K, (.012 + .035 * rnd(i + 967)) * K, -.15, 0, TAU); g.fill();
      }
      for (i = 0; i < (lite ? 14 : 34); i++) {
        var life = (t * (.9 + rnd(i + 950) * .7) + rnd(i + 951)) % 1;
        var p = S([BOW - .1 - life * (1 + 1.6 * rnd(i + 952)), hF + .75 * sin(PI * life) * rnd(i + 953), .15 + life * (.5 + 1.3 * rnd(i + 954))]);
        g.fillStyle = 'rgba(235,248,255,' + ((1 - life) * .8).toFixed(2) + ')'; g.beginPath(); g.arc(p[0], p[1], (1 - life) * .035 * K + .5, 0, TAU); g.fill();
      }

      /* a few wind threads */
      var wa = ramp(t, .8, 2.2);
      g.lineCap = 'round';
      for (i = 0; i < 4; i++) {
        var yy = 4 + i * 2.6, ph = (t * .15 + i * .29) % 1, pts = [];
        for (var j = 0; j <= 9; j++) { var uu = ph * 1.6 - .5 + j * .032; pts.push(S([9 - uu * 18, yy + sin(uu * 7 + i) * .35 - uu * .5, -1.2 + sin(uu * PI) * -2 + (i % 3 - 1) * 1.4])); }
        line(pts, 1.3, 'rgba(180,228,255,' + wa * .4 * sin(PI * ph) + ')');
      }

      network(t);
      wifi(t);
      leaders(t);
      sensors(t);
      values(t);
      if (window.NHnoel && !REDUCE) snow(t);
      var a1 = P([-3.6, -.05, 1.8]), a2 = P(GW);
      tag('bus', a1[0], a1[1] + .45 * K, ramp(t, 3.4, 4));
      tag('gw', a2[0] - (port ? .2 : .3) * K, a2[1] + (port ? 1.5 : 1.25) * K, ramp(t, 3.8, 4.4));
      phone.style.setProperty('--on', '1');   /* the screen shows data at once */

      /* a slow machine gets a lighter picture rather than a jerky one */
      if (t0 && !REDUCE) {
        var gap = t0 - prev; prev = t0;
        if (gap > 0 && gap < 2500) { gap = min(gap, 400); slow = slow ? slow * .92 + gap * .08 : gap; count++; }   /* a longer gap is a pause, not slowness */
        if ((count > 24 || (count > 6 && slow > 200)) && slow > 55 && level < 2) { level++; count = 0; slow = 0; lite = true; el.classList.add('lite'); if (W < 900) { qual = level === 1 ? .8 : .66; drawnT = -9; }   /* a large screen keeps its sharpness */ }
      }
    }
    el.addEventListener('pointerleave', function () { tx = 0; });
    if (!REDUCE) window.addEventListener('deviceorientation', function (e) { if (e.gamma != null) tilt = max(-.5, min(.5, e.gamma / 50)); });
    window.addEventListener('resize', function () { if (REDUCE) draw(lastT); });
    return { still: 30, draw: draw };
  };
})();
