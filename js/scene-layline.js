/* NOROHE weather page: laylines. Metres, north (away) is where the wind comes from. The boat beats at 42 degrees to
   the true wind; the laylines are the two lines through the mark at that angle: reach one and a single tack makes it. */
(function () {
  'use strict';
  var D = window.NHdepth, Y = window.NHboat; if (!D || !Y) return;
  var A = 42 * Math.PI / 180, S = Math.sin(A), C = Math.cos(A), L1 = 150, L2 = 130, SPEED = 16, CYCLE = 22;
  var M = [0, 0], K = [L2 * S, -L2 * C], P0 = [K[0] - L1 * S, K[1] - L1 * C];          /* mark, tack point, start */
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(p) { p = clamp(p); return p * p * (3 - 2 * p); }
  function at(d) {
    if (d < L1) return [P0[0] + d * S, P0[1] + d * C];
    var q = Math.min(L2, d - L1); return [K[0] - q * S, K[1] + q * C];
  }

  (window.NH3d = window.NH3d || {}).layline = function (el) {
    var cv = D.canvas(el.querySelector('canvas'), 1.5), stage = el.querySelector('.stage3d'), sprite = {}, drawn = -9;
    var says = Array.prototype.slice.call(el.querySelectorAll('.ll')), vm = el.querySelector('.v-min');
    function txt(e, s) { if (e.textContent !== s) e.textContent = s; }
    function lang() { return document.documentElement.lang || 'en'; }

    function paint(t, d) {
      if (!cv.fit()) return;
      var g = cv.ctx, W = cv.w, H = cv.h, narrow = W < 460, i;
      var cam = D.camera({ tx: -2, tz: -92, el: 0.82, az: 0, dist: 520, f: 520 * W / (narrow ? 200 : 232), cx: W / 2, cy: H * 0.54 });
      var P = function (p, y) { return cam(p[0], y || 0, p[1]); };
      var sea = g.createLinearGradient(0, 0, 0, H); sea.addColorStop(0, '#2a5e84'); sea.addColorStop(0.3, '#10436a'); sea.addColorStop(1, '#072540'); g.fillStyle = sea; g.fillRect(0, 0, W, H);
      /* waves lined up across the wind, running down towards the viewer */
      g.lineCap = 'round';
      for (i = 0; i < (D.lite ? 70 : 170); i++) {
        var z = 90 - ((i * 7.7 + t * 6) % 340), x = ((i * 0.6180339) % 1) * 300 - 150, a = 0.5 + 0.5 * Math.sin(t * 1.6 + i * 2.1);
        var p0 = cam(x - 5, 0, z), p1 = cam(x, 2 * a, z), p2 = cam(x + 5, 0, z);
        g.strokeStyle = 'rgba(180,228,255,' + (0.04 + 0.16 * a).toFixed(3) + ')'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(p0[0], p0[1]); g.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]); g.stroke();
      }
      var tacked = d >= L1, near = d > L1 - 14 && d < L1 + 18;
      /* the two laylines, from the mark downwind */
      [[1, '70,221,154'], [-1, '255,107,92']].forEach(function (s) {
        var end = [s[0] * S * 420, -C * 420], hot = s[0] > 0 && near;
        g.strokeStyle = 'rgba(' + s[1] + ',.22)'; g.lineWidth = hot ? 16 : 9; D.path(g, [P(M), P(end)]); g.stroke();
        g.strokeStyle = 'rgb(' + s[1] + ')'; g.lineWidth = hot ? 4.5 : 2.5; g.setLineDash([12, 8]); g.lineDashOffset = -t * 18; D.path(g, [P(M), P(end)]); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
      });
      /* the sector from which the mark is fetched on one tack */
      D.path(g, [P(M), P([S * 420, -C * 420]), P([-S * 420, -C * 420])], true); g.fillStyle = 'rgba(255,210,90,.06)'; g.fill();
      /* track sailed, and the way still to go */
      var done = [P(P0)]; if (tacked) done.push(P(K)); var here = at(d); done.push(P(here));
      g.strokeStyle = 'rgba(235,245,255,.85)'; g.lineWidth = 3; D.path(g, done); g.stroke();
      g.setLineDash([3, 7]); g.strokeStyle = 'rgba(235,245,255,.55)'; g.lineWidth = 2; D.path(g, tacked ? [P(here), P(M)] : [P(here), P(K), P(M)]); g.stroke(); g.setLineDash([]);
      /* the wind */
      for (i = 0; i < 9; i++) {
        var u = (t * 0.22 + i * 0.37) % 1, wx = -105 + i * 26, wz = 55 - u * 200, q0 = cam(wx, 14, wz), q1 = cam(wx, 14, wz - 26);
        var lg = g.createLinearGradient(q0[0], q0[1], q1[0], q1[1]); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(255,255,255,' + (0.5 * Math.sin(u * Math.PI)).toFixed(3) + ')'); g.strokeStyle = lg; g.lineWidth = 2; D.path(g, [q0, q1]); g.stroke();
      }
      /* the mark: an inflatable buoy */
      var base = P(M), top = P(M, 17), r = (top[1] - base[1]) * -0.42;
      g.fillStyle = 'rgba(0,10,20,.4)'; g.beginPath(); g.ellipse(base[0] + r * 0.6, base[1] + r * 0.3, r * 1.3, r * 0.45, 0, 0, 7); g.fill();
      var bg = g.createLinearGradient(base[0] - r, 0, base[0] + r, 0); bg.addColorStop(0, '#ffd27a'); bg.addColorStop(0.45, '#f0901e'); bg.addColorStop(1, '#9a4c08');
      g.fillStyle = bg; g.beginPath(); g.moveTo(base[0] - r, base[1]); g.lineTo(base[0] - r * 0.62, top[1] + r * 0.4); g.quadraticCurveTo(base[0], top[1] - r * 0.5, base[0] + r * 0.62, top[1] + r * 0.4); g.lineTo(base[0] + r, base[1]); g.quadraticCurveTo(base[0], base[1] + r * 0.6, base[0] - r, base[1]); g.fill();
      /* the boat: port tack going up to the layline, then starboard tack to the mark */
      var turn = ease((d - L1 + 7) / 16), hdg = A - 2 * A * turn, ease2 = 0.14 * Math.abs(1 - 2 * turn) + 0.02, tack = turn < 0.5 ? 1 : -1;
      var o = { cam: cam, pos: [here[0], 0, here[1]], hdg: hdg, scale: narrow ? 3.6 : 3.2, lod: D.lite ? 1 : 2, sails: 'up', tack: tack, ease: ease2, heel: tack * 0.2 * Math.abs(1 - 2 * turn), key: Math.round(turn * 10) };
      /* wake */
      var wk = [], wk2 = [];
      for (i = 0; i <= 10; i++) { var wd = d - 9 - i * 2.6; if (wd < 0) break; var p = at(wd), w = 2 + i * 0.7, hh = wd < L1 ? A : -A; wk.push(P([p[0] + Math.cos(hh) * w, p[1] - Math.sin(hh) * w])); wk2.push(P([p[0] - Math.cos(hh) * w, p[1] + Math.sin(hh) * w])); }
      if (wk.length > 1) { g.fillStyle = 'rgba(220,242,255,.22)'; D.path(g, wk.concat(wk2.reverse()), true); g.fill(); }
      D.path(g, Y.outline(o).map(function (p) { return cam(p[0] + 2, 0, p[1] - 2); }), true); g.fillStyle = 'rgba(0,10,20,.4)'; g.fill();
      Y.cached(g, sprite, o, cv.k);
      /* names */
      g.font = '700 ' + (narrow ? 11 : 13) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      function chip(text, x, y, col) { var w = g.measureText(text).width + 14; g.fillStyle = 'rgba(6,22,38,.9)'; g.fillRect(x - w / 2, y - 11, w, 22); g.fillStyle = col; g.fillText(text, x, y + 1); }
      chip(el.querySelector('.n-mark').textContent, top[0] + r * 3.4, top[1], '#ffd98a');
      var wt = el.querySelector('.n-wind').textContent; chip(wt + ' ↓', W * 0.86, 20, '#fff');
      var l = P([S * 62, -C * 62]); chip('42°', l[0] + 26, l[1] - 4, '#7ef0b9');
      g.textAlign = 'left';

      var state = near ? 1 : tacked ? 2 : 0;
      says.forEach(function (e, j) { e.hidden = j !== state; });
      if (state === 0) txt(vm, Math.max(1, Math.ceil((L1 - d) / L1 * 5)) + ' min');
      stage.classList.toggle('now', state === 1);
    }

    var api = {
      still: 7,
      draw: function (t) {
        this.t = t;
        var T = D.REDUCE ? 7 : t % CYCLE, d = Math.min(L1 + L2 - 10, T * SPEED);
        if (!D.REDUCE && t > drawn && t - drawn < 0.03) return;
        drawn = t; paint(D.REDUCE ? 0 : t, d);
      }
    };
    window.addEventListener('resize', function () { drawn = -9; if (api.t != null) api.draw(api.t); });
    document.addEventListener('norohe:lang', function () { drawn = -9; if (api.t != null) api.draw(api.t); });
    return api;
  };
})();
