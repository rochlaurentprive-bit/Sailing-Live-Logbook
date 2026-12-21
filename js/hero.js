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

  /* ---------- the model (x towards the bow, y up, z to starboard) ---------- */
  var STERN = -5, BOW = 5.6, LEN = 1.2, N = 36, MAST = .62;
  function beam(u) { return u < .42 ? 1.32 + .43 * sin(u / .42 * PI / 2) : 1.75 * max(0, 1 - pow((u - .42) / .58, 2)); }
  function sheer(u) { return 1.14 + .52 * pow(u, 2.2) + .08 * (1 - u) * (1 - u) - .09 * sin(PI * u); }
  function draft(u) { return .08 - .76 * pow(max(0, sin(PI * min(1, u * .88 + .08))), .8); }
  function uOf(x) { return clamp((x - STERN) / (BOW - STERN)); }
  /* point of the hull at station u, height y, side s: round bilge, raked stem, reverse transom */
  function hullPt(u, y, s) {
    var h = sheer(u), d = draft(u), f = clamp((h - y) / (h - d));
    var half = beam(u) * pow(max(0, 1 - pow(f, 2.7)), .46) * (1 - .2 * f * pow(u, 4));
    var x = STERN + u * (BOW - STERN) - f * 1.3 * pow(u, 7) + (f - .5) * -.62 * pow(1 - u, 9);
    return [x, y, s * half];
  }
  function levels(u) { var h = sheer(u), d = draft(u); return [h, h - .1, h - .24, h * .66, h * .47, .37, .22, .12, .01, -.12, d * .35, d * .62, d * .85, d]; }
  var TEAKR = [188, 136, 82], WHITE = [232, 240, 246], STRIPE = [242, 122, 32], NAVY = [26, 62, 104], ANTI = [128, 34, 30], TEAK = [196, 148, 94], ROOF = [232, 240, 246];
  var COL = [TEAKR, WHITE, WHITE, WHITE, WHITE, STRIPE, WHITE, NAVY, ANTI, ANTI, ANTI, ANTI, ANTI];
  var SPLIT = 8; /* strips below this index are above the water */

  /* mainsail and genoa: rows up the sail, columns across it */
  var SR = 14, SC = 8;
  function mainsail(t) {
    var g = [], i, j;
    for (i = 0; i <= SR; i++) {
      var u = i / SR, row = [];
      var luff = [MAST, 2.5 + u * 9.5, 0], leech = [lerp(-4, .42, u) - .66 * sin(PI * u), 2.36 + u * 9.55, lerp(-1.3, -.05, u)];
      for (j = 0; j <= SC; j++) {
        var v = j / SC, p = mix(luff, leech, v);
        p[2] -= sin(PI * pow(v, .8)) * (1.12 - .6 * u) * (1 + .04 * sin(t * 1.7 + u * 4)) + .09 * v * v * v * sin(t * 8 - v * 5 + u * 13);
        row.push(p);
      }
      g.push(row);
    }
    return g;
  }
  function genoa(t) {
    var g = [], i, j, tack = [BOW - .25, 1.72, 0], head = [MAST + .18, 11.2, 0], clew = [-.4, 2.3, -1.4];
    for (i = 0; i <= SR; i++) {
      var u = i / SR, row = [], luff = mix(tack, head, u), leech = mix(clew, head, u);
      leech[0] += .42 * sin(PI * u);
      for (j = 0; j <= SC; j++) {
        var v = j / SC, p = mix(luff, leech, v);
        p[2] -= sin(PI * pow(v, .78) * .96) * sin(PI * min(1, u * .84 + .1)) * 1.35 * (1 + .05 * sin(t * 2 + u * 4)) + .1 * v * v * v * sin(t * 9 - v * 6 + u * 11);
        p[1] += .16 * sin(PI * v) * (1 - u) * (1 - u) * -1;
        row.push(p);
      }
      g.push(row);
    }
    return g;
  }

  /* ---------- sensors and the on-board network ---------- */
  var BUSY = .56, BZ = 1.74;
  var SENS = { wind: [MAST, 12.55, 0], ais: [-4.6, 2.75, .8], batt: [-2.7, .66, BZ + .05], speed: [2.5, -.5, .25], depth: [-.15, -.72, .2], cabin: [.15, 2.15, .75] };
  var GW = [3.35, .76, 1.5];
  var ROUTES = {
    wind: [SENS.wind, [MAST, 1.9, 0], [MAST, BUSY, BZ], GW],
    ais: [SENS.ais, [-4.6, 1.3, 1.3], [-3.7, BUSY, BZ], GW],
    batt: [SENS.batt, [-2.2, BUSY, BZ], GW],
    speed: [SENS.speed, [2.5, BUSY, BZ], GW],
    depth: [SENS.depth, [-.15, BUSY, BZ], GW],
    cabin: [SENS.cabin, [.15, BUSY, BZ], GW]
  };
  var ORDER = ['wind', 'ais', 'batt', 'depth', 'speed', 'cabin'];

  window.NHhero = function (el) {
    var REDUCE = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var cv = el.querySelector('canvas'), g = cv.getContext('2d'), phone = el.querySelector('.hphone');
    var W = 0, H = 0, dpr = 1, port = false, K = 40, CX = 0, CY = 0, HZ = 0, MX = 0, MY = 0, MR = 24;
    var lastT = 30, px = 0, tx = 0, tilt = 0, scroll = 0, drawnT = -9, slow = 0, prev = 0, count = 0, level = 0, lite = false, qual = 1;
    var back = document.createElement('canvas'), shift = '', chips = {}, tags = {}, vals = {};
    ORDER.forEach(function (k) { chips[k] = el.querySelector('[data-chip="' + k + '"]'); });
    Array.prototype.forEach.call(el.querySelectorAll('[data-tag]'), function (e) { tags[e.getAttribute('data-tag')] = e; });

    back.setAttribute('aria-hidden', 'true'); back.style.pointerEvents = 'none';
    cv.parentNode.insertBefore(back, cv);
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
      s.addColorStop(0, 'rgba(4,11,24,0)'); s.addColorStop(.3, '#06172e'); s.addColorStop(.66, '#0f3157'); s.addColorStop(.88, '#2a5f88'); s.addColorStop(.965, '#7a7f93'); s.addColorStop(1, '#d99a62');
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
      var w = b.createLinearGradient(0, HZ, 0, H);
      w.addColorStop(0, '#3a7599'); w.addColorStop(.035, '#1e5a84'); w.addColorStop(.3, '#0d3a60'); w.addColorStop(.62, '#072440'); w.addColorStop(.88, '#030f1e'); w.addColorStop(1, 'rgba(3,12,24,0)');
      b.fillStyle = w; b.fillRect(0, HZ, W, H - HZ);
      blob(MX, HZ + 6, W * .12, K * .7, '225,238,255', .5);
    }

    function size() {
      var r = cv.getBoundingClientRect(); if (!r.width) return false;
      var d = min(r.width < 700 ? 1.6 : 1.75, window.devicePixelRatio || 1) * qual;
      if (abs(r.width - W) > .5 || abs(r.height - H) > .5 || d !== dpr) {
        W = r.width; H = r.height; dpr = d; port = W < 700; drawnT = -9;
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        if (port) { CY = H * .47; K = min((CY - H * .085) / 12.4, W / 13.9); CX = W * .485; }
        else { CY = H * .755; K = min((CY - H * .062) / 12.45, W / 24); CX = W * .39; }
        HZ = CY - K * 2.7; MX = W * (port ? .84 : .655); MY = H * (port ? .115 : .13); MR = port ? 14 : 25;
        paintBack();
      }
      return true;
    }

    /* ----- camera ----- */
    var cyaw = 1, syaw = 0, cp = cos(.16), sp = sin(.16), roll = 0, trim = 0, heave = 0;
    function world(p) {
      var x = p[0] * LEN, y = p[1], z = p[2], cr = cos(roll), sr = sin(roll), ct = cos(trim), st = sin(trim);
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
      var rows = [], j, i;
      for (j = 0; j < 14; j++) rows.push([]);
      for (i = 0; i <= N; i++) { var u = 1 - pow(1 - i / N, 1.25), lv = levels(u); for (j = 0; j < 14; j++) rows[j].push(hullPt(u, lv[j], 1)); }
      return rows;
    })();
    var topRows = hullRows.slice(0, SPLIT + 2), lowRows = hullRows.slice(SPLIT + 1);
    var deckR = hullRows[0], deckL = deckR.map(function (p) { return [p[0], p[1], -p[2]]; });
    function deckY(x) { return sheer(uOf(x)) - .02; }
    var roofRows = (function () {
      /* coachroof: a rounded house, from the starboard deck over the top to port */
      var prof = [[1, 0], [.97, .46], [.86, .86], [.55, 1.04], [0, 1.1], [-.55, 1.04], [-.86, .86], [-.97, .46], [-1, 0]], n = 14;
      return prof.map(function (q) {
        var r = [];
        for (var i = 0; i <= n; i++) { var u = i / n, x = -1.45 + u * 4.75, w = 1.12 - .62 * u * u, h = .66 * pow(max(0, 1 - pow(u, 3.2)), .7) + .02; r.push([x, deckY(x) + q[1] * h, q[0] * w * (u > .97 ? .6 : 1)]); }
        return r;
      });
    })();

    /* ----- sea surface: swell lines in several depths ----- */
    function swell(t, z0, z1, step, front) {
      g.lineCap = 'round';
      for (var z = z0; z < z1; z += step) {
        var near = clamp((z + 24) / 38), sp2 = .6 + near * 1.1;
        for (var x = -28; x < 30; x += 2.5) {
          var xx = x + (((-t * sp2 + z * 1.7) % 2.5) + 2.5) % 2.5, ph = xx * .8 + z * 1.3 + t * 1.6;
          if (sin(xx * .41 + z * 2.1) < -.05) continue;
          if (xx > -6.8 && xx < 7 && abs(z) < 2.3) continue;
          var y = .13 * sin(ph), a = S([xx - .8, y - .06, z]), b = S([xx, y + .1, z]), c = S([xx + .8, y - .06, z]);
          var al = (.05 + near * (front ? .28 : .2)) * (.6 + .4 * sin(ph));
          g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(b[0], 2 * b[1] - a[1] / 2 - c[1] / 2, c[0], c[1]);
          g.lineWidth = .8 + near * 2; g.strokeStyle = 'rgba(160,220,255,' + al + ')'; g.stroke();
          g.beginPath(); g.moveTo(a[0], a[1] + 2 + near * 3); g.quadraticCurveTo(b[0], 2 * b[1] - a[1] / 2 - c[1] / 2 + 2 + near * 3, c[0], c[1] + 2 + near * 3);
          g.lineWidth = 1 + near * 3.5; g.strokeStyle = 'rgba(1,12,26,' + al * 1.4 + ')'; g.stroke();
        }
      }
    }
    /* the moon's path on the water */
    function glitter(t) {
      g.lineCap = 'round';
      var n = lite ? 46 : port ? 70 : 120, bottom = CY + K * 1.4;
      for (var k = 0; k < n; k++) {
        var f = pow(k / n, 1.5), y = HZ + 2 + f * (bottom - HZ), cx = lerp(MX, CX + 5.2 * K, f * f);
        var x = cx + (rnd(k + 500) - .5) * (16 + f * K * 7), tw = sin(t * (1.6 + rnd(k) * 2) + k * 2.3);
        if (tw < -.35) continue;
        var hw = (3 + f * K * .55) * (.4 + rnd(k + 9));
        line([[x - hw, y], [x + hw, y]], .9 + f * 2.2, 'rgba(228,241,255,' + (tw + .35) * (.7 - .35 * f) + ')');
      }
    }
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
      var sd = P(SENS.depth), base = CY + 3.75 * K, so = ramp(t, 2.4, 3.2), x0 = CX - (port ? 8 : 12) * K, x1 = CX + (port ? 8 : 12) * K;
      function bed(x) { var d = (x - sd[0]) / (2.6 * K); return base - .85 * K * Math.exp(-d * d) + sin(x / K * 2.1) * .09 * K + sin(x / K * 5.3) * .04 * K; }
      var pts = []; for (var x = x0; x <= x1; x += K * .35) pts.push([x, bed(x)]);
      var gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, 'rgba(90,150,170,0)'); gr.addColorStop(.5, 'rgba(120,185,190,' + .55 * so + ')'); gr.addColorStop(1, 'rgba(90,150,170,0)');
      var f = g.createLinearGradient(x0, 0, x1, 0); f.addColorStop(0, 'rgba(20,50,60,0)'); f.addColorStop(.3, 'rgba(22,52,60,.6)'); f.addColorStop(.7, 'rgba(22,52,60,.6)'); f.addColorStop(1, 'rgba(20,50,60,0)');
      path(pts.concat([[x1, base + .7 * K], [x0, base + .7 * K]]), true); g.fillStyle = f; g.fill();
      line(pts, 1.6, gr);
      line(pts.map(function (p) { return [p[0], p[1] + .3 * K]; }), .55 * K, f);
      var depth = bed(sd[0]) - sd[1];
      var cone = g.createLinearGradient(0, sd[1], 0, sd[1] + depth); cone.addColorStop(0, 'rgba(120,220,255,' + .22 * so + ')'); cone.addColorStop(1, 'rgba(120,220,255,' + .03 * so + ')');
      fill([sd, [sd[0] + 1.25 * K, sd[1] + depth], [sd[0] - 1.25 * K, sd[1] + depth]], cone);
      for (var i = 0; i < 3; i++) {
        var w = (t * .6 + i / 3) % 1, rx = (.12 + w * 1.2) * K;
        g.strokeStyle = 'rgba(150,225,255,' + so * (1 - w * .6) * .8 + ')'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(sd[0], sd[1] + w * depth, rx, rx * .26, 0, 0, PI); g.stroke();
        if (w > .8) { var e = []; for (x = sd[0] - 1.6 * K; x <= sd[0] + 1.6 * K; x += K * .2) e.push([x, bed(x) - 1]); line(e, 2.4, 'rgba(160,235,255,' + so * (w - .8) / .2 * .85 + ')'); }
      }
    }
    function rays(t) {
      for (var i = 0; i < (lite ? 3 : 6); i++) {
        var x = CX + (i - 2.6) * 2.2 * K + sin(t * .5 + i * 2) * .5 * K, top = CY + .1 * K, bot = CY + (2.6 + rnd(i)) * K, w = (.25 + .35 * rnd(i + 3)) * K;
        var gr = g.createLinearGradient(0, top, 0, bot); gr.addColorStop(0, 'rgba(140,215,255,' + (.11 + .05 * sin(t + i)) + ')'); gr.addColorStop(1, 'rgba(140,215,255,0)');
        fill([[x - w * .5, top], [x + w * .5, top], [x + w * 1.7 - K, bot], [x - w * .6 - K, bot]], gr);
      }
      for (i = 0; i < (lite ? 10 : 24); i++) {
        var p = (t * (.12 + .12 * rnd(i)) + rnd(i + 40)) % 1, bx = CX + (rnd(i + 60) - .5) * 13 * K + sin(t * 2 + i) * 3, by = CY + 3.1 * K - p * 2.8 * K;
        g.strokeStyle = 'rgba(180,230,255,' + .5 * sin(PI * p) + ')'; g.lineWidth = 1; g.beginPath(); g.arc(bx, by, 1 + 1.8 * rnd(i + 80), 0, TAU); g.stroke();
      }
    }
    function fin(pts, lit) {
      var a = pts.map(P), gr = g.createLinearGradient(a[1][0], a[1][1], a[0][0], a[0][1] + K * .4);
      gr.addColorStop(0, rgba([44 * lit, 14 * lit, 22 * lit])); gr.addColorStop(.55, rgba([136 * lit, 40 * lit, 38 * lit])); gr.addColorStop(1, rgba([214 * lit, 92 * lit, 70 * lit]));
      path(a, true); g.fillStyle = gr; g.fill(); g.lineCap = 'round'; line([a[0], a[a.length - 1]], 2, 'rgba(255,196,170,' + .65 * lit + ')');
    }
    function underwater(lit) {
      fin([[1.35, -.55, .02], [-.75, -.62, .02], [-.35, -2.45, .02], [.55, -2.45, .02]], lit);
      var b0 = P([-1.05, -2.56, .02]), b1 = P([1.35, -2.56, .02]), r = .24 * K, mx = (b0[0] + b1[0]) / 2, my = (b0[1] + b1[1]) / 2, len = Math.hypot(b1[0] - b0[0], b1[1] - b0[1]) / 2;
      g.save(); g.translate(mx, my); g.rotate(Math.atan2(b1[1] - b0[1], b1[0] - b0[0]));
      var bg = g.createLinearGradient(0, -r, 0, r); bg.addColorStop(0, rgba([232 * lit, 120 * lit, 96 * lit])); bg.addColorStop(.4, rgba([142 * lit, 46 * lit, 40 * lit])); bg.addColorStop(1, rgba([36 * lit, 12 * lit, 22 * lit]));
      g.fillStyle = bg; g.beginPath(); g.ellipse(0, 0, len, r, 0, 0, TAU); g.fill(); g.restore();
      fin([[-3.65, -.22, .02], [-4.4, -.1, .02], [-4.55, -1.75, .02], [-4.15, -1.75, .02]], lit);
      surface(lowRows, function () { return [190, 62, 48]; }, lit, { face: 1, gloss: .3, alpha: .97, every: 4 });
    }

    /* ----- deck, coachroof, cockpit ----- */
    function deck(lit) {
      var ring = deckR.concat(deckL.slice().reverse()).map(P);
      var a = P([STERN, 1.2, 0]), b = P([BOW, 1.6, 0]);
      var gr = g.createLinearGradient(a[0], 0, b[0], 0);
      gr.addColorStop(0, rgba([TEAK[0] * lit * .55, TEAK[1] * lit * .55, TEAK[2] * lit * .65])); gr.addColorStop(.6, rgba([TEAK[0] * lit * .88, TEAK[1] * lit * .88, TEAK[2] * lit * .92])); gr.addColorStop(1, rgba([226 * lit, 196 * lit, 156 * lit]));
      fill(ring, gr);
      for (var z = -1.5; z <= 1.51; z += .25) {
        var pts = [];
        for (var x = -4.7; x <= 5; x += .4) if (abs(z) < beam(uOf(x)) * .9) pts.push(P([x, deckY(x) + .01, z]));
        if (pts.length > 1) line(pts, .7, 'rgba(45,24,8,.5)');
      }
      line(deckR.map(function (p) { return P([p[0], p[1] + .01, p[2] * .9]); }), 1.4, 'rgba(255,224,180,' + .4 * lit + ')');
      line(deckL.map(P), .09 * K, rgba([150 * lit, 108 * lit, 70 * lit]));
      /* cockpit */
      var well = [[-4.35, 1.14, 1.05], [-1.7, 1.12, .98], [-1.7, 1.12, -.98], [-4.35, 1.14, -1.05]].map(P);
      fill(well, rgba([50 * lit, 40 * lit, 40 * lit])); line(well.concat([well[0]]), .13 * K, rgba([220 * lit, 232 * lit, 242 * lit]));
      line([well[0], well[1]], .05 * K, rgba([255, 255, 255], .5 * lit));
      [[-2.9, 1.38, 1.3], [-4.2, 1.42, 1.2], [-2.9, 1.38, -1.3]].forEach(function (p) { var q = P(p); g.fillStyle = rgba([120 * lit, 140 * lit, 160 * lit]); g.beginPath(); g.ellipse(q[0], q[1], .14 * K, .12 * K, 0, 0, TAU); g.fill(); g.fillStyle = rgba([230 * lit, 242 * lit, 255 * lit]); g.beginPath(); g.ellipse(q[0], q[1] - .07 * K, .11 * K, .06 * K, 0, 0, TAU); g.fill(); });
    }
    function coachroof(lit, t) {
      surface(roofRows, function () { return ROOF; }, lit * 1.04, { face: 1, gloss: .5, sort: true, every: 2 });
      line(roofRows[4].map(P), 1.2, 'rgba(255,255,255,' + .55 * lit + ')');
      /* warm light behind the portholes */
      var warm = ramp(t, .5, 1.8) * (.94 + .06 * sin(t * 3.1));
      function side(x, k) { var u = (x + 1.45) / 4.75, w = 1.12 - .62 * u * u, h = .66 * pow(max(0, 1 - pow(u, 3.2)), .7) + .02; return P([x, deckY(x) + h * k, w * (1.005 - (k > .5 ? .045 : .005))]); }
      [[-1.05, -.12], [.1, 1.03], [1.3, 2.1]].forEach(function (r) {
        var m = (r[0] + r[1]) / 2, q = [side(r[0], .3), side(m, .27), side(r[1], .32), side(r[1] - .1, .68), side(m, .74), side(r[0] + .06, .7)];
        var c = side(m, .5); glow('a', c[0], c[1], .95 * K, warm * .5);
        var gr = g.createLinearGradient(0, q[4][1], 0, q[1][1]); gr.addColorStop(0, 'rgba(255,238,190,' + warm + ')'); gr.addColorStop(1, 'rgba(255,154,48,' + warm + ')');
        fill(q, '#0b2238'); fill(q, gr); line(q.concat([q[0]]), 1.4, 'rgba(40,60,80,.9)');
      });
      var hatch = [[2.25, deckY(2.25) + .6, .34], [2.9, deckY(2.9) + .42, .26], [2.9, deckY(2.9) + .42, -.26], [2.25, deckY(2.25) + .6, -.34]].map(P); fill(hatch, rgba([90 * lit, 150 * lit, 190 * lit])); line(hatch.concat([hatch[0]]), 1.2, 'rgba(230,245,255,.7)');
      /* companionway */
      var cw = [[-1.47, 1.2, .3], [-1.47, 1.66, .26], [-1.47, 1.66, -.26], [-1.47, 1.2, -.3]].map(P); fill(cw, 'rgba(255,170,70,' + .75 * warm + ')');
    }
    function wheel(lit) {
      var c = [-3.3, 1.82, 0], ring = [], a;
      for (a = 0; a <= 24; a++) ring.push(P([c[0], c[1] + .62 * sin(a / 24 * TAU), .62 * cos(a / 24 * TAU)]));
      line([P([c[0], 1.14, 0]), P(c)], .15 * K, rgba([150 * lit, 172 * lit, 190 * lit]));
      for (a = 0; a < 24; a += 4) line([P(c), ring[a]], 1.3, rgba([215 * lit, 230 * lit, 242 * lit]));
      line(ring, .09 * K, rgba([70 * lit, 80 * lit, 96 * lit])); line(ring, .03 * K, rgba([240 * lit, 248 * lit, 255 * lit]));
      glow('g', P([c[0], 1.55, 0])[0], P([c[0], 1.55, 0])[1], .22 * K, .8);
    }
    function rails(side, lit) {
      var top = [], mid = [];
      for (var i = 1; i < N; i += 4) { var u = i / N, a = hullPt(u, sheer(u), side), b = [a[0], a[1] + .66, a[2] * .96]; line([P(a), P(b)], 1.3, rgba([205 * lit, 220 * lit, 234 * lit])); top.push(P(b)); mid.push(P([a[0], a[1] + .36, a[2] * .98])); }
      var bow = P([BOW - .02, sheer(1) + .72, 0]); top.push(bow); mid.push(P([BOW - .1, sheer(1) + .38, 0]));
      line(top, 1.5, 'rgba(236,246,255,' + .85 * lit + ')'); line(mid, .8, 'rgba(190,215,235,' + .6 * lit + ')');
      /* stern pushpit */
      var u0 = .03, s0 = hullPt(u0, sheer(u0), side);
      line([P(s0), P([s0[0], s0[1] + .8, s0[2]]), P([s0[0], s0[1] + .8, side * .35]), P([s0[0], sheer(u0), side * .35])], 1.8, rgba([220 * lit, 234 * lit, 246 * lit]));
    }

    /* ----- sails ----- */
    function sail(grid, base, lit, t, main) {
      var cols = [], j, i;
      for (j = 0; j <= SC; j++) cols.push(grid.map(function (r) { return r[j]; }));
      var v = grid.map(function (r) { return r.map(V); }), s = v.map(function (r) { return r.map(scr); });
      var outline = s[0].concat(s.map(function (r) { return r[SC]; }), s.map(function (r) { return r[0]; }).reverse());
      for (j = 0; j < SC; j++) {
        var colr = [], mids = [];
        for (i = 0; i <= SR; i += 2) {
          var i0 = max(0, min(i, SR - 1) - (i ? 1 : 0)), i1 = min(SR - 1, i0 + 2);
          var n = norm(v[i0][j], v[i0][j + 1], v[i1][j + 1], v[i1][j]); if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
          var l = clamp(n[0] * .72 + n[1] * .25 + n[2] * .46), u = i / SR;
          var k = (.6 + .5 * pow(l, 1.3) + .07 * sin(j / SC * PI)) * lit * (1.04 - .14 * u) * (main ? .9 + .14 * j / SC : 1.24 - .24 * j / SC);
          /* the moon shines through the cloth towards the leech */
          var th = pow(clamp(1 - abs(u - .66) * 1.8), 2) * clamp((j + .5) / SC * 1.5 - .35) * 58 * lit;
          colr.push(rgba([base[0] * k + th * .7, base[1] * k + th * .85 + 8, base[2] * k + th + 20 * (main ? 1 : .2)], main ? .96 : .95));
          mids.push([(s[i][j][0] + s[i][j + 1][0]) / 2, (s[i][j][1] + s[i][j + 1][1]) / 2]);
        }
        /* each band runs on to the leech, so that the next one covers its edge: no hairline, no stroke */
        path(s.map(function (r) { return r[j]; }).concat(s.map(function (r) { return r[min(SC, j + 2)]; }).reverse()), true);
        g.fillStyle = grad(mids, colr, true); g.fill();
      }
            /* fine cloth panels */
      for (i = 1; i < SR; i++) { line(s[i], .8, 'rgba(40,50,80,.2)'); line(s[i].map(function (p) { return [p[0], p[1] + 1.3]; }), .8, 'rgba(255,255,255,.2)'); }
      if (main) for (i = 3; i < SR - 1; i += 3) line(s[i].slice(4), 2.4, 'rgba(40,60,90,.3)');
      else {
        /* the mainsail and the mast throw their shade on the genoa */
        var m0 = P([MAST, 2.2, 0]), m1 = P([MAST, 11, 0]);
        var sh = g.createLinearGradient(m0[0], 0, m0[0] + 2.1 * K, 0); sh.addColorStop(0, 'rgba(40,16,40,.55)'); sh.addColorStop(.55, 'rgba(40,16,40,.26)'); sh.addColorStop(1, 'rgba(40,16,40,0)');
        fill(s[0].slice(4).concat(s.slice(0, SR - 1).map(function (r) { return r[SC]; }), s.slice(0, SR - 1).map(function (r) { return r[3]; }).reverse()), sh);
      }
      line(outline.concat([outline[0]]), 1.1, 'rgba(255,255,255,' + .45 * lit + ')');
      line(s.map(function (r) { return r[SC]; }), .08 * K, main ? 'rgba(225,238,250,' + .75 * lit + ')' : 'rgba(30,66,110,' + .85 * lit + ')');
      /* patches at the corners */
      [[0, 0, 1, 1], [0, SC, 1, SC - 1]].forEach(function (c) { fill([s[c[0]][c[1]], s[c[2]][c[1]], s[c[0]][c[3]]], 'rgba(255,255,255,' + .2 * lit + ')'); });
      /* telltales */
      var tt = main ? [[6, SC], [10, SC]] : [[4, 2], [8, 2]];  /* leech of the main, luff of the genoa */
      tt.forEach(function (c, n) {
        var p = s[c[0]][c[1]], pts = [p], dir = -1;
        for (var q = 1; q <= 5; q++) pts.push([p[0] + dir * q * K * .075, p[1] + q * K * .02 + sin(t * 9 - q * 1.3 + n) * q * K * .012]);
        g.lineCap = 'round'; line(pts, 1.2, main ? 'rgba(255,90,70,.95)' : n % 2 ? 'rgba(60,240,150,.95)' : 'rgba(255,70,60,.95)');
      });
    }
    function spar(a, b, w, lit) { var p = P(a), q = P(b), o = w * K; g.lineCap = 'round'; line([p, q], o, rgba([66 * lit, 84 * lit, 102 * lit])); line([[p[0] + o * .1, p[1] - o * .05], [q[0] + o * .1, q[1] - o * .05]], o * .58, rgba([196 * lit, 214 * lit, 228 * lit])); line([[p[0] + o * .22, p[1] - o * .12], [q[0] + o * .22, q[1] - o * .12]], o * .18, rgba([255, 255, 255], lit)); }

    /* navigation lights and their reflections */
    function lights(t, lit) {
      var on = ramp(t, .3, 1.2);
      var L = [['n', [BOW - .7, sheer(.94) + .34, .42], '60,255,160', .62], ['r', [BOW - .5, sheer(.96) + .34, -.34], '255,80,70', .5], ['w', [STERN + .15, 2.15, -.4], '220,235,255', .55], ['w', [MAST, 12.28, 0], '220,235,255', .7]];
      L.forEach(function (l, i) {
        var p = P(l[1]); glow(l[0], p[0], p[1], l[3] * K + 4, on);
        g.fillStyle = 'rgba(255,255,255,' + on + ')'; g.beginPath(); g.arc(p[0], p[1], max(1.4, .06 * K), 0, TAU); g.fill();
        if (i === 3) return;
        g.lineCap = 'round';
        for (var k = 0; k < 9; k++) {
          var f = k / 9, y = CY + .2 * K + f * 2.5 * K, x = p[0] + sin(k * 2.1 + t * 3 + i) * (2 + f * .35 * K), hw = (.12 + .22 * rnd(k + i * 20)) * K * (1 - f * .4);
          line([[x - hw, y], [x + hw, y]], 1.4 + f, 'rgba(' + l[2] + ',' + on * .6 * (1 - f) + ')');
        }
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
      for (i = 0; i <= 18; i++) { var x = -3.95 + i * .45, u = uOf(x), e = pow(sin(PI * clamp((i + .7) / 19.4)), .25); top.push(P(hullPt(u, lerp(.6, sheer(u) - .36, e), 1))); bot.push(P(hullPt(u, lerp(.56, .27, e), 1))); }
      var win = top.concat(bot.slice().reverse());
      g.globalAlpha = op;
      var inside = g.createLinearGradient(0, top[9][1], 0, bot[9][1]); inside.addColorStop(0, '#02101d'); inside.addColorStop(1, '#0b2e40');
      fill(win, inside);
      for (i = 1; i < 18; i += 3) line([top[i], bot[i]], .07 * K, 'rgba(120,170,200,.3)');
      line(win.concat([win[0]]), 3.4, 'rgba(150,195,225,.8)'); line(top, 1.2, 'rgba(255,255,255,.9)');
      g.globalAlpha = 1;
      var pts = [], end = lerp(-3.6, GW[0], bus);
      for (i = 0; i <= 14; i++) pts.push(P([lerp(-3.6, end, i / 14), BUSY, BZ]));
      g.lineCap = 'round';
      if (bus > 0) {
        line(pts, .34 * K, 'rgba(60,230,160,.14)'); line(pts, .17 * K, '#06281c'); line(pts, .11 * K, '#2fbd7f');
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
        if (t > 3.6) comet(route, ((t - 3.6) * .34 + n * .167) % 1, 'g', .36 * K + 3, ramp(t, 3.6, 4.2));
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
        var p = P(SENS[k]), r = (port ? .36 : .27) * K * (.6 + .4 * wake), pulse = ((t - t0) * .5) % 1;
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
      var c1 = port ? [a[0] + 2.4 * K, a[1] + .2 * K] : [lerp(a[0], b[0], .5), a[1] + .3 * K], c2 = port ? [b[0] + 1.4 * K, b[1] - 3 * K] : [lerp(a[0], b[0], .5), b[1]];
      function bz(p) { var q = 1 - p; return [q * q * q * a[0] + 3 * q * q * p * c1[0] + 3 * q * p * p * c2[0] + p * p * p * b[0], q * q * q * a[1] + 3 * q * q * p * c1[1] + 3 * q * p * p * c2[1] + p * p * p * b[1]]; }
      var pts = [], reach = ramp(t, 4.2, 5), i; for (i = 0; i <= 40; i++) pts.push(bz(i / 40 * reach));
      g.lineCap = 'round';
      line(pts, 11, 'rgba(255,184,70,.09)'); line(pts, 5, 'rgba(255,190,90,.18)'); line(pts, 1.6, 'rgba(255,226,170,.95)');
      for (i = 0; i < 4; i++) { var p = ((t - 4.2) * .42 + i / 4) % 1; if (p > reach) continue; for (var k = 5; k >= 0; k--) { var q = bz(max(0, p - k * .014)); glow('a', q[0], q[1], (.34 * K + 4) * (1 - k * .12), on * (1 - k * .15) * sin(PI * p)); } }
      for (i = 0; i < 3; i++) { var w = (t * .8 + i / 3) % 1; g.strokeStyle = 'rgba(255,214,130,' + on * (1 - w) * .9 + ')'; g.lineWidth = 2; g.beginPath(); g.arc(a[0], a[1] - .35 * K, (.3 + w * 1.9) * K, -PI * .7, -PI * .22); g.stroke(); }
      glow('a', b[0], b[1], .8 * K, on * reach * (.6 + .4 * sin(t * 6)));
    }

    function leaders(t) {
      var host = cv.getBoundingClientRect();
      ORDER.forEach(function (k, n) {
        var c = chips[k]; if (!c) return;
        var a = ramp(t, 1.45 + n * .32, 1.95 + n * .32);
        c.style.opacity = a.toFixed(2); c.style.transform = 'translateY(' + ((1 - a) * 14).toFixed(1) + 'px)';
        if (port || !a) return;        /* on a phone the pictograms pair chips and sensors: no lines */
        var r = c.getBoundingClientRect(); if (!r.width) return;
        var p = P(SENS[k]), x0 = r.left - host.left, x1 = r.right - host.left, y0 = r.top - host.top, y1 = r.bottom - host.top;
        var ax = p[0] > x1 ? x1 : p[0] < x0 ? x0 : (x0 + x1) / 2, ay = p[0] > x1 || p[0] < x0 ? (y0 + y1) / 2 : (p[1] < y0 ? y0 : y1);
        var dx = p[0] - ax, dy = p[1] - ay, d = Math.hypot(dx, dy) || 1, ex = p[0] - dx / d * .34 * K, ey = p[1] - dy / d * .34 * K;
        var gr = g.createLinearGradient(ax, ay, ex, ey); gr.addColorStop(0, 'rgba(225,242,255,' + a * .85 + ')'); gr.addColorStop(1, 'rgba(255,205,120,' + a * .6 + ')');
        line([[ax, ay], [lerp(ax, ex, .28), ay], [ex, ey]], 1, gr);
        g.fillStyle = 'rgba(255,255,255,' + a + ')'; g.beginPath(); g.arc(ax, ay, 2.3, 0, TAU); g.fill();
      });
    }

    function values(t) {
      var lg = document.documentElement.lang || 'en', s = REDUCE ? t : Math.floor(t / 1.3) * 1.3;
      function f(v, d) { var x = v.toFixed(d); return lg === 'en' ? x : x.replace('.', ','); }
      var v = { wind: f(14.2 + sin(s * .8) * 1.3 + sin(s * 2.3) * .4, 1) + ' kn', depth: f(8.4 + sin(s * .35) * 1.6, 1) + ' m', speed: f(5.8 + sin(s * .55) * .4, 1) + ' kn', batt: f(13.1 + sin(s * .9) * .04, 2) + ' V', cabin: f(19.3 + sin(s * .12) * .2, 1) + ' °C', ais: '2' };
      ORDER.forEach(function (k) {
        var e = vals[k] || (vals[k] = chips[k] && chips[k].querySelector('[data-v]'));
        if (!e || e.textContent === v[k]) return;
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
      var t0 = window.performance ? performance.now() : 0;
      var rect = cv.getBoundingClientRect();
      scroll = REDUCE ? 0 : Math.max(-1, Math.min(1, -rect.top / (rect.height || 1)));
      px += ((tx || tilt) - px) * .07;
      var yaw = .47 + (REDUCE ? 0 : sin(t * .17) * .085 + px * .24 + scroll * .14); cyaw = cos(yaw); syaw = sin(yaw);
      roll = .045 + (.03 * sin(t * .83) + .013 * sin(t * 2.07 + 1));          /* a steady heel, and the swell */
      trim = .013 * sin(t * 1.21 + 1) + .007 * sin(t * 2.6); heave = .06 * sin(t * 1.12) + .025 * sin(t * 2.33);
      var lit = .42 + .58 * ramp(t, .3, 2.4);
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      var sh2 = 'translate3d(' + (-px * 16).toFixed(1) + 'px,' + max(0, -scroll * 14).toFixed(1) + 'px,0) scale(1.03)';
      if (sh2 !== shift) back.style.transform = shift = sh2;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineJoin = 'round';
      twinkle(t);
      glitter(t);
      swell(t, -26, -2.4, lite ? 4.6 : 2.3, false);

      /* a dark reflection of the hull, broken by the waves */
      var ref = [];
      for (var i = 0; i <= N; i += 3) ref.push(P(hullPt(i / N, 0, 1)));
      for (var k = 0; k < 11; k++) {
        var f = k / 11, y = 3 + f * 1.9 * K, wob = sin(k * 1.8 + t * 2.4) * (3 + f * 9);
        line(ref.slice(k > 6 ? 2 : 1, ref.length - 1 - (k > 3 ? 1 : 0) - (k > 7 ? 2 : 0)).map(function (p, j) { return [p[0] + wob + sin(j * 2.1 + k) * 3, p[1] + y]; }), 2.4 - f, k % 3 === 2 ? 'rgba(255,190,120,' + .2 * lit * (1 - f) + ')' : 'rgba(190,225,250,' + .2 * lit * (1 - f) + ')');
      }

      if (level < 2) rays(t);
      seabed(t);
      underwater(lit);
      var wr = hullRows[8].map(P);
      var tint = g.createLinearGradient(0, CY, 0, CY + 3 * K);
      tint.addColorStop(0, 'rgba(36,130,190,.3)'); tint.addColorStop(1, 'rgba(4,24,46,.3)');
      fill(wr.concat([[wr[N][0] + 3 * K, wr[N][1] + 3.4 * K], [wr[0][0] - 3 * K, wr[0][1] + 3.4 * K]]), tint);

      /* far rail, deck, hull, coachroof */
      rails(-1, lit);
      deck(lit);
      surface(topRows, function (j) { return COL[j]; }, lit, { face: 1, gloss: .85, every: 3 });
      var sh = hullRows[0].map(P);
      line(sh, .075 * K, rgba([232 * lit, 186 * lit, 122 * lit])); line(sh.map(function (p) { return [p[0], p[1] - 1.6]; }), 1, 'rgba(255,240,212,' + .8 * lit + ')');
      /* the water throws moving light back on the topsides */
      for (i = 0; i < 9; i++) {
        var u = .14 + i * .085, c = (sin(t * 2.2 + i * 1.9) + 1) / 2, a0 = P(hullPt(u, .46 + .12 * sin(t + i), 1)), a1 = P(hullPt(u + .05, .5 + .1 * sin(t * 1.4 + i), 1));
        g.lineCap = 'round'; line([a0, a1], 1.6, 'rgba(170,230,255,' + .45 * c * lit + ')');
      }
      line(wr, 1.6, 'rgba(5,16,30,.8)');
      coachroof(lit, t);

      /* standing rigging behind the sails */
      var rig = 'rgba(205,226,244,' + .6 * lit + ')';
      line([P([MAST, 12.1, 0]), P([STERN + .15, 1.25, 0])], 1, rig);
      line([P([MAST, 12, 0]), P([MAST, 9.2, -1.05]), P([MAST - .15, 5.8, -1.45]), P([.3, 1.2, -1.64])], 1, rig);
      line([P([MAST, 9.2, 0]), P([.3, 1.2, -1.64])], .8, rig);
      sail(mainsail(t), [224, 234, 246], lit, t, true);
      spar([MAST, 1.3, 0], [MAST, 12.15, 0], .21, lit);
      spar([MAST, 2.36, 0], [-4.1, 2.24, -1.34], .2, lit);
      line([P([-.8, 2.28, -.3]), P([MAST, 1.45, 0])], 1.6, rig);        /* vang */
      sail(genoa(t), [255, 178, 62], lit, t, false);
      line([P([BOW - .12, 1.7, 0]), P([MAST + .12, 11.6, 0])], 1.8, 'rgba(235,245,255,' + .85 * lit + ')');
      line([P([-.4, 2.3, -1.4]), P([-2.9, 1.45, -1.25])], 1, rig);       /* genoa sheet */
      line([P([MAST, 9.2, -1.05]), P([MAST, 9.2, 1.05])], .08 * K, rgba([222 * lit, 234 * lit, 246 * lit]));
      line([P([MAST - .15, 5.8, -1.45]), P([MAST - .15, 5.8, 1.45])], .09 * K, rgba([222 * lit, 234 * lit, 246 * lit]));
      line([P([MAST, 12, 0]), P([MAST, 9.2, 1.05]), P([MAST - .15, 5.8, 1.45]), P([.3, 1.2, 1.68])], 1.2, rig);
      line([P([MAST, 9.2, 0]), P([MAST - .15, 5.8, 1.45])], .8, rig);
      line([P([MAST, 5.8, 0]), P([-.3, 1.2, 1.7])], .8, rig);
      /* masthead: vane and spinning cups */
      var mh = P([MAST, 12.15, 0]), tip = P(SENS.wind), va = sin(t * 1.7) * .25 + sin(t * .6) * .15;
      g.lineCap = 'round'; line([mh, tip], 2, '#dbe8ef');
      line([[tip[0] - cos(va) * K * .65, tip[1] - .3 * K - sin(va) * K * .2], [tip[0] + cos(va) * K * .65, tip[1] - .3 * K + sin(va) * K * .2]], 2.2, '#ffc04d');
      for (i = 0; i < 3; i++) { var an = t * 6 + i * 2.094, cx = tip[0] + cos(an) * .36 * K, cy = tip[1] - .62 * K + sin(an) * .11 * K; line([[tip[0], tip[1] - .62 * K], [cx, cy]], 1.2, '#dbe8ef'); g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 2, 0, TAU); g.fill(); }
      wheel(lit);
      line([P([-4.6, 1.2, .8]), P(SENS.ais)], 2.2, rgba([200 * lit, 216 * lit, 232 * lit]));
      rails(1, lit);
      lights(t, lit);

      /* bow wave, foam along the waterline, phosphorescent wake */
      var foam = wr.map(function (p, j) { return [p[0], p[1] + sin(j * 1.3 + t * 7) * 1.5 + 1]; });
      g.lineCap = 'round'; line(foam, .2 * K, 'rgba(170,225,255,.2)'); line(foam.slice(2), 1.6, 'rgba(240,252,255,.85)');
      var bw = [];
      for (i = 0; i <= 10; i++) { var q = i / 10; bw.push(S([BOW * LEN - 1.2 - q * 2.8, .34 * sin(PI * min(1, q * 1.5)) * (1 + .15 * sin(t * 8 + i)), .5 + q * 1.9])); }
      line(bw, .16 * K, 'rgba(190,235,255,.3)'); line(bw, 1.8, 'rgba(245,253,255,.8)');
      var np = lite ? 34 : port ? 54 : 90;
      for (i = 0; i < np; i++) {
        var life = (t * (.4 + rnd(i + 900) * .4) + rnd(i + 950)) % 1, bowp = i < np * .4;
        var p = bowp ? S([BOW * LEN - .7 - life * 4.4, .55 * sin(PI * min(1, life * 1.8)) * rnd(i + 3), (i % 2 ? 1 : -1) * (.2 + life * (1.6 + rnd(i + 4)))]) : S([STERN * LEN + .2 - life * 8.5, .03, (rnd(i + 5) - .5) * (1.6 + life * 4.5)]);
        if (!bowp && i % 5 === 0) glow('b', p[0], p[1], (1 - life) * .38 * K + 2, (1 - life) * .9);
        g.fillStyle = 'rgba(' + (bowp ? '232,248,255,' : '150,235,255,') + (1 - life) * .8 + ')'; g.beginPath(); g.arc(p[0], p[1], (1 - life) * (.06 * K) + .6, 0, TAU); g.fill();
      }
      swell(t, 3.2, 14, lite ? 4 : 2.3, true);

      /* a few wind threads */
      var wa = ramp(t, .8, 2.2);
      g.lineCap = 'round';
      for (i = 0; i < 4; i++) {
        var yy = 3.6 + i * 2.1, ph = (t * .15 + i * .29) % 1, pts = [];
        for (var j = 0; j <= 9; j++) { var uu = ph * 1.6 - .5 + j * .032; pts.push(S([9 - uu * 18, yy + sin(uu * 7 + i) * .35 - uu * .5, -1.2 + sin(uu * PI) * -2 + (i % 3 - 1) * 1.4])); }
        line(pts, 1.3, 'rgba(180,228,255,' + wa * .4 * sin(PI * ph) + ')');
      }

      network(t);
      wifi(t);
      leaders(t);
      sensors(t);
      values(t);
      var a1 = P([-3, .1, BZ]), a2 = P(GW);
      tag('bus', a1[0], a1[1] + .34 * K, ramp(t, 3.4, 4));
      tag('gw', a2[0] + (port ? .2 : 1.1) * K, a2[1] + (port ? 2.2 : 1.05) * K, ramp(t, 3.8, 4.4));
      tag('wifi', port ? a2[0] + 2.3 * K : a2[0] + 4.3 * K, port ? a2[1] + 3.4 * K : a2[1] - 2.2 * K, ramp(t, 4.4, 5));
      phone.style.setProperty('--on', ramp(t, 4.7, 5.6).toFixed(3));

      /* a slow machine gets a lighter picture rather than a jerky one */
      if (t0 && !REDUCE) {
        var gap = t0 - prev; prev = t0;
        if (gap > 0 && gap < 400) { slow = slow ? slow * .92 + gap * .08 : gap; count++; }
        if (count > 24 && slow > 55 && level < 2) { level++; count = 0; slow = 0; lite = true; el.classList.add('lite'); qual = level === 1 ? .8 : .66; drawnT = -9; }
      }
    }

    el.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') { var r = el.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width - .5; } });
    el.addEventListener('pointerleave', function () { tx = 0; });
    if (!REDUCE) window.addEventListener('deviceorientation', function (e) { if (e.gamma != null) tilt = max(-.5, min(.5, e.gamma / 50)); });
    window.addEventListener('resize', function () { if (REDUCE) draw(lastT); });
    return { still: 30, draw: draw };
  };
})();
