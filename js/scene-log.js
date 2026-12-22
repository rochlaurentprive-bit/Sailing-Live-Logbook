/* NOROHE logbook page: a passage writing itself: the track on a chart in relief, and the trip sheet filling in. */
(function () {
  'use strict';
  var D = window.NHdepth, Y = window.NHboat; if (!D || !Y) return;
  var WAY = [[-7.6, -4.6], [-5.2, -3.4], [-3.2, -1.2], [-4.4, 1.8], [-0.6, 3.4], [2.6, 0.4], [5.4, 2.0], [6.6, 4.4]];
  var AT = [0, 0.14, 0.29, 0.5, 0.82, 1];
  var LANDS = [[[-10, -0.6], [-7.4, 0.2], [-6.2, 3.4], [-7.4, 6.6], [-10, 6.6]], [[1.4, -6], [2.6, -3], [5.6, -2.2], [10, -2.8], [10, -6]], [[7.4, 3], [8.4, 5], [7.8, 7], [10, 7], [10, 2.2]], [[-0.4, -0.4], [0.9, -0.1], [1.0, 1.0], [-0.2, 1.2], [-0.9, 0.5]]];
  var len = [0]; for (var i = 1; i < WAY.length; i++) len.push(len[i - 1] + Math.hypot(WAY[i][0] - WAY[i - 1][0], WAY[i][1] - WAY[i - 1][1]));
  var TOTAL = len[len.length - 1];
  function along(u) {
    var s = u * TOTAL;
    for (var i = 1; i < WAY.length; i++) if (s <= len[i] || i === WAY.length - 1) {
      var a = WAY[i - 1], b = WAY[i], v = Math.max(0, Math.min(1, (s - len[i - 1]) / (len[i] - len[i - 1])));
      return { p: [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v], i: i, hdg: Math.atan2(b[0] - a[0], b[1] - a[1]) };
    }
  }

  (window.NH3d = window.NH3d || {}).log = function (el) {
    var cv = D.canvas(el.querySelector('canvas'), 1.5), sprite = {}, drawn = -9, shown = -1;
    var items = Array.prototype.slice.call(el.querySelectorAll('.entries li'));
    var T = {}; ['cog', 'sog', 'tws', 'depth', 'press', 'log', 'nm', 'dur'].forEach(function (k) { T[k] = el.querySelector('.t-' + k); });
    function lang() { return document.documentElement.lang || 'en'; }
    function loc(s) { return lang() === 'en' ? s : s.replace('.', ','); }
    function txt(e, s) { if (e && e.textContent !== s) e.textContent = s; }
    function minutes(s) { var a = s.split(':'); return +a[0] * 60 + +a[1]; }

    function paint(t, u) {
      var last = 0; items.forEach(function (li, i) { var on = u >= AT[i] - 0.001; li.classList.toggle('on', on); if (on) last = i; });
      items.forEach(function (li, i) { li.classList.toggle('cur', i === last); });
      var v = items[last].getAttribute('data-v').split(',');       /* course, speed, wind, depth, pressure, distance */
      txt(T.cog, v[0]); txt(T.sog, loc(v[1])); txt(T.tws, v[2]); txt(T.depth, loc(v[3])); txt(T.press, v[4]); txt(T.log, loc(v[5]));
      [T.sog, T.tws].forEach(function (e) { txt(e.parentNode.querySelector('i'), lang() === 'fr' ? 'nds' : 'kn'); });
      var dur = minutes(items[last].querySelector('time').textContent) - minutes('10:02');
      txt(T.nm, loc(v[5])); txt(T.dur, Math.floor(dur / 60) + ' h ' + ('0' + dur % 60).slice(-2));
      if (!cv.fit()) return;
      var g = cv.ctx, W = cv.w, H = cv.h, narrow = W < 420, i;
      var cam = D.camera({ tx: 0, tz: 0, el: 0.95, az: -0.08, dist: 45, f: 45 * Math.min(W / 17.6, H / 11.5), cx: W / 2, cy: H * 0.52 });
      var P = function (p, y) { return cam(p[0], y || 0, p[1]); };
      var sea = g.createLinearGradient(0, 0, 0, H); sea.addColorStop(0, '#1d547b'); sea.addColorStop(1, '#08294a'); g.fillStyle = sea; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(122,180,224,.17)'; g.lineWidth = 1;
      for (i = -12; i <= 12; i += 2) { D.path(g, [cam(i, 0, -8), cam(i, 0, 10)]); g.stroke(); }
      for (i = -8; i <= 10; i += 2) { D.path(g, [cam(-12, 0, i), cam(12, 0, i)]); g.stroke(); }
      LANDS.forEach(function (poly) {
        var o = poly.slice(), s = 0, k; for (k = 0; k < o.length; k++) { var a = o[k], b = o[(k + 1) % o.length]; s += a[0] * b[1] - b[0] * a[1]; } if (s > 0) o.reverse();
        D.path(g, o.map(function (p) { return P(p); }), true); g.strokeStyle = 'rgba(110,200,215,.35)'; g.lineWidth = 12; g.lineJoin = 'round'; g.stroke();
        D.prism(g, cam, o, 0, 0.35, [160, 140, 96], [106, 134, 92]);
      });
      var here = along(u), line = [];
      for (i = 0; i < here.i; i++) line.push(P(WAY[i])); line.push(P(here.p));
      g.setLineDash([4, 7]); g.strokeStyle = 'rgba(235,245,255,.35)'; g.lineWidth = 2; D.path(g, WAY.map(function (p) { return P(p); })); g.stroke(); g.setLineDash([]);
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.strokeStyle = 'rgba(0,8,16,.45)'; g.lineWidth = 7; D.path(g, line.map(function (q) { return [q[0] + 3, q[1] + 4]; })); g.stroke();
      g.strokeStyle = '#e8742a'; g.lineWidth = 4.5; D.path(g, line); g.stroke();
      var o = { cam: cam, pos: [here.p[0], 0, here.p[1]], hdg: here.hdg, scale: narrow ? 0.14 : 0.12, lod: 1, sails: u > 0.14 && u < 0.99 ? 'up' : 'down', tack: here.i % 2 ? 1 : -1, ease: 0.35, heel: 0 };
      /* numbered pins, one per line of the logbook */
      var r = narrow ? 10 : 13;
      g.font = '800 ' + (narrow ? 11 : 13) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      AT.forEach(function (a, i) {
        if (u < a - 0.001) return;
        var q = P(along(a).p), age = Math.min(1, (u - a) * 14 + 0.3), top = q[1] - 26 * age;
        g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; D.path(g, [q, [q[0], top]]); g.stroke();
        g.fillStyle = i === last ? '#ffd27a' : '#f2b134'; g.strokeStyle = '#fff'; g.lineWidth = i === last ? 2.5 : 1.5; g.beginPath(); g.arc(q[0], top - r * 0.6, r * (i === last ? 1.18 : 1), 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#0b2338'; g.fillText(String(i + 1), q[0], top - r * 0.6 + 0.5);
      });
      g.textAlign = 'left';
      Y.cached(g, sprite, o, cv.k);
    }
    var api = {
      still: 20,
      draw: function (t) {
        this.t = t;
        var T0 = t % 15, u = D.REDUCE ? 1 : Math.max(0, Math.min(1, (T0 - 0.4) / 12));
        if (!D.REDUCE && t > drawn && t - drawn < 0.03) return;
        drawn = t; paint(t, u);
      }
    };
    window.addEventListener('resize', function () { drawn = -9; if (api.t != null) api.draw(api.t); });
    document.addEventListener('norohe:lang', function () { drawn = -9; if (api.t != null) api.draw(api.t); });
    return api;
  };
})();
