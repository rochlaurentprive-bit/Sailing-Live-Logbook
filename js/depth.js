/* NOROHE depth: what every drawn scene shares. One light (top left), a damped tilt towards the pointer and with the
   scroll, an entrance played once, a lighter picture on a slow machine, and a small perspective camera for canvas
   scenes. No library. Off screen or in a hidden tab nothing runs; with "reduce motion" nothing tilts. */
(function () {
  'use strict';
  var REDUCE = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var all = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  /* the light: from the left, high, a little towards the viewer (world: x east/right, y up, z away) */
  var LIGHT = norm([-0.55, 0.75, -0.35]);

  /* a slow machine gets a lighter picture rather than a jerky one (same rule as the home scene) */
  var D = { REDUCE: REDUCE, LIGHT: LIGHT, lite: false }, slow = 0, count = 0;
  D.frame = function (dt) {
    if (D.lite || !dt || dt > 0.4) return;
    slow = slow ? slow * 0.92 + dt * 80 : dt * 1000; count++;
    if (count > 24 && slow > 45) { D.lite = true; document.documentElement.classList.add('lite'); }
  };
  if (navigator.deviceMemory && navigator.deviceMemory <= 2) { D.lite = true; document.documentElement.classList.add('lite'); }

  /* a canvas that follows its box, sharp but never more than twice the CSS size */
  D.canvas = function (cv, max) {
    var c = { cv: cv, ctx: cv.getContext('2d'), w: 0, h: 0, k: 1 };
    c.fit = function () {
      var w = cv.clientWidth, h = cv.clientHeight, k = Math.min(window.devicePixelRatio || 1, D.lite ? 1 : max || 2);
      if (!w || !h) return false;
      var W = Math.round(w * k), H = Math.round(h * k);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      c.w = w; c.h = h; c.k = k; c.ctx.setTransform(k, 0, 0, k, 0, 0);
      return true;
    };
    return c;
  };

  /* perspective camera looking at (tx, 0, tz): az turns around the vertical, el is the height of the eye (radians) */
  D.camera = function (o) {
    var ca = Math.cos(o.az || 0), sa = Math.sin(o.az || 0), ce = Math.cos(o.el), se = Math.sin(o.el);
    var cam = function (x, y, z) {
      var dx = x - (o.tx || 0), dz = z - (o.tz || 0), dy = y - (o.ty || 0);
      var rx = dx * ca - dz * sa, rz = dx * sa + dz * ca;
      var up = dy * ce + rz * se, depth = o.dist + rz * ce - dy * se;
      var s = o.f / Math.max(depth, o.dist * 0.15);
      return [o.cx + rx * s, o.cy - up * s, s, depth];
    };
    cam.o = o;
    return cam;
  };
  /* brightness of a face from its normal */
  D.lum = function (n) { return 0.42 + 0.7 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]); };
  D.shade = function (rgb, l, a) {
    return 'rgba(' + Math.min(255, rgb[0] * l | 0) + ',' + Math.min(255, rgb[1] * l | 0) + ',' + Math.min(255, rgb[2] * l | 0) + ',' + (a == null ? 1 : a) + ')';
  };
  D.path = function (ctx, pts, close) {
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) { if (i) ctx.lineTo(pts[i][0], pts[i][1]); else ctx.moveTo(pts[i][0], pts[i][1]); }
    if (close) ctx.closePath();
  };
  /* a solid standing on the plane: outline [[x,z],...] (clockwise seen from above), from height y0 to y1 */
  D.prism = function (ctx, cam, outline, y0, y1, side, top) {
    var n = outline.length, faces = [], i;
    for (i = 0; i < n; i++) {
      var a = outline[i], b = outline[(i + 1) % n];
      var p = [cam(a[0], y0, a[1]), cam(b[0], y0, b[1]), cam(b[0], y1, b[1]), cam(a[0], y1, a[1])];
      var area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]);
      if (area > 0) faces.push({ p: p, d: p[0][3] + p[1][3], n: norm([-(b[1] - a[1]), 0, b[0] - a[0]]) });
    }
    faces.sort(function (a, b) { return b.d - a.d; });
    for (i = 0; i < faces.length; i++) {
      var f = faces[i]; D.path(ctx, f.p, true);
      ctx.fillStyle = D.shade(side, D.lum(f.n)); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.6; ctx.stroke();
    }
    var t = outline.map(function (q) { return cam(q[0], y1, q[1]); });
    D.path(ctx, t, true); ctx.fillStyle = D.shade(top, D.lum([0, 1, 0])); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1; ctx.stroke();
  };

  /* ---------- tilt and entrance: [data-tilt="maximum angle"] gets --rx / --ry (angles) and --px / --py (parallax), and the class "in" once ---------- */
  var tilts = [], raf = 0, pointer = null;
  function target(t) {
    var r = t.el.getBoundingClientRect(), vh = window.innerHeight || 1;
    var sc = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / vh));
    var px = 0, py = 0;
    if (pointer) {
      var dx = (pointer[0] - (r.left + r.width / 2)) / (r.width || 1), dy = (pointer[1] - (r.top + r.height / 2)) / (r.height || 1);
      if (Math.abs(dx) < 0.75 && Math.abs(dy) < 0.75) { px = dx; py = dy; }
    }
    t.tx = (-py * 1.3 + sc * 0.9) * t.max; t.ty = px * 1.6 * t.max;
  }
  function step() {
    raf = 0; var moving = false;
    tilts.forEach(function (t) {
      if (!t.vis) return;
      target(t);
      t.x += (t.tx - t.x) * 0.09; t.y += (t.ty - t.y) * 0.09;
      if (Math.abs(t.tx - t.x) + Math.abs(t.ty - t.y) > 0.03) moving = true;
      t.el.style.setProperty('--rx', t.x.toFixed(2) + 'deg'); t.el.style.setProperty('--ry', t.y.toFixed(2) + 'deg');
      t.el.style.setProperty('--px', (t.y * 1.5).toFixed(2) + 'px'); t.el.style.setProperty('--py', (-t.x * 1.2).toFixed(2) + 'px');
    });
    if (moving && !document.hidden) raf = requestAnimationFrame(step);
  }
  function wake() { if (!raf && !REDUCE) raf = requestAnimationFrame(step); }

  var els = all('[data-tilt]');
  if (REDUCE || !('IntersectionObserver' in window)) els.forEach(function (el) { el.classList.add('in'); });
  else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) e.target.classList.add('in');
        tilts.forEach(function (t) { if (t.el === e.target) t.vis = e.isIntersecting; });
      });
      wake();
    }, { threshold: 0.15 });
    els.forEach(function (el) { el.classList.add('wait'); tilts.push({ el: el, max: +el.getAttribute('data-tilt') || 4, x: 0, y: 0, vis: false }); io.observe(el); });
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('pointermove', function (e) { if (e.pointerType !== 'mouse') return; pointer = [e.clientX, e.clientY]; wake(); }, { passive: true });
  }

  /* a slider inside a <label> next to an <output> gets no name from it (the label goes to the output): name it by its caption */
  all('.controls input[type=range]').forEach(function (r, i) {
    var cap = r.parentNode.querySelector('span'); if (!cap) return;
    if (!cap.id) cap.id = 'rg-cap-' + i;
    r.setAttribute('aria-labelledby', cap.id);
  });

  window.NHdepth = D;
})();
