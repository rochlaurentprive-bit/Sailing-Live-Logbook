/* NOROHE weather page: routing by isochrones, really computed. Nautical miles (x east, y north), 12 knots of true wind
   from the north, the speed polar of a cruiser. From every point of one front the boat is sent in all directions for
   half an hour, the land is refused, a tack costs speed, and the furthest point of each sector makes the next front.
   The route is read back from the arrival. */
(function () {
  'use strict';
  var D = window.NHdepth, Y = window.NHboat; if (!D || !Y) return;
  var TWS = 12, STEP = 0.5, START = [0, 0], GOAL = [1.5, 14.5];
  var POLAR = [[0, 0], [30, 2.2], [38, 4.4], [45, 5.5], [52, 6.1], [60, 6.5], [75, 6.9], [90, 7.1], [110, 7.2], [135, 6.5], [150, 5.6], [180, 4.7]];
  var LAND = [[-3.6, 5.2], [-1.6, 6.6], [0.4, 6.3], [2.2, 7.4], [2.6, 9.2], [1.2, 10.3], [-0.8, 9.4], [-2.9, 9.6], [-4.4, 8.0], [-4.6, 6.4]];
  function speed(twa) { for (var i = 1; i < POLAR.length; i++) if (twa <= POLAR[i][0]) { var a = POLAR[i - 1], b = POLAR[i]; return a[1] + (b[1] - a[1]) * (twa - a[0]) / (b[0] - a[0]); } return POLAR[POLAR.length - 1][1]; }
  function inside(poly, x, y) { var c = false; for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) { var a = poly[i], b = poly[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  function clear(p, q) { for (var i = 1; i <= 8; i++) if (inside(LAND, p[0] + (q[0] - p[0]) * i / 8, p[1] + (q[1] - p[1]) * i / 8)) return false; return true; }

  function route() {
    var front = [{ p: START, from: null, tack: 0 }], fronts = [], end = null;
    for (var n = 0; n < 12 && !end; n++) {
      var best = {};
      front.forEach(function (node) {
        for (var hdg = 0; hdg < 360; hdg += 3) {
          var signed = ((hdg + 180) % 360) - 180, twa = Math.abs(signed), tack = signed > 0 ? -1 : 1;      /* the wind blows from 0 degrees */
          var v = speed(twa) * (node.tack && tack !== node.tack ? 0.82 : 1); if (v < 1) continue;
          var r = v * STEP, q = [node.p[0] + Math.sin(hdg * Math.PI / 180) * r, node.p[1] + Math.cos(hdg * Math.PI / 180) * r];
          if (!clear(node.p, q)) continue;
          var sector = Math.round(Math.atan2(q[0] - START[0], q[1] - START[1]) * 180 / Math.PI / 4), dist = Math.hypot(q[0] - START[0], q[1] - START[1]);
          if (!best[sector] || dist > best[sector].dist) best[sector] = { p: q, from: node, tack: tack, dist: dist };
        }
        /* can the arrival be reached within this step? */
        var gx = GOAL[0] - node.p[0], gy = GOAL[1] - node.p[1], g = Math.hypot(gx, gy), h = Math.atan2(gx, gy) * 180 / Math.PI, w = speed(Math.abs(h));
        if (w * STEP >= g && clear(node.p, GOAL) && (!end || g / w < end.left)) end = { p: GOAL, from: node, tack: h > 0 ? -1 : 1, left: g / w };
      });
      front = Object.keys(best).map(Number).sort(function (a, b) { return a - b; }).map(function (k) { return best[k]; });
      if (!end) fronts.push(front.map(function (x) { return x.p; }));
    }
    var path = []; for (var node = end; node; node = node.from) path.unshift({ p: node.p, tack: node.tack });
    return { fronts: fronts, path: path, hours: (path.length - 2) * STEP + (end ? end.left : 0) };
  }

  (window.NH3d = window.NH3d || {}).iso = function (el) {
    var cv = D.canvas(el.querySelector('canvas'), 1.5), stage = el.querySelector('.stage3d'), R = route(), sprite = {}, drawn = -9;
    var vh = el.querySelector('.v-hours'), lengths = [0], i;
    for (i = 1; i < R.path.length; i++) lengths.push(lengths[i - 1] + Math.hypot(R.path[i].p[0] - R.path[i - 1].p[0], R.path[i].p[1] - R.path[i - 1].p[1]));
    var total = lengths[lengths.length - 1];
    function lang() { return document.documentElement.lang || 'en'; }
    function word(c) { return el.querySelector(c).textContent; }
    function ramp(t, a, b) { var p = Math.max(0, Math.min(1, (t - a) / (b - a))); return p * p * (3 - 2 * p); }
    function along(s) {
      for (var i = 1; i < R.path.length; i++) if (s <= lengths[i] || i === R.path.length - 1) {
        var a = R.path[i - 1].p, b = R.path[i].p, u = Math.max(0, Math.min(1, (s - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1)));
        return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], hdg: Math.atan2(b[0] - a[0], b[1] - a[1]), tack: R.path[i].tack };
      }
    }
    function paint(t, T) {
      if (!cv.fit()) return;
      var g = cv.ctx, W = cv.w, H = cv.h, narrow = W < 460, i;
      var cam = D.camera({ tx: 0, tz: 7.2, el: 0.98, az: 0, dist: 60, f: 60 * Math.min(W / 20.5, H / 16), cx: W / 2, cy: H * 0.52 });
      var P = function (p, y) { return cam(p[0], y || 0, p[1]); };
      var sea = g.createLinearGradient(0, 0, 0, H); sea.addColorStop(0, '#1f567d'); sea.addColorStop(1, '#08294a'); g.fillStyle = sea; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(122,180,224,.16)'; g.lineWidth = 1;
      for (i = -12; i <= 12; i += 2) { D.path(g, [cam(i, 0, -5), cam(i, 0, 21)]); g.stroke(); }
      for (i = -4; i <= 20; i += 2) { D.path(g, [cam(-12, 0, i), cam(12, 0, i)]); g.stroke(); }
      /* the isochrones, one every half hour */
      R.fronts.forEach(function (f, n) {
        var a = ramp(T, n * 0.8, n * 0.8 + 0.8); if (!a) return;
        var pts = f.map(function (p) { return P([START[0] + (p[0] - START[0]) * (0.85 + 0.15 * a), START[1] + (p[1] - START[1]) * (0.85 + 0.15 * a)]); });
        g.strokeStyle = 'rgba(108,196,242,' + (a * (0.9 - n * 0.06)).toFixed(2) + ')'; g.lineWidth = 2;
        /* break the line where two neighbours are far apart (behind the island) */
        g.beginPath(); pts.forEach(function (q, j) { if (j && Math.hypot(f[j][0] - f[j - 1][0], f[j][1] - f[j - 1][1]) < 1.6) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke();
        var m = pts[pts.length - 1]; if (a > 0.9 && n % 2) { g.font = '700 ' + (narrow ? 9 : 11) + 'px system-ui,sans-serif'; g.fillStyle = '#bfe6ff'; g.fillText('+' + (n + 1) * STEP + ' h', m[0] + 3, m[1]); }
      });
      /* the island in relief */
      var out = LAND.slice(); var s = 0; for (i = 0; i < out.length; i++) { var a = out[i], b = out[(i + 1) % out.length]; s += a[0] * b[1] - b[0] * a[1]; } if (s > 0) out.reverse();
      D.path(g, out.map(function (p) { return P([-1 + (p[0] + 1) * 1.14, 8 + (p[1] - 8) * 1.18]); }), true); g.fillStyle = 'rgba(100,190,200,.28)'; g.fill();
      D.prism(g, cam, out, 0, 0.3, [150, 132, 92], [112, 138, 96]);
      D.prism(g, cam, out.map(function (p) { return [-1.1 + (p[0] + 1.1) * 0.55, 8 + (p[1] - 8) * 0.55]; }), 0.3, 0.65, [118, 112, 80], [132, 156, 108]);
      /* the route found, and the boat sailing it */
      var drawP = ramp(T, R.fronts.length * 0.8 + 0.2, R.fronts.length * 0.8 + 2.2), sail = ramp(T, R.fronts.length * 0.8 + 2.4, R.fronts.length * 0.8 + 9);
      if (drawP > 0) {
        var line = [P(START)]; for (i = 1; i < R.path.length; i++) { if (lengths[i] <= total * drawP) line.push(P(R.path[i].p)); else { line.push(P(along(total * drawP).p)); break; } }
        g.strokeStyle = 'rgba(0,8,16,.45)'; g.lineWidth = 7; D.path(g, line.map(function (q) { return [q[0] + 3, q[1] + 4]; })); g.stroke();
        g.strokeStyle = '#f2b134'; g.lineWidth = 4; g.lineJoin = 'round'; D.path(g, line); g.stroke();
      }
      function pin(p, text, col, above) {
        var q = P(p); g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(q[0], q[1], 6, 0, 7); g.fill(); g.stroke();
        g.font = '700 ' + (narrow ? 11 : 13) + 'px system-ui,sans-serif'; var w = g.measureText(text).width + 14, y = q[1] + (above ? -38 : 24);
        g.fillStyle = 'rgba(6,22,38,.92)'; g.fillRect(q[0] - w / 2, y - 11, w, 22); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, q[0], y + 1); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      }
      var here = along(total * sail);
      var o = { cam: cam, pos: [here.p[0], 0, here.p[1]], hdg: here.hdg, scale: narrow ? 0.17 : 0.15, lod: 1, sails: 'up', tack: here.tack, ease: 0.3, heel: here.tack * 0.15 };
      pin(START, word('.n-start'), '#e8742a', false); pin(GOAL, word('.n-goal'), '#46dd9a', true);
      Y.cached(g, sprite, o, cv.k);
      var lab = P([-1.6, 8.2], 0.7); g.font = '700 ' + (narrow ? 11 : 13) + 'px system-ui,sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(word('.n-land'), lab[0], lab[1]);
      /* the wind */
      g.fillText(word('.n-wind') + ' ' + TWS + (lang() === 'fr' ? ' nds' : ' kn') + ' ↓', W - (narrow ? 52 : 68), 22); g.textAlign = 'left';
      /* the polar the route was computed with, and where the boat is on it */
      var r = narrow ? 34 : 52, ox = r * 0 + 14, oy = H - r - 16;
      g.fillStyle = 'rgba(6,22,38,.9)'; g.fillRect(6, oy - r - 10, r + 26, 2 * r + 22);
      g.strokeStyle = 'rgba(160,200,230,.3)'; g.lineWidth = 1; [3, 6].forEach(function (kn) { g.beginPath(); g.arc(ox, oy, kn / 7.5 * r, -Math.PI / 2, Math.PI / 2); g.stroke(); });
      g.strokeStyle = '#f2b134'; g.lineWidth = 2; g.beginPath(); for (i = 0; i <= 180; i += 3) { var an = i * Math.PI / 180, v = speed(i) / 7.5 * r; if (i) g.lineTo(ox + Math.sin(an) * v, oy - Math.cos(an) * v); else g.moveTo(ox, oy); } g.stroke();
      var twa = Math.abs(((here.hdg * 180 / Math.PI) + 540) % 360 - 180), v2 = speed(twa) / 7.5 * r, a2 = twa * Math.PI / 180;
      g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + Math.sin(a2) * v2, oy - Math.cos(a2) * v2); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(ox + Math.sin(a2) * v2, oy - Math.cos(a2) * v2, 3.5, 0, 7); g.fill();
      g.font = '600 ' + (narrow ? 9 : 10) + 'px system-ui,sans-serif'; g.fillStyle = '#cfe6f5'; g.fillText(Math.round(twa) + '°', ox + 4, oy + r + 7);
      var hm = Math.floor(R.hours) + ' h ' + ('0' + Math.round((R.hours % 1) * 60)).slice(-2);
      if (vh.textContent !== hm) vh.textContent = hm;
      stage.classList.toggle('found', drawP > 0.99);
    }
    var cycle = R.fronts.length * 0.8 + 11;
    var api = {
      still: cycle - 3,
      draw: function (t) {
        this.t = t;
        var T = D.REDUCE ? R.fronts.length * 0.8 + 5 : t % cycle;
        if (!D.REDUCE && t > drawn && t - drawn < 0.03) return;
        drawn = t; paint(t, T);
      }
    };
    window.addEventListener('resize', function () { drawn = -9; if (api.t != null) api.draw(api.t); });
    document.addEventListener('norohe:lang', function () { drawn = -9; if (api.t != null) api.draw(api.t); });
    return api;
  };
})();
