/* NOROHE boat: the yacht of the home scene (same hull, coachroof, rig and fittings as js/hero.js), as a solid that any
   scene can place, turn and light; and a cargo ship. Painted on a 2D canvas, no library. Metres in the boat's own
   frame: x to the bow, y up from the waterline, z to starboard. The camera is any function (x, y, z) giving
   [screen x, screen y, pixels per unit, depth], with x to the right, y up and z away from the viewer. */
(function () {
  'use strict';
  var PI = Math.PI, TAU = 2 * PI, sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min, pow = Math.pow, abs = Math.abs;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function mix(a, b, p) { return [lerp(a[0], b[0], p), lerp(a[1], b[1], p), lerp(a[2], b[2], p)]; }
  function unit(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  var LIGHT = unit([-0.45, 0.72, -0.52]);

  /* ---------- the model (copied from js/hero.js) ---------- */
  var STERN = -5.1, BOW = 5.1, MAST = 1.35, BOOM = 2.9, HEAD = 15.15;
  var TACK = [5.0, 1.52, 0], HOUND = [MAST + .12, 13.75, 0], CLEW = [.72, 2.42, -1.5];
  function beam(u) { return u < .4 ? 1.5 + .25 * sin(u / .4 * PI / 2) : 1.75 * max(0, 1 - pow((u - .4) / .6, 2.3)); }
  function sheer(u) { return 1.1 + .24 * u * u; }
  function draft(u) { return .07 - .56 * pow(max(0, sin(PI * min(1, u * .86 + .06))), .75) - .1 * pow(u, 6); }
  function uOf(x) { return clamp((x - STERN) / (BOW - STERN)); }
  function deckY(x) { return sheer(uOf(x)) - .01; }
  function hullPt(u, y, s) {
    var h = sheer(u), d = draft(u), f = clamp((h - y) / (h - d));
    var half = beam(u) * pow(max(0, 1 - pow(f, 3.4)), .44) * (1 - .24 * f * pow(u, 4));
    var x = STERN + u * (BOW - STERN) - f * .2 * pow(u, 8) + f * .28 * pow(1 - u, 12);
    return [x, y, s * half];
  }
  var WHITE = [236, 243, 249], RAIL = [152, 168, 186], STRIPE = [242, 122, 32], NAVY = [26, 62, 102], ANTI = [126, 44, 50];
  function roofH(u) { return (.5 - .2 * u) * pow(max(0, 1 - pow(u, 3)), .8) + .015; }
  function roofW(u) { return 1.18 - .72 * u * u; }
  var RX0 = -1.6, RLEN = 5.0;

  /* rows of the hull for one level of detail: [rows of points per level], colour of the strip under each level */
  var cache = {};
  function hull(lod) {
    if (cache[lod]) return cache[lod];
    var N = [10, 18, 30][lod];
    var levels = function (u) {
      var h = sheer(u), d = draft(u);
      return lod ? [h, h - .09, h * .84, h * .66, h * .5, .34, .2, .02, d * .45, d * .8, d] : [h, h * .5, .34, .14, .02, d];
    };
    var cols = lod ? [RAIL, WHITE, WHITE, WHITE, WHITE, STRIPE, NAVY, ANTI, ANTI, ANTI] : [WHITE, WHITE, STRIPE, NAVY, ANTI];
    var rows = [], i, j;
    for (j = 0; j < levels(0).length; j++) rows.push([]);
    for (i = 0; i <= N; i++) { var u = 1 - pow(1 - i / N, 1.25), lv = levels(u); for (j = 0; j < lv.length; j++) rows[j].push(hullPt(u, lv[j], 1)); }
    var under = lod ? 7 : 4;
    return (cache[lod] = { N: N, rows: rows, cols: cols, under: under });
  }

  /* o: cam, pos [x,y,z], hdg (0 = bow away from the viewer, clockwise), scale, heel, pitch, lod 0|1|2,
     sails 'up'|'down'|'none', tack (+1: boom to starboard, -1: to port), ease (boom angle, radians),
     keel (show the underwater body), tint ([r,g,b] multiplier), hood */
  function draw(c, o) {
    var lod = o.lod == null ? 2 : o.lod, k = o.scale || 1, h = o.hdg || 0, cam = o.cam, pos = o.pos || [0, 0, 0];
    var f = [sin(h), cos(h)], r = [cos(h), -sin(h)], cr = cos(o.heel || 0), sr = sin(o.heel || 0), cp = cos(o.pitch || 0), sp = sin(o.pitch || 0);
    function world(p) {
      var y = p[1] * cr - p[2] * sr, z = p[1] * sr + p[2] * cr, x = p[0] * cp - y * sp; y = p[0] * sp + y * cp;
      return [pos[0] + k * (f[0] * x + r[0] * z), pos[1] + k * y, pos[2] + k * (f[1] * x + r[1] * z)];
    }
    function P(p) { var w = world(p); return cam(w[0], w[1], w[2]); }
    var tint = o.tint || [1, 1, 1];
    function rgb(col, l, a) { return 'rgba(' + min(255, col[0] * l * tint[0] | 0) + ',' + min(255, col[1] * l * tint[1] | 0) + ',' + min(255, col[2] * l * tint[2] | 0) + ',' + (a == null ? 1 : a) + ')'; }
    /* light on a face: its normal, turned away from the axis point "inside" */
    function lit(a, b, d, inside) {
      var A = world(a), B = world(b), C = world(d), ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      var n = unit([uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]), I = world(inside);
      if (n[0] * (A[0] - I[0]) + n[1] * (A[1] - I[1]) + n[2] * (A[2] - I[2]) < 0) n = [-n[0], -n[1], -n[2]];
      return .62 + .5 * max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) + .14 * max(0, n[1]);
    }
    function path(pts, close) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); if (close) c.closePath(); }
    function fill(pts, col) { path(pts, true); c.fillStyle = col; c.fill(); }
    function seal(pts, col) { path(pts, true); c.fillStyle = col; c.fill(); c.strokeStyle = col; c.lineWidth = .7; c.stroke(); }
    function line(pts, w, col) { path(pts); c.lineWidth = w; c.strokeStyle = col; c.stroke(); }
    function area(p) { var s = 0; for (var i = 0; i < p.length; i++) { var q = p[(i + 1) % p.length]; s += p[i][0] * q[1] - q[0] * p[i][1]; } return s; }
    function depth(p) { var s = 0; for (var i = 0; i < p.length; i++) s += p[i][3]; return s / p.length; }
    var px = P([0, 0, 0])[2] * k;                       /* pixels per boat metre */
    c.save(); c.lineJoin = 'round'; c.lineCap = 'round';

    var H = hull(lod), rows = H.rows;
    function port(p) { return [p[0], p[1], -p[2]]; }
    function hullFaces(j0, j1) {
      var list = [];
      for (var s = 1; s >= -1; s -= 2) for (var j = j0; j < j1; j++) for (var i = 0; i < H.N; i++) {
        var a = rows[j][i], b = rows[j][i + 1], d = rows[j + 1][i + 1], e = rows[j + 1][i];
        if (s < 0) { a = port(a); b = port(b); d = port(d); e = port(e); }
        var q = [P(a), P(b), P(d), P(e)];
        if (area(q) * s < 0) continue;                  /* the side turned away */
        list.push({ d: depth(q), q: q, col: rgb(H.cols[j], lit(a, s > 0 ? b : e, s > 0 ? e : b, [(a[0] + b[0]) / 2, .5, 0])) });
      }
      list.sort(function (x, y) { return y.d - x.d; });
      list.forEach(function (x) { seal(x.q, x.col); });
    }
    function fin(pts) {
      var q = pts.map(P), g = c.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]);
      g.addColorStop(0, rgb(ANTI, 1.25)); g.addColorStop(1, rgb(ANTI, .6)); path(q, true); c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(255,190,180,.4)'; c.lineWidth = 1; c.stroke();
    }
    if (o.keel) {
      fin([[.95, -.42, 0], [-.35, -.46, 0], [-.28, -1.8, 0], [.38, -1.8, 0]]);
      fin([[-3.78, -.3, 0], [-4.32, -.24, 0], [-4.38, -1.5, 0], [-4.08, -1.5, 0]]);
      var b0 = P([-.95, -1.86, 0]), b1 = P([.62, -1.86, 0]), br = .17 * px;
      c.save(); c.translate((b0[0] + b1[0]) / 2, (b0[1] + b1[1]) / 2); c.rotate(Math.atan2(b1[1] - b0[1], b1[0] - b0[0]));
      var bg = c.createLinearGradient(0, -br, 0, br); bg.addColorStop(0, rgb(ANTI, 1.6)); bg.addColorStop(1, rgb(ANTI, .45)); c.fillStyle = bg;
      c.beginPath(); c.ellipse(0, 0, Math.hypot(b1[0] - b0[0], b1[1] - b0[1]) / 2, br, 0, 0, TAU); c.fill(); c.restore();
    }
    hullFaces(0, o.keel ? rows.length - 1 : H.under);

    /* transom, seen from aft */
    var tr = [], i, j;
    for (j = 0; j <= H.under; j++) tr.push(rows[j][0]);
    var trq = tr.map(P).concat(tr.map(port).reverse().map(P));
    if (area(trq) > 0) {
      seal(trq, rgb(WHITE, .78));
      if (lod > 1 && H.under > 2) { /* bathing platform folded up: a panel lying in the transom, inside its outline */ var pa = tr.slice(1, H.under).map(function (q) { return [q[0], q[1], q[2] * .8]; }), sc = pa.map(P).concat(pa.map(port).reverse().map(P)); fill(sc, rgb([214, 225, 238], 1)); line(sc.concat([sc[0]]), max(.8, .03 * px), 'rgba(70,96,128,.7)'); }
    }

    /* details on the side that faces us: portholes, sheer highlight */
    var near = area([rows[0][3], rows[0][H.N - 3], rows[2][H.N - 3], rows[2][3]].map(P)) > 0 ? 1 : -1;
    if (lod > 0 && px > 5) {
      [[-3.95, -2.75], [-1.75, .15], [.85, 2.35]].forEach(function (w) {
        function q(x, m) { var u = uOf(x); return P(hullPt(u, sheer(u) * m, near * 1.015)); }
        var mid = (w[0] + w[1]) / 2, pts = [q(w[0], .57), q(mid, .57), q(w[1], .57), q(w[1] + .1, .74), q(mid, .74), q(w[0] + .02, .74)];
        fill(pts, '#08182a'); line([pts[5], pts[4], pts[3]], max(.6, .025 * px), 'rgba(220,240,255,.5)');
      });
    }
    var deckR = rows[0], deckL = deckR.map(port);
    var ring = deckR.concat(deckL.slice().reverse()).map(P);
    var up = lit([0, 1.2, 0], [1, 1.2, 0], [0, 1.2, 1], [0, 0, 0]);
    fill(ring, rgb([196, 210, 224], up * .94));
    line(deckR.map(P), max(.8, .06 * px), 'rgba(236,246,255,.85)'); line(deckL.map(P), max(.8, .06 * px), 'rgba(236,246,255,.85)');
    if (lod > 0) {
      var well = [[-4.9, 1.15, 1.3], [-1.75, 1.15, 1.18], [-1.75, 1.15, -1.18], [-4.9, 1.15, -1.3]].map(P);
      fill(well, rgb([142, 106, 74], up * .9)); line(well.concat([well[0]]), max(.8, .1 * px), rgb([226, 236, 246], up));
      if (lod > 1 && px > 9) for (var z = -.9; z <= .91; z += .3) line([P([-4.8, 1.16, z]), P([-1.85, 1.16, z * .92])], .7, 'rgba(40,24,12,.5)');
    }

    /* everything standing on the deck, farthest first */
    var items = [];
    function add(q, fn, bias) { items.push({ d: depth(q) + (bias || 0) * k, f: fn }); }
    function face(a, b, d, e, col, inside, gain, cull) {
      var q = [P(a), P(b), P(d), P(e)];
      if (cull && area(q) * cull < 0) return;
      var fc = rgb(col, lit(a, b, e, inside) * (gain || 1));
      add(q, function () { seal(q, fc); });
    }
    function rod(a, b, w, col, parts) {
      for (var n = 0; n < (parts || 1); n++) {
        var q = [P(mix(a, b, n / (parts || 1))), P(mix(a, b, (n + 1) / (parts || 1)))];
        (function (q) { add(q, function () { line(q, max(.6, w * px), col); }); })(q);
      }
    }
    /* coachroof */
    var across = lod ? [[1, 0], [.95, .55], [.82, .9], [.5, 1.04], [0, 1.1], [-.5, 1.04], [-.82, .9], [-.95, .55], [-1, 0]] : [[1, 0], [.8, .9], [0, 1.1], [-.8, .9], [-1, 0]];
    var along = lod > 1 ? 14 : lod ? 9 : 5;
    function roofPt(i, q) { var u = i / along, x = RX0 + u * RLEN; return [x, deckY(x) + q[1] * roofH(u), q[0] * roofW(u) * (u > .97 ? .5 : 1)]; }
    for (i = 0; i < along; i++) for (j = 0; j < across.length - 1; j++) {
      var xm = RX0 + (i + .5) / along * RLEN;
      face(roofPt(i, across[j]), roofPt(i + 1, across[j]), roofPt(i + 1, across[j + 1]), roofPt(i, across[j + 1]), WHITE, [xm, .7, 0], 1.02, 0);
    }
    face(roofPt(0, across[0]), roofPt(0, across[2]), roofPt(0, across[across.length - 3]), roofPt(0, across[across.length - 1]), [70, 92, 120], [0, 1, 0], 1, 0);
    if (lod > 0) {
      /* the long dark window of the house, on the side that faces us */
      var lo = [], hi = [];
      for (i = 0; i <= 8; i++) { var x = -1.25 + i * .46, u = (x - RX0) / RLEN, m = .3 + .5 * sin(PI * clamp(.12 + i / 10)); lo.push(P([x, deckY(x) + roofH(u) * .3, near * roofW(u) * 1.02])); hi.push(P([x - .06, deckY(x) + roofH(u) * m, near * roofW(u) * .95])); }
      var win = lo.concat(hi.reverse());
      add(win, function () { fill(win, '#0b2238'); line(hi, max(.6, .02 * px), 'rgba(230,245,255,.7)'); }, -.75);
      /* twin wheels and their pedestals */
      [-1, 1].forEach(function (s) {
        var ringW = [], a, cy = [-3.95, 2.02, s * .82];
        for (a = 0; a <= 18; a++) ringW.push(P([cy[0], cy[1] + .52 * sin(a / 18 * TAU), cy[2] + .52 * cos(a / 18 * TAU)]));
        rod([-3.86, 1.15, s * .82], cy, .16, rgb([188, 204, 220], 1));
        add(ringW, function () { line(ringW, max(.7, .07 * px), rgb([66, 78, 96], 1)); if (px > 9) for (var a = 0; a < 18; a += 3) line([P(cy), ringW[a]], .8, rgb([215, 230, 242], 1)); });
      });
      /* stanchions, two lifelines, pulpit and pushpit */
      [-1, 1].forEach(function (s) {
        var top = [], mid = [], n;
        for (n = 0; n <= 6; n++) { var u = .03 + n * .14, a = hullPt(u, sheer(u), s), t = [a[0], a[1] + .62, a[2] * .97]; rod(a, t, .035, rgb([215, 228, 240], 1)); top.push(t); mid.push([a[0], a[1] + .32, a[2] * .985]); }
        top.push([BOW + .02, sheer(1) + .68, s * .12]); mid.push([BOW - .02, sheer(1) + .34, s * .1]);
        for (n = 0; n < top.length - 1; n++) { rod(top[n], top[n + 1], .03, 'rgba(240,248,255,.9)'); if (lod > 1) rod(mid[n], mid[n + 1], .016, 'rgba(195,218,236,.75)'); }
        rod([BOW + .02, sheer(1) + .68, s * .12], [BOW - .05, sheer(1), s * .06], .05, rgb([226, 238, 250], 1));
      });
      /* stern arch with its solar panel */
      [-1, 1].forEach(function (s) { rod([-4.55, 1.12, s * 1.45], [-4.95, 3.0, s * 1.2], .09, rgb([218, 232, 246], 1), 2); rod([-4.05, 1.12, s * 1.45], [-4.95, 2.45, s * 1.28], .05, rgb([218, 232, 246], 1)); });
      var pv = [[-5.45, 3.0, 1.25], [-4.45, 3.1, 1.25], [-4.45, 3.1, -1.25], [-5.45, 3.0, -1.25]].map(P);
      add(pv, function () { fill(pv, rgb([26, 60, 116], 1)); line(pv.concat([pv[0]]), max(.8, .05 * px), rgb([218, 232, 246], 1)); });
      /* bow roller */
      rod([4.6, sheer(1) + .04, 0], [BOW + .3, sheer(1) + .02, 0], .13, rgb([170, 186, 202], 1));
    }
    /* rig */
    var mastCol = rgb([228, 236, 244], .92), wire = 'rgba(215,232,248,.6)';
    rod([MAST, deckY(MAST), 0], [MAST, HEAD, 0], .17, mastCol, 8);
    rod(TACK, HOUND, .022, wire, 6); rod([-5.0, 1.2, 0], [MAST, HEAD, 0], .018, wire, 6);
    if (lod > 0) [-1, 1].forEach(function (s) {
      rod([MAST, 7.4, 0], [MAST - .25, 7.4, s * 1.05], .06, mastCol); rod([MAST, 11.2, 0], [MAST - .2, 11.2, s * .72], .05, mastCol);
      rod([.95, deckY(.95), s * 1.6], [MAST - .25, 7.4, s * 1.05], .018, wire, 3); rod([MAST - .25, 7.4, s * 1.05], [MAST - .2, 11.2, s * .72], .018, wire, 2); rod([MAST - .2, 11.2, s * .72], [MAST, HOUND[1], 0], .018, wire);
    });
    var sails = o.sails || 'up', tk = o.tack || -1, ease = o.ease == null ? .2 : o.ease;
    function swing(p) { var dx = p[0] - MAST, a = ease * tk; return [MAST + dx * cos(a) + p[2] * sin(a), p[1], -dx * sin(a) + p[2] * cos(a)]; }
    var boomEnd = sails === 'up' ? swing([MAST - 4.1, BOOM, 0]) : [MAST - 4.1, BOOM, 0];
    rod([MAST, BOOM, 0], boomEnd, .15, mastCol, 5);
    if (sails === 'up') {
      var SR = lod > 1 ? 12 : 7, SC = lod > 1 ? 6 : 3;
      var mainPt = function (u, v) {
        var luff = [MAST - .12, BOOM + .12 + u * 11.95, 0], leech = [lerp(MAST - 4.08, MAST - .42, u) - .5 * pow(sin(PI * u * .93), .9), BOOM + .02 + u * 12.05, 0], p = mix(luff, leech, v);
        var q = swing(p); q[2] += tk * sin(PI * pow(v, .78)) * (.58 - .26 * u) * sin(PI * min(1, u * .92 + .08)) + tk * v * u * .45; return q;
      };
      var genPt = function (u, v) {
        var luff = mix(TACK, HOUND, .025 + u * .955), cl = [CLEW[0], CLEW[1], tk * (.55 + 2 * ease)], leech = mix(cl, HOUND, u * .98);
        leech[0] += .16 * sin(PI * u); var p = mix(luff, leech, v);
        p[2] += tk * sin(PI * pow(v, .72)) * (.62 - .3 * u) * sin(PI * min(1, u * .86 + .09)); p[1] -= .2 * sin(PI * v) * pow(1 - u, 5); return p;
      };
      [[mainPt, o.mainCol || [238, 244, 250]], [genPt, o.genCol || [232, 240, 248]]].forEach(function (s) {
        for (var i = 0; i < SR; i++) for (var j = 0; j < SC; j++) {
          var a = s[0](i / SR, j / SC), b = s[0](i / SR, (j + 1) / SC), d = s[0]((i + 1) / SR, (j + 1) / SC), e = s[0]((i + 1) / SR, j / SC);
          var q = [P(a), P(b), P(d), P(e)], n = lit(a, b, e, [a[0], a[1], a[2] - tk * 3]);
          (function (q, col) { add(q, function () { seal(q, col); }); })(q, rgb(s[1], .5 + .5 * n));
        }
        /* tri-radial cut, as on the home page: fans from tack and clew, cloths from the head, three draft stripes */
        if (lod > 0) {
          var seam = function (u0, w0, u1, w1, wd, col) {
            for (var k = 0; k < 8; k++) {
              var q = [P(s[0](u0 + (u1 - u0) * k / 8, w0 + (w1 - w0) * k / 8)), P(s[0](u0 + (u1 - u0) * (k + 1) / 8, w0 + (w1 - w0) * (k + 1) / 8))];
              (function (q) { add(q, function () { line(q, wd, col); }, -.45); })(q);
            }
          }, thin = 'rgba(60,80,112,.36)';
          [.05, .12, .2, .28, .37].forEach(function (e) { seam(0, 0, e, .5, .7, thin); seam(0, 1, e, .5, .7, thin); });
          seam(0, .5, .37, .5, .8, thin);
          var main = s[0] === mainPt;
          /* stripes and battens follow the hollow of the sail */
          var hollow = function (u0, u1, wd, col) {
            var at = function (w) { return Math.max(0, u0 + (u1 - u0) * w - .027 * (1 - .72 * u0) * Math.sin(Math.PI * Math.pow(w, .75))); };
            for (var k = 0; k < 6; k++) seam(at(k / 6), k / 6, at((k + 1) / 6), (k + 1) / 6, wd, col);
          };
          (main ? [[0, .41, 10], [.41, .66, 7], [.66, .89, 5]] : [[0, .53, 9], [.53, .74, 7], [.74, .89, 4]]).forEach(function (tr) {
            for (var c2 = 1; c2 < tr[2]; c2++) { var w = c2 / tr[2], j = .024 * sin(PI * w); seam(tr[0] ? tr[0] - j : .74 * Math.min(w, 1 - w), w, tr[1] - j, w, .7, thin); }
            seam(tr[1], 0, tr[1] - .024, .5, .7, thin); seam(tr[1] - .024, .5, tr[1], 1, .7, thin);
          });
          if (!main) [.3, .53, .74].forEach(function (u) { hollow(u, u, 1.3, 'rgba(14,24,42,.8)'); });
          /* the mainsail is fully battened */
          if (main) [.14, .32, .5, .68, .85].forEach(function (u) { hollow(u, u + .022, 3.2, 'rgba(128,146,176,.8)'); hollow(u, u + .022, 1.8, '#eef4fb'); });
        }
      });
    } else if (sails === 'down') {
      /* mainsail dropped into its stack pack along the boom */
      var N = 9, sec = function (n) { var v = n / N, xx = MAST - .15 - v * 3.95, rad = .34 - .17 * v + .02 * sin(v * 17); return [[xx, BOOM - .02, rad * .8], [xx, BOOM + rad * .75, rad * .7], [xx, BOOM + rad * 1.35, 0], [xx, BOOM + rad * .75, -rad * .7], [xx, BOOM - .02, -rad * .8]]; };
      for (i = 0; i < N; i++) { var s0 = sec(i), s1 = sec(i + 1); for (j = 0; j < 4; j++) face(s0[j], s1[j], s1[j + 1], s0[j + 1], [40, 92, 144], [(s0[0][0] + s1[0][0]) / 2, BOOM, 0], 1.15, 0); }
      for (i = 1; i < N; i += 2) { rod(sec(i)[2], [MAST, 9.5, 0], .008, 'rgba(215,232,248,.35)', 2); }
      /* genoa rolled round the forestay, its sun strip outside */
      for (i = 0; i < 16; i++) {
        var a = mix(TACK, HOUND, .03 + i / 16 * .9), b = mix(TACK, HOUND, .03 + (i + 1) / 16 * .9), w = .2 - .12 * i / 16;
        rod(a, b, w, rgb([236, 242, 248], .9)); rod(mix(a, b, .15), mix(a, b, .55), w * .95, rgb([40, 92, 144], 1.1));
      }
    }
    if (o.light) { var mh = P([MAST, HEAD + .15, 0]); add([mh], function () { var g = c.createRadialGradient(mh[0], mh[1], 0, mh[0], mh[1], 14); g.addColorStop(0, '#fff'); g.addColorStop(.2, 'rgba(255,240,200,.8)'); g.addColorStop(1, 'rgba(255,230,170,0)'); c.fillStyle = g; c.beginPath(); c.arc(mh[0], mh[1], 14, 0, TAU); c.fill(); }); }
    items.sort(function (a, b) { return b.d - a.d; });
    for (i = 0; i < items.length; i++) items[i].f();
    c.restore();
    return { point: P };
  }

  /* the outline of the boat on the water, for a shadow */
  function outline(o) {
    var k = o.scale || 1, h = o.hdg || 0, pos = o.pos || [0, 0, 0], pts = [], i;
    for (i = 0; i <= 12; i++) pts.push([STERN + i / 12 * 10.2, beam(i / 12)]);
    for (i = 12; i >= 0; i--) pts.push([STERN + i / 12 * 10.2, -beam(i / 12)]);
    return pts.map(function (p) { return [pos[0] + k * (sin(h) * p[0] + cos(h) * p[1]), pos[2] + k * (cos(h) * p[0] - sin(h) * p[1])]; });
  }

  /* ---------- a coaster: raked bow with bulwark and bulb, boot topping, hatches with containers, bridge aft ----------
     Length 10 units (x to the bow). Same options as the yacht: cam, pos, hdg, scale, danger. */
  function ship(c, o) {
    var D = window.NHdepth, k = o.scale || 1, h = o.hdg || 0, pos = o.pos, cam = o.cam;
    function at(x, z) { return [pos[0] + k * (sin(h) * x + cos(h) * z), pos[2] + k * (cos(h) * x - sin(h) * z)]; }
    var kc = function (x, y, z) { return cam(x, pos[1] + y * k, z); };
    var side = [[-5, .8], [-4.7, .95], [-3.5, 1], [-1, 1.02], [2, 1], [3.2, .9], [4.1, .66], [4.7, .36], [5.1, 0]];
    function ring(grow, bow) {
      var p = side.map(function (q) { return [q[0] > 2 ? q[0] + bow * (q[0] - 2) / 3 : q[0], q[1] * grow]; });
      var all = p.concat(p.slice(0, -1).reverse().map(function (q) { return [q[0], -q[1]]; })).map(function (q) { return at(q[0], q[1]); });
      var s = 0, i; for (i = 0; i < all.length; i++) { var a = all[i], b = all[(i + 1) % all.length]; s += a[0] * b[1] - b[0] * a[1]; }
      if (s > 0) all.reverse();
      return all;
    }
    function box(x0, x1, z0, z1, y0, y1, col, top) {
      var p = [at(x0, z0), at(x0, z1), at(x1, z1), at(x1, z0)], s = 0, i; for (i = 0; i < 4; i++) { var a = p[i], b = p[(i + 1) % 4]; s += a[0] * b[1] - b[0] * a[1]; }
      if (s > 0) p.reverse();
      D.prism(c, kc, p, y0, y1, col, top);
    }
    c.save();
    D.prism(c, kc, ring(.93, -.35), 0, .22, [150, 42, 36], [150, 42, 36]);
    D.prism(c, kc, ring(1, 0), .22, .85, o.danger ? [178, 52, 44] : [52, 74, 100], [126, 74, 62]);
    var parts = [];
    /* containers in bays, two or three high */
    var cols = [[196, 90, 48], [52, 126, 158], [196, 160, 62], [94, 140, 92], [150, 160, 172]];
    for (var b = 0; b < 5; b++) for (var s = -1; s <= 1; s++) parts.push({ x: -1.9 + b * 1.05, z: s * .56, hi: .42 * (1 + ((b * 3 + s + 4) % 3 ? 1 : 0)), col: cols[(b * 2 + s + 6) % 5] });
    parts = parts.map(function (p) { var w = at(p.x, p.z); return { d: cam(w[0], pos[1] + 1.2 * k, w[1])[3], f: function () { box(p.x - .46, p.x + .46, p.z - .25, p.z + .25, .85, .85 + p.hi, p.col, [p.col[0] * 1.15, p.col[1] * 1.15, p.col[2] * 1.15]); if (p.hi > .5) { var a = at(p.x - .46, p.z), e = at(p.x + .46, p.z); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1; D.path(c, [kc(a[0], 1.27, a[1]), kc(e[0], 1.27, e[1])]); c.stroke(); } } }; });
    var br = at(-3.7, 0);
    parts.push({ d: cam(br[0], pos[1] + 1.8 * k, br[1])[3], f: function () {
      box(-4.5, -2.85, -.86, .86, .85, 1.55, [208, 218, 228], [232, 240, 246]);
      box(-4.3, -3.0, -.72, .72, 1.55, 2.05, [222, 232, 240], [236, 243, 248]);
      box(-3.75, -3.05, -1.05, 1.05, 2.05, 2.38, [40, 62, 86], [236, 243, 248]);       /* bridge and its wings */
      box(-3.8, -3.0, -1.08, 1.08, 2.38, 2.46, [230, 238, 244], [240, 246, 250]);
      box(-4.35, -3.95, -.24, .24, 2.05, 2.85, [232, 116, 42], [60, 70, 86]);          /* funnel */
      var m0 = at(-3.4, 0), m1 = at(4.3, 0);
      c.strokeStyle = '#e8f0f6'; c.lineWidth = 1.4; c.lineCap = 'round';
      D.path(c, [kc(m0[0], 2.46, m0[1]), kc(m0[0], 3.5, m0[1])]); c.stroke(); D.path(c, [kc(m1[0], .85, m1[1]), kc(m1[0], 2.1, m1[1])]); c.stroke();
    } });
    parts.sort(function (a, b) { return b.d - a.d; }).forEach(function (p) { p.f(); });
    /* bulwark line and anchor at the bow */
    var rim = ring(1, 0).map(function (p) { return kc(p[0], .93, p[1]); });
    c.strokeStyle = 'rgba(235,244,250,.55)'; c.lineWidth = 1; D.path(c, rim, true); c.stroke();
    c.restore();
  }

  /* a boat is some hundred faces: paint it once into its own canvas and only move that picture, until its heading,
     size or place on the screen has really changed. store = {} kept by the caller; k = canvas pixels per CSS pixel */
  function cached(c, store, o, k, isShip) {
    var cam = o.cam, pos = o.pos || [0, 0, 0], S = o.scale || 1, a = cam(pos[0], pos[1], pos[2]), h = o.hdg || 0;
    var key = [Math.round(h * 40), Math.round(a[2] * S * 40), Math.round(a[0] / 40), Math.round(a[1] / 40), o.lod, o.sails, o.ease, o.tack, o.keel, !!o.danger, k, o.key].join(',');
    if (store.key !== key) {
      var r = isShip ? 5.6 : 7, top = isShip ? 3.8 : 16.2, low = isShip ? 0 : -2.2, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i;
      for (i = 0; i < 8; i++) {
        var q = cam(pos[0] + (i & 1 ? r : -r) * S, pos[1] + (i & 2 ? top : low) * S, pos[2] + (i & 4 ? r : -r) * S);
        x0 = min(x0, q[0]); x1 = max(x1, q[0]); y0 = min(y0, q[1]); y1 = max(y1, q[1]);
      }
      x0 = Math.floor(x0) - 16; y0 = Math.floor(y0) - 16;
      var w = Math.ceil(x1) + 16 - x0, hh = Math.ceil(y1) + 16 - y0, cv = store.cv || (store.cv = document.createElement('canvas'));
      cv.width = Math.round(w * k); cv.height = Math.round(hh * k);
      var g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
      (isShip ? ship : draw)(g, o);
      store.key = key; store.dx = x0 - a[0]; store.dy = y0 - a[1]; store.w = w; store.h = hh;
    }
    c.drawImage(store.cv, a[0] + store.dx, a[1] + store.dy, store.w, store.h);
  }

  window.NHboat = { cached: cached, draw: draw, outline: outline, ship: ship, sheer: sheer, BOW: [BOW + .3, sheer(1) + .02, 0], HEAD: HEAD, MAST: MAST };
})();
