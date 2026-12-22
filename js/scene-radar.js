/* NOROHE chart page: the radar demonstration. The pictures are the app's own (its simulator), taken by
   sitetools/v2/radar-shots.js: successive turns of the echoes and the rings. Here the sweep paints each new turn
   over the last one and the afterglow fades behind it, as on a real screen. */
(function () {
  'use strict';
  var D = window.NHdepth; if (!D) return;
  var TURN = 3.2, N = 3, TAU = Math.PI * 2;
  (window.NH3d = window.NH3d || {}).radar = function (el) {
    var cv = D.canvas(el.querySelector('canvas'), 1.5), echo = document.createElement('canvas'), ex = echo.getContext('2d');
    var imgs = [], over = new Image(), asked = false, api, drawn = -9;
    function redraw() { drawn = -9; if (api.t != null) api.draw(api.t); }
    function load() {
      if (asked) return; asked = true;
      for (var i = 0; i < N; i++) { var m = new Image(); m.onload = redraw; m.src = '/img/radar/echo' + i + '.webp'; imgs.push(m); }
      over.onload = redraw; over.src = '/img/radar/over.webp';
    }
    /* the pictures are only fetched when the scope comes near the screen */
    if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { load(); io.disconnect(); } }, { rootMargin: '600px' }); io.observe(el); } else load();
    var ok = function (m) { return m && m.complete && m.naturalWidth; };
    api = {
      still: 2.6,
      draw: function (t) {
        this.t = t;
        if (t > drawn && t - drawn < 0.03) return;                    /* thirty pictures a second are enough for a slow beam */
        if (!cv.fit()) return;
        drawn = t;
        var c = cv.ctx, W = cv.w, cx = W / 2, Rd = W * 0.435;
        var turn = Math.floor(t / TURN), a = (t / TURN - turn) * TAU, top = -Math.PI / 2;
        var g = c.createRadialGradient(W * 0.38, W * 0.32, W * 0.05, cx, cx, W * 0.75); g.addColorStop(0, '#0b2a22'); g.addColorStop(0.55, '#061a18'); g.addColorStop(1, '#030d10');
        c.fillStyle = g; c.fillRect(0, 0, W, W);
        /* the well of the screen */
        c.beginPath(); c.arc(cx, cx, Rd, 0, TAU); c.fillStyle = '#04141a'; c.fill();
        var now = imgs[turn % N], before = imgs[(turn + N - 1) % N];
        if (ok(now) && ok(before)) {
          var S = cv.cv.width; if (echo.width !== S) { echo.width = S; echo.height = S; }
          var k = cv.k, m = S / 2, R = Rd * k * 1.02, side = Rd * 2.02 * k, at = m - side / 2;
          ex.globalCompositeOperation = 'source-over'; ex.clearRect(0, 0, S, S);
          var sector = function (a0, a1, img) { ex.save(); ex.beginPath(); ex.moveTo(m, m); ex.arc(m, m, R, top + a0, top + a1); ex.closePath(); ex.clip(); ex.drawImage(img, at, at, side, side); ex.restore(); };
          sector(0, a, now); sector(a, TAU, before);
          if (ex.createConicGradient) {      /* afterglow: brightest just behind the beam */
            var f = ex.createConicGradient(top + a, m, m);
            f.addColorStop(0, 'rgba(0,0,0,.34)'); f.addColorStop(0.5, 'rgba(0,0,0,.55)'); f.addColorStop(0.9, 'rgba(0,0,0,.85)'); f.addColorStop(1, 'rgba(0,0,0,1)');
            ex.globalCompositeOperation = 'destination-in'; ex.fillStyle = f; ex.fillRect(0, 0, S, S);
          }
          c.drawImage(echo, 0, 0, W, W);
          c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.55; c.drawImage(echo, 0, 0, W, W); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        }
        /* the beam */
        if (c.createConicGradient) {
          var s = c.createConicGradient(top + a - 0.75, cx, cx);
          s.addColorStop(0, 'rgba(95,230,140,0)'); s.addColorStop(0.119, 'rgba(95,230,140,.30)'); s.addColorStop(0.1195, 'rgba(95,230,140,0)'); s.addColorStop(1, 'rgba(95,230,140,0)');
          c.fillStyle = s; c.beginPath(); c.moveTo(cx, cx); c.arc(cx, cx, Rd, top + a - 0.75, top + a); c.closePath(); c.fill();
        }
        c.strokeStyle = 'rgba(150,255,185,.95)'; c.lineWidth = 2; c.shadowColor = '#46ff9a'; c.shadowBlur = D.lite ? 0 : 10;
        c.beginPath(); c.moveTo(cx, cx); c.lineTo(cx + Math.sin(a) * Rd, cx - Math.cos(a) * Rd); c.stroke(); c.shadowBlur = 0;
        if (ok(over)) {      /* the app's rings, without its English "demonstration" (top right): ours is translated */
          var w = over.naturalWidth;
          c.drawImage(over, 0, w * 0.07, w, w * 0.93, 0, W * 0.07, W, W * 0.93);
          c.drawImage(over, 0, 0, w * 0.6, w * 0.07, 0, 0, W * 0.6, W * 0.07);
        }
        /* depth of the well, and the reflection of the glass */
        g = c.createRadialGradient(cx + 5, cx + 7, Rd * 0.82, cx, cx, Rd * 1.01); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.42)');
        c.fillStyle = g; c.beginPath(); c.arc(cx, cx, Rd, 0, TAU); c.fill();
        g = c.createLinearGradient(0, 0, W * 0.75, W * 0.75); g.addColorStop(0, 'rgba(210,240,255,.11)'); g.addColorStop(0.42, 'rgba(210,240,255,.035)'); g.addColorStop(0.425, 'rgba(210,240,255,0)');
        c.fillStyle = g; c.fillRect(0, 0, W, W);
      }
    };
    window.addEventListener('resize', redraw);
    return api;
  };
})();
