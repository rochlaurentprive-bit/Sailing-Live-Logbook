/* NOROHE safety page: man overboard, in relief. Metres, north away from the viewer. The boat (js/boat.js) sails on;
   the mark stays where the red button was held. Distance and return bearing are computed from the two positions. */
(function () {
  'use strict';
  var D = window.NHdepth, Y = window.NHboat; if (!D || !Y) return;
  var CYCLE = 12.4, SPEED = 3;                                                     /* metres a second, about 6 knots */
  function track(T) { return [-20 + T * SPEED, 3 + Math.sin(T * 0.34) * 2.6]; }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  (window.NH3d = window.NH3d || {}).mob = function (el) {
    var cv = D.canvas(el.querySelector('canvas'), 1.5), stage = el.querySelector('.stage3d'), sprite = {};
    var btn = el.querySelector('.mobbtn'), ring = el.querySelector('.mobfill'), vd = el.querySelector('.v-d'), vb = el.querySelector('.v-b');
    var mark = null, user = false, now = 0, timer = 0, t1 = 0, drawn = -9, api;
    function txt(e, s) { if (e.textContent !== s) e.textContent = s; }
    function overboard(T) { var q = track(T); return [q[0] - 1.2, q[1] - 3.6]; }            /* over the lee rail: beside the wake, never under the hull */
    function drop() { mark = { p: overboard(now % CYCLE), t: now }; el.classList.add('marked'); if (navigator.vibrate) { try { navigator.vibrate(80); } catch (e) { } } }
    function down(e) {
      if (e.type === 'keydown' && e.key !== ' ' && e.key !== 'Enter') return;
      if (e.type === 'keydown') e.preventDefault();
      if (timer) return;
      user = true; mark = null; el.classList.remove('marked'); btn.classList.add('holding'); t1 = Date.now();
      timer = setTimeout(function () { drop(); timer = 0; btn.classList.remove('holding'); drawn = -9; if (D.REDUCE) api.draw(now, 0); }, 1000);
    }
    function up() { if (timer) { clearTimeout(timer); timer = 0; } btn.classList.remove('holding'); }
    btn.addEventListener('pointerdown', down); btn.addEventListener('keydown', down);
    ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur'].forEach(function (n) { btn.addEventListener(n, up); });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    function paint(t) {
      if (t > drawn && t - drawn < 0.03) return;                                   /* thirty pictures a second */
      if (!cv.fit()) return;
      drawn = t;
      var g = cv.ctx, W = cv.w, H = cv.h, narrow = W < 500, i;
      var T = t % CYCLE, b = track(T), ahead = track(T + 0.2), hdg = Math.atan2(ahead[0] - b[0], ahead[1] - b[1]);
      var cam = D.camera({ tx: narrow && mark ? (mark.p[0] + b[0]) / 2 * 0.6 : 0, tz: 4, el: 0.42, az: 0, dist: 75, f: 75 * W / (narrow ? 34 : 52), cx: W / 2, cy: H * 0.66 });
      var horizon = cam(0, 0, 900)[1];
      var sky = g.createLinearGradient(0, 0, 0, Math.max(1, horizon)); sky.addColorStop(0, '#06192e'); sky.addColorStop(1, '#2b5a7e'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
      var sea = g.createLinearGradient(0, horizon, 0, H); sea.addColorStop(0, '#2d6288'); sea.addColorStop(0.25, '#11456b'); sea.addColorStop(1, '#062238'); g.fillStyle = sea; g.fillRect(0, horizon, W, H - horizon);
      /* swell, moving towards the viewer */
      g.lineCap = 'round';
      for (i = 0; i < (D.lite ? 70 : 190); i++) {
        var z = 70 - ((i * 1.93 + t * 1.3) % 95), x = ((i * 0.6180339) % 1) * 90 - 45, a = 0.5 + 0.5 * Math.sin(t * 1.7 + i * 2.1);
        var p0 = cam(x - 1.1, 0, z), p1 = cam(x, 0.5 * a, z), p2 = cam(x + 1.1, 0, z);
        g.strokeStyle = 'rgba(175,225,255,' + (0.05 + 0.2 * a).toFixed(3) + ')'; g.lineWidth = Math.max(0.6, p1[2] * 0.09); g.beginPath(); g.moveTo(p0[0], p0[1]); g.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]); g.stroke();
      }
      /* wake behind the boat */
      var left = [], right = [];
      for (i = 0; i <= 14; i++) { var tt = T - i * 0.28; if (tt < 0) break; var q = track(tt), w = 0.8 + i * 0.22; left.push(cam(q[0] - 4.5, 0, q[1] + w)); right.push(cam(q[0] - 4.5, 0, q[1] - w)); }
      if (left.length > 1) { var wg = g.createLinearGradient(left[0][0], 0, left[left.length - 1][0], 0); wg.addColorStop(0, 'rgba(225,244,255,.5)'); wg.addColorStop(1, 'rgba(225,244,255,0)'); g.fillStyle = wg; D.path(g, left.concat(right.reverse()), true); g.fill(); }

      function boat() {
        var o = { cam: cam, pos: [b[0], 0, b[1]], hdg: hdg, sails: 'up', tack: -1, ease: 0.42, heel: -0.1, lod: D.lite ? 1 : 2, scale: 1 };
        D.path(g, Y.outline(o).map(function (p) { return cam(p[0] + 0.8, 0, p[1] - 0.8); }), true); g.fillStyle = 'rgba(0,10,20,.45)'; g.fill();
        Y.cached(g, sprite, o, cv.k);
      }
      function casualty() {
        var m = mark.p, bob = Math.sin(t * 2.4) * 0.12, P = function (x, y, z) { return cam(m[0] + x, y + bob, m[1] + z); }, c = P(0, 0, 0), s = c[2];
        for (i = 0; i < 3; i++) { var u = (t * 0.5 + i / 3) % 1, pts = []; for (var j = 0; j < 40; j++) pts.push(cam(m[0] + Math.cos(j / 40 * 6.2832) * (0.8 + u * 3), 0, m[1] + Math.sin(j / 40 * 6.2832) * (0.8 + u * 3))); g.strokeStyle = 'rgba(255,120,104,' + (0.8 * (1 - u)).toFixed(2) + ')'; g.lineWidth = 2; D.path(g, pts, true); g.stroke(); }
        /* the casualty, drawn large enough to be seen: lifejacket collar, head, waving arm */
        var k = s * (narrow ? 1.5 : 1.25);
        g.save(); g.translate(c[0], c[1] - bob * s);
        var wave = Math.sin(t * 6) * 0.3, skin = '#f1c7a0';
        /* foam where the body breaks the surface */
        g.strokeStyle = 'rgba(235,248,255,.75)'; g.lineWidth = 0.1 * k; g.beginPath(); g.ellipse(0, 0.02 * k, 1.25 * k, 0.3 * k, 0, 0, 7); g.stroke();
        g.fillStyle = 'rgba(8,30,52,.35)'; g.beginPath(); g.ellipse(0, 0.02 * k, 1.1 * k, 0.24 * k, 0, 0, 7); g.fill();
        g.lineCap = 'round'; g.lineJoin = 'round';
        /* far arm keeping afloat, near arm raised and waving (jacket sleeve, then the hand) */
        g.strokeStyle = '#c9531b'; g.lineWidth = 0.3 * k; g.beginPath(); g.moveTo(-0.5 * k, -0.35 * k); g.quadraticCurveTo(-1.0 * k, -0.3 * k, -1.2 * k, 0); g.stroke();
        g.beginPath(); g.moveTo(0.5 * k, -0.45 * k); g.quadraticCurveTo(1.0 * k, -0.8 * k, (0.95 + wave * 0.6) * k, -1.45 * k); g.stroke();
        g.fillStyle = skin; g.beginPath(); g.arc((0.95 + wave * 0.75) * k, -1.68 * k, 0.17 * k, 0, 7); g.fill(); g.beginPath(); g.arc(-1.22 * k, 0, 0.14 * k, 0, 7); g.fill();
        /* inflated lifejacket: two lobes round the neck, reflective bands, light */
        var jg = g.createLinearGradient(0, -0.8 * k, 0, 0.1 * k); jg.addColorStop(0, '#ff9a4a'); jg.addColorStop(1, '#d85a17'); g.fillStyle = jg;
        g.beginPath(); g.moveTo(-0.72 * k, 0.02 * k); g.quadraticCurveTo(-0.85 * k, -0.75 * k, -0.3 * k, -0.78 * k); g.quadraticCurveTo(0, -0.5 * k, 0.3 * k, -0.78 * k); g.quadraticCurveTo(0.85 * k, -0.75 * k, 0.72 * k, 0.02 * k); g.quadraticCurveTo(0, 0.2 * k, -0.72 * k, 0.02 * k); g.fill();
        g.strokeStyle = '#ffe27a'; g.lineWidth = 0.09 * k; g.beginPath(); g.moveTo(-0.62 * k, -0.3 * k); g.lineTo(-0.2 * k, -0.36 * k); g.moveTo(0.2 * k, -0.36 * k); g.lineTo(0.62 * k, -0.3 * k); g.stroke();
        var blink = 0.5 + 0.5 * Math.sin(t * 9); g.fillStyle = 'rgba(255,255,255,' + (0.35 + 0.65 * blink).toFixed(2) + ')'; g.beginPath(); g.arc(-0.48 * k, -0.62 * k, (0.07 + 0.05 * blink) * k, 0, 7); g.fill();
        /* neck, head, hair, face turned to the boat */
        g.fillStyle = skin; g.fillRect(-0.13 * k, -0.82 * k, 0.26 * k, 0.2 * k); g.beginPath(); g.arc(0, -1.08 * k, 0.36 * k, 0, 7); g.fill();
        g.fillStyle = '#4a2e1e'; g.beginPath(); g.arc(0, -1.14 * k, 0.37 * k, Math.PI * 0.98, Math.PI * 2.02); g.quadraticCurveTo(0.1 * k, -1.2 * k, -0.36 * k, -1.13 * k); g.fill();
        g.fillStyle = '#2a1a12'; g.beginPath(); g.arc(-0.13 * k, -1.05 * k, 0.04 * k, 0, 7); g.arc(0.13 * k, -1.05 * k, 0.04 * k, 0, 7); g.fill();
        g.strokeStyle = '#7a3b2a'; g.lineWidth = 0.05 * k; g.beginPath(); g.ellipse(0, -0.92 * k, 0.08 * k, 0.06 * k, 0, 0, 7); g.stroke();
        g.restore();
        /* the mark saved by the app: a pin standing over the place */
        var top = cam(m[0], 7.5, m[1]), foot = cam(m[0], 2.6, m[1]);
        g.setLineDash([3, 4]); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.4; D.path(g, [foot, top]); g.stroke(); g.setLineDash([]);
        var r = narrow ? 17 : 24; g.fillStyle = '#d6301f'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(top[0], top[1] - r, r, 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#fff'; g.font = '800 ' + (narrow ? 10 : 13) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('MOB', top[0], top[1] - r); g.textAlign = 'left';
      }
      if (mark) {
        /* way back, from the boat to the mark */
        var A = cam(b[0], 0.1, b[1]), B = cam(mark.p[0], 0.1, mark.p[1]), an = Math.atan2(B[1] - A[1], B[0] - A[0]);
        g.strokeStyle = '#f2b134'; g.lineWidth = 3; g.setLineDash([10, 8]); g.lineDashOffset = -t * 30; D.path(g, [A, B]); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
        for (i = 1; i <= 3; i++) { var u = ((t * 0.6 + i / 3) % 1) * 0.8 + 0.1, cx = A[0] + (B[0] - A[0]) * u, cy = A[1] + (B[1] - A[1]) * u; g.fillStyle = '#f2b134'; D.path(g, [[cx + Math.cos(an) * 10, cy + Math.sin(an) * 10], [cx - Math.cos(an - 0.7) * 8, cy - Math.sin(an - 0.7) * 8], [cx - Math.cos(an + 0.7) * 8, cy - Math.sin(an + 0.7) * 8]], true); g.fill(); }
      }
      if (mark && cam(mark.p[0], 0, mark.p[1])[3] > cam(b[0], 0, b[1])[3]) { casualty(); boat(); } else { boat(); if (mark) casualty(); }
      stage.classList.toggle('alarm', !!mark);
      if (mark) {
        var dx = mark.p[0] - b[0], dz = mark.p[1] - b[1];
        txt(vd, Math.round(Math.hypot(dx, dz)) + ' m'); txt(vb, ('00' + Math.round((Math.atan2(dx, dz) * 180 / Math.PI + 360) % 360)).slice(-3) + '°');
      } else { txt(vd, '--'); txt(vb, '--'); }
    }

    api = {
      still: 8,
      draw: function (t) {
        now = this.t = t;
        var T = D.REDUCE ? 8 : t % CYCLE;
        if (!user) {
          if (T < 3) mark = null; else if (T > 4 && !mark) mark = { p: overboard(4), t: t - T + 4 };
          el.classList.toggle('marked', !!mark); ring.style.strokeDashoffset = String(1 - clamp(T - 3));
        } else {
          ring.style.strokeDashoffset = timer ? String(1 - clamp((Date.now() - t1) / 1000)) : (mark ? '0' : '1');
          if (mark && t % CYCLE < mark.t % CYCLE - 0.5) { mark = null; el.classList.remove('marked'); }   /* the boat starts again */
        }
        paint(D.REDUCE ? 8 : t);
      }
    };
    window.addEventListener('resize', function () { drawn = -9; if (api.t != null) api.draw(api.t); });
    return api;
  };
})();
