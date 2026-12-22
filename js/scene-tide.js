/* NOROHE weather page: water under the keel. The boat (js/boat.js) in section, the tide as a cosine of the semi-diurnal
   period, and the tide curve drawn as the app draws it (48 h, PM/BM, mean sea level as zero). */
(function () {
  'use strict';
  var D = window.NHdepth, Y = window.NHboat; if (!D || !Y) return;
  var PERIOD = 12.42, AMP = 2.1, BED = 4.4, DRAFT = 1.95, ALARM = 0.5, NOW0 = 8, PM0 = 7.1;   /* hours, metres */
  function level(h) { return AMP * Math.cos((h - PM0) / PERIOD * 6.283185); }
  function hhmm(h) { var m = Math.round(((h % 24) + 24) % 24 * 60) % 1440; return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }

  (window.NH3d = window.NH3d || {}).tide = function (el) {
    var cv = D.canvas(el.querySelector('canvas'), 1.5), stage = el.querySelector('.stage3d');
    var slider = el.querySelector('[data-in=hour]'), out = el.querySelector('.o-hour'), vu = el.querySelector('.v-uk'), vl = el.querySelector('.v-low'), vt = el.querySelector('.v-lowt');
    var sprite = {}, user = null, drawn = -9, api;
    function lang() { return document.documentElement.lang || 'en'; }
    function num(v, d) { var s = v.toFixed(d == null ? 1 : d); return lang() === 'en' ? s : s.replace('.', ','); }
    function txt(e, s) { if (e.textContent !== s) e.textContent = s; }

    function paint(t, hour) {
      if (!cv.fit()) return;
      var g = cv.ctx, W = cv.w, H = cv.h, narrow = W < 460, i, x;
      var sh = Math.round(H * 0.6), h = level(hour), depth = BED + h, uk = depth - DRAFT;
      var m = Math.min(W / 22, (sh - 14) / (Y.HEAD + AMP + BED + 0.6));                  /* pixels per metre */
      var msl = sh - 16 - BED * m, sea = msl - h * m, bed = sh - 16, cx = W * (narrow ? 0.5 : 0.44);
      var sky = g.createLinearGradient(0, 0, 0, sea); sky.addColorStop(0, '#08213a'); sky.addColorStop(1, '#2a628a'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
      var wg = g.createLinearGradient(0, sea, 0, bed); wg.addColorStop(0, '#1b7099'); wg.addColorStop(1, '#0a2f4c'); g.fillStyle = wg; g.fillRect(0, sea, W, sh - sea);
      var ground = function (x) { return bed + Math.sin(x * 0.02) * 2.5 + Math.sin(x * 0.085) * 1.3; };
      var sg = g.createLinearGradient(0, bed - 4, 0, sh); sg.addColorStop(0, '#9a8a62'); sg.addColorStop(1, '#4a432f');
      g.fillStyle = sg; g.beginPath(); g.moveTo(0, sh); for (x = 0; x <= W; x += 6) g.lineTo(x, ground(x)); g.lineTo(W, sh); g.fill();
      /* high and low water marks */
      g.setLineDash([3, 5]); g.strokeStyle = 'rgba(200,232,255,.45)'; g.lineWidth = 1;
      [AMP, -AMP].forEach(function (v) { g.beginPath(); g.moveTo(0, msl - v * m); g.lineTo(W, msl - v * m); g.stroke(); }); g.setLineDash([]);
      var bob = Math.sin(t * 1.4) * 1.2, side = function (x, y, z) { return [cx + x * m, sea - y * m + bob, m, z]; };
      Y.cached(g, sprite, { cam: side, pos: [0, 0, 0], hdg: Math.PI / 2, sails: 'down', keel: true, lod: D.lite ? 1 : 2, key: Math.round(m * 100) }, cv.k);
      var swell = function (x) { return sea + Math.sin(x * 0.045 + t * 1.8) * 1.6; };
      g.fillStyle = 'rgba(30,115,155,.24)'; g.beginPath(); for (x = 0; x <= W; x += 6) g.lineTo(x, swell(x)); g.lineTo(W, bed - 5); g.lineTo(0, bed - 5); g.fill();
      g.strokeStyle = '#a8e0ff'; g.lineWidth = 1.6; g.beginPath(); for (x = 0; x <= W; x += 6) g.lineTo(x, swell(x)); g.stroke();
      /* what is left under the keel */
      var keel = sea + DRAFT * m + bob, col = uk < ALARM ? '#ff8a7c' : '#ffd98a', dx = cx + 1.6 * m;
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 2.5; g.beginPath(); g.moveTo(dx, keel); g.lineTo(dx, bed); g.moveTo(dx - 7, keel); g.lineTo(dx + 7, keel); g.moveTo(dx - 7, bed); g.lineTo(dx + 7, bed); g.stroke();
      g.font = '800 ' + (narrow ? 14 : 18) + 'px system-ui,sans-serif'; g.textBaseline = 'middle';
      var lab = num(uk) + ' m', lw = g.measureText(lab).width + 14, ly = Math.min(bed - 14, (keel + bed) / 2);
      g.fillStyle = 'rgba(6,22,38,.92)'; g.fillRect(dx + 11, ly - 12, lw, 24); g.fillStyle = col; g.fillText(lab, dx + 18, ly + 1);

      /* the app's tide chart */
      var top = sh + 8, ch = H - top - 6, L = 34, R = 10, a = NOW0 - 6, b = NOW0 + 30, mn = -AMP - 1.4, mx = AMP + 1.3;
      g.fillStyle = '#0b2438'; g.fillRect(0, sh, W, H - sh);
      var X = function (v) { return L + (v - a) / (b - a) * (W - L - R); }, Yc = function (v) { return top + (mx - v) / (mx - mn) * (ch - 16); };
      g.font = '600 ' + (narrow ? 10 : 11) + 'px system-ui,sans-serif'; g.textAlign = 'right';
      for (i = -2; i <= 2; i++) { g.strokeStyle = 'rgba(120,190,235,.22)'; g.lineWidth = i ? 0.7 : 1.6; g.beginPath(); g.moveTo(L, Yc(i)); g.lineTo(W - R, Yc(i)); g.stroke(); g.fillStyle = '#8fb0c8'; g.fillText((i > 0 ? '+' : i < 0 ? '−' : '') + Math.abs(i), L - 6, Yc(i)); }
      g.textAlign = 'center';
      for (i = Math.ceil(a / 6) * 6; i <= b; i += 6) { g.strokeStyle = 'rgba(120,190,235,.2)'; g.setLineDash(i % 24 ? [2, 3] : []); g.lineWidth = 1; g.beginPath(); g.moveTo(X(i), top); g.lineTo(X(i), Yc(mn)); g.stroke(); g.fillStyle = '#8fb0c8'; g.fillText((i % 24) + 'h', X(i), Yc(mn) + 9); }
      g.setLineDash([]);
      g.beginPath(); for (i = 0; i <= 120; i++) { var v = a + (b - a) * i / 120; if (i) g.lineTo(X(v), Yc(level(v))); else g.moveTo(X(v), Yc(level(v))); }
      g.strokeStyle = '#4fb3e8'; g.lineWidth = 2.4; g.stroke(); g.lineTo(X(b), Yc(mn)); g.lineTo(X(a), Yc(mn)); g.closePath(); g.fillStyle = 'rgba(79,179,232,.16)'; g.fill();
      for (i = -2; i < 8; i++) {
        var e = PM0 + i * PERIOD / 2, up = i % 2 === 0; if (e < a + 0.5 || e > b - 0.5) continue;
        var ex = X(e), ey = Yc(level(e)); g.fillStyle = '#0b2438'; g.strokeStyle = '#4fb3e8'; g.lineWidth = 2; g.beginPath(); g.arc(ex, ey, 3.5, 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#eaf6ff'; g.font = '700 ' + (narrow ? 10 : 12) + 'px system-ui,sans-serif'; g.fillText(hhmm(e), ex, ey + (up ? -9 : 12));
      }
      var nx = X(hour); g.strokeStyle = '#f2b134'; g.setLineDash([4, 3]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(nx, top); g.lineTo(nx, Yc(mn)); g.stroke(); g.setLineDash([]); g.fillStyle = '#f2b134'; g.beginPath(); g.arc(nx, Yc(h), 5, 0, 7); g.fill();
      g.textAlign = 'left';

      /* next low water from the hour shown */
      var low = PM0 + PERIOD / 2; while (low < hour) low += PERIOD; while (low - PERIOD >= hour) low -= PERIOD;
      var ukl = BED - AMP - DRAFT;
      txt(vu, num(uk) + ' m'); txt(vl, num(ukl) + ' m'); txt(vt, hhmm(low)); txt(out, hhmm(hour));
      stage.classList.toggle('alarm', uk < ALARM + 0.02);
    }

    api = {
      still: 6,
      draw: function (t) {
        this.t = t;
        var hour = user != null ? user : D.REDUCE ? NOW0 : NOW0 + (t % 22) / 22 * 14;
        if (user == null) slider.value = Math.round(hour * 4) / 4;
        if (!D.REDUCE && t > drawn && t - drawn < 0.03) return;
        drawn = t; paint(D.REDUCE ? 0 : t, hour);
      }
    };
    slider.addEventListener('input', function () { user = +slider.value; drawn = -9; api.draw(api.t || 0); });
    window.addEventListener('resize', function () { drawn = -9; if (api.t != null) api.draw(api.t); });
    document.addEventListener('norohe:lang', function () { drawn = -9; if (api.t != null) api.draw(api.t); });
    return api;
  };
})();
