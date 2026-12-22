/* NOROHE chart page: one AIS encounter, in perspective, with its true geometry.
   You: 6 kn due north. Cargo ship: 12 kn due west. Positions in nautical miles (x east, z north).
   CPA and TCPA are computed from the positions and speeds; the phone shows the app's own screens of the same
   encounter (img/s/<lang>/ais_<tcpa>.webp, made by sitetools/v2/ais-shots.js). */
(function () {
  'use strict';
  var D = window.NHdepth; if (!D) return;
  var OWN = { v: [0, 6], at: [0, 0] }, CARGO = { v: [-12, 0], at: [2.69, 1.618] }, SAIL = { v: [-3.464, 2], at: [0.7, 2.25] };
  var T0 = 14;                                             /* the positions above are those at TCPA 14 min */
  var SAFE = 0.5, ALARM_MIN = 12;                          /* the app's default alarm settings */
  var FRAMES = [13, 11, 9, 7, 5, 3], DWELL = 1.7, GLIDE = 0.9;
  function pos(o, tau) { var h = (T0 - tau) / 60; return [o.at[0] + o.v[0] * h, o.at[1] + o.v[1] * h]; }
  function closest(a, b, tau) {
    var p = pos(a, tau), q = pos(b, tau), rx = q[0] - p[0], rz = q[1] - p[1], vx = b.v[0] - a.v[0], vz = b.v[1] - a.v[1];
    var h = Math.max(0, -(rx * vx + rz * vz) / (vx * vx + vz * vz));
    return { tcpa: h * 60, cpa: Math.hypot(rx + vx * h, rz + vz * h) };
  }
  /* a hull outline, clockwise seen from above */
  var YACHT = [[0, .5], [.12, .24], [.17, -.08], [.13, -.5], [-.13, -.5], [-.17, -.08], [-.12, .24]];
  var SHIP = [[0, .5], [.11, .34], [.12, -.46], [.09, -.5], [-.09, -.5], [-.12, -.46], [-.11, .34]];
  function place(shape, at, hdg, len) {
    var s = Math.sin(hdg), c = Math.cos(hdg);
    return shape.map(function (p) { var x = p[0] * len, z = p[1] * len; return [at[0] + x * c + z * s, at[1] - x * s + z * c]; });
  }
  function local(at, hdg, x, z) { var s = Math.sin(hdg), c = Math.cos(hdg); return [at[0] + x * c + z * s, at[1] - x * s + z * c]; }

  (window.NH3d = window.NH3d || {}).ais = function (el) {
    var cv = D.canvas(el.querySelector('canvas')), stage = el.querySelector('.stage3d');
    var hud = el.querySelector('.hud'), vc = el.querySelector('.v-cpa'), vt = el.querySelector('.v-tcpa');
    var tags = { me: el.querySelector('.t-me'), cargo: el.querySelector('.t-cargo'), sail: el.querySelector('.t-sail') };
    var imgs = Array.prototype.slice.call(el.querySelectorAll('.mini img')), shown = -1, front = 0;
    function lang() { return document.documentElement.lang || 'en'; }
    function num(v, d) { var s = v.toFixed(d); return lang() === 'en' ? s : s.replace('.', ','); }
    function frame(i) {
      if (i === shown || imgs.length < 2) return;
      shown = i; var next = imgs[1 - front], name = 'ais_' + FRAMES[i];
      next.setAttribute('data-shot', name); next.setAttribute('src', 'img/s/' + lang() + '/' + name + '.webp');
      var flip = function () { next.classList.add('on'); imgs[front].classList.remove('on'); front = 1 - front; };
      if (next.complete && next.naturalWidth) flip(); else next.onload = function () { next.onload = null; flip(); };
    }
    /* time: stay on each screen of the app, then glide to the next */
    function clock(t) {
      var step = DWELL + GLIDE, T = t % (step * FRAMES.length + 1), i = Math.min(FRAMES.length - 1, Math.floor(T / step)), u = T - i * step;
      var next = FRAMES[i + 1] != null ? FRAMES[i + 1] : FRAMES[i] - 0.6, p = Math.max(0, Math.min(1, (u - DWELL) / GLIDE));
      p = p * p * (3 - 2 * p);
      return { tau: FRAMES[i] + (next - FRAMES[i]) * p, shot: p > 0.6 && i + 1 < FRAMES.length ? i + 1 : i };
    }
    function tag(e, q, dx, dy) { if (e) e.style.transform = 'translate(' + (q[0] + dx).toFixed(1) + 'px,' + (q[1] + dy).toFixed(1) + 'px) translate(-50%,-50%)'; }

    function paint(t, tau) {
      if (!cv.fit()) return;
      var c = cv.ctx, W = cv.w, H = cv.h, narrow = W < 440;
      var cam = D.camera({ tx: narrow ? 1.0 : 1.12, tz: 0.95, el: 0.78, az: -0.12 + Math.sin(t * 0.16) * 0.025, dist: 7, f: 7 * W / (narrow ? 3.5 : 3.35), cx: W / 2, cy: H * (narrow ? 0.46 : 0.6) });
      var P = function (p, y) { return cam(p[0], y || 0, p[1]); };
      var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#062037'); g.addColorStop(0.45, '#0c3454'); g.addColorStop(1, '#0a2a45');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      /* light on the water, from the top left */
      g = c.createRadialGradient(W * 0.18, H * 0.12, 0, W * 0.18, H * 0.12, W * 0.95); g.addColorStop(0, 'rgba(140,205,245,.20)'); g.addColorStop(1, 'rgba(140,205,245,0)');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      var i, k, q;
      /* swell */
      c.lineCap = 'round'; c.lineWidth = 1.4;
      for (i = 0; i < (D.lite ? 40 : 110); i++) {
        var x = ((i * 0.6180339) % 1) * 7 - 2.4 + ((t * 0.02) % 0.3), z = ((i * 0.381966 * 1.7) % 1) * 6.4 - 2, a = 0.5 + 0.5 * Math.sin(t * 1.1 + i * 2.4);
        var p0 = cam(x - 0.07, 0, z), p1 = cam(x, 0.018 * a, z + 0.012), p2 = cam(x + 0.07, 0, z);
        c.strokeStyle = 'rgba(150,215,255,' + (0.05 + 0.17 * a).toFixed(3) + ')';
        c.beginPath(); c.moveTo(p0[0], p0[1]); c.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]); c.stroke();
      }
      /* chart grid, one line every half mile */
      c.lineWidth = 1; c.strokeStyle = 'rgba(122,180,224,.16)';
      for (i = -4; i <= 9; i++) { D.path(c, [cam(i * 0.5, 0, -2), cam(i * 0.5, 0, 4.5)]); c.stroke(); }
      for (i = -3; i <= 8; i++) { D.path(c, [cam(-2.5, 0, i * 0.5), cam(5, 0, i * 0.5)]); c.stroke(); }
      /* the coast: shallows, then land in relief */
      var shoal = [[-2.5, 4.5], [.55, 4.5], [.3, 3.2], [-.25, 2.75], [-.3, 1.95], [-.85, 1.45], [-1.0, .6], [-2.5, .2]];
      D.path(c, shoal.map(function (p) { return P(p); }), true); c.fillStyle = 'rgba(61,150,190,.30)'; c.fill(); c.strokeStyle = 'rgba(150,215,240,.35)'; c.stroke();
      D.prism(c, cam, [[-2.5, 4.5], [.2, 4.5], [0, 3.3], [-.5, 2.85], [-.55, 2.1], [-1.1, 1.65], [-1.25, .8], [-2.5, .55]], 0, 0.09, [92, 104, 82], [70, 100, 82]);
      D.prism(c, cam, [[-2.5, 4.2], [-.5, 4.0], [-.9, 2.9], [-1.55, 2.4], [-2.5, 2.1]], 0.09, 0.19, [96, 112, 86], [86, 118, 92]);

      var o = pos(OWN, tau), s = pos(SAIL, tau), m = pos(CARGO, tau), cp = closest(OWN, CARGO, tau), danger = cp.tcpa > 0 && cp.tcpa <= ALARM_MIN && cp.cpa < SAFE;
      /* safety circle: the distance below which the alarm sounds */
      var ring = [], pulse = danger ? (t * 1.2) % 1 : 0;
      function circle(r) { var pts = []; for (var j = 0; j < 64; j++) pts.push(P([o[0] + Math.cos(j / 64 * 6.2832) * r, o[1] + Math.sin(j / 64 * 6.2832) * r])); return pts; }
      ring = circle(SAFE); D.path(c, ring, true); c.fillStyle = danger ? 'rgba(255,84,68,.14)' : 'rgba(232,116,42,.09)'; c.fill();
      c.setLineDash([7, 6]); c.strokeStyle = danger ? '#ff6b5c' : '#e8742a'; c.lineWidth = 2; c.stroke(); c.setLineDash([]);
      if (danger && !D.REDUCE) { D.path(c, circle(SAFE * (1 + pulse * 0.5)), true); c.strokeStyle = 'rgba(255,107,92,' + (0.7 * (1 - pulse)).toFixed(2) + ')'; c.stroke(); }

      /* where each one will be at the closest approach */
      var oc = pos(OWN, tau - cp.tcpa), mc = pos(CARGO, tau - cp.tcpa);
      c.lineWidth = 1.8; c.setLineDash([4, 6]);
      c.strokeStyle = 'rgba(190,230,255,.75)'; D.path(c, [P(o), P(oc)]); c.stroke();
      c.strokeStyle = danger ? 'rgba(255,120,104,.9)' : 'rgba(255,210,63,.85)'; D.path(c, [P(m), P(mc)]); c.stroke(); c.setLineDash([]);
      [[YACHT, oc, 0, .3], [SHIP, mc, -Math.PI / 2, .56]].forEach(function (b) {
        D.path(c, place(b[0], b[1], b[2], b[3]).map(function (p) { return P(p, .004); }), true);
        c.strokeStyle = 'rgba(242,177,52,.8)'; c.lineWidth = 1.2; c.stroke(); c.fillStyle = 'rgba(242,177,52,.12)'; c.fill();
      });
      /* 6 minute course and speed vectors: their lengths are proportional to the speeds */
      function vector(a, v, col) {
        var b = [a[0] + v[0] * 0.1, a[1] + v[1] * 0.1], A = P(a, .006), B = P(b, .006), an = Math.atan2(B[1] - A[1], B[0] - A[0]);
        c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 5; D.path(c, [[A[0] + 2, A[1] + 4], [B[0] + 2, B[1] + 4]]); c.stroke();
        c.strokeStyle = col; c.lineWidth = 3; D.path(c, [A, B]); c.stroke();
        c.fillStyle = col; D.path(c, [[B[0] + Math.cos(an) * 7, B[1] + Math.sin(an) * 7], [B[0] - Math.cos(an - 0.55) * 8, B[1] - Math.sin(an - 0.55) * 8], [B[0] - Math.cos(an + 0.55) * 8, B[1] - Math.sin(an + 0.55) * 8]], true); c.fill();
      }
      vector(o, OWN.v, '#8fd8ff'); vector(m, CARGO.v, danger ? '#ff6b5c' : '#ffd23f'); vector(s, SAIL.v, '#53e0e8');

      /* wakes */
      function wake(at, v, len, width) {
        var sp = Math.hypot(v[0], v[1]), ux = v[0] / sp, uz = v[1] / sp;
        var a = P(at, .002), e = P([at[0] - ux * len, at[1] - uz * len]), gr = c.createLinearGradient(a[0], a[1], e[0], e[1]);
        gr.addColorStop(0, 'rgba(220,242,255,.55)'); gr.addColorStop(1, 'rgba(220,242,255,0)'); c.fillStyle = gr;
        D.path(c, [a, P([at[0] - ux * len - uz * width, at[1] - uz * len + ux * width]), P([at[0] - ux * len * 0.7, at[1] - uz * len * 0.7]), P([at[0] - ux * len + uz * width, at[1] - uz * len - ux * width])], true); c.fill();
      }
      wake(o, OWN.v, .55, .1); wake(m, CARGO.v, 1.0, .17); wake(s, SAIL.v, .3, .07);

      function shadow(outline) { D.path(c, outline.map(function (p) { return P([p[0] + .05, p[1] - .035]); }), true); c.fillStyle = 'rgba(0,8,18,.45)'; c.fill(); }
      /* a box standing on a ship, in the ship's own frame */
      function block(at, hdg, x0, x1, z0, z1, y0, y1, side, top) { D.prism(c, cam, [local(at, hdg, x0, z1), local(at, hdg, x1, z1), local(at, hdg, x1, z0), local(at, hdg, x0, z0)], y0, y1, side, top); }
      function cargo() {
        var h = -Math.PI / 2, hull = place(SHIP, m, h, .56); shadow(hull);
        D.prism(c, cam, hull, 0, .05, danger ? [196, 52, 40] : [170, 66, 44], [88, 108, 124]);
        var boxes = [[[206, 92, 46], [226, 120, 70]], [[44, 126, 160], [74, 156, 190]], [[196, 160, 56], [222, 188, 86]]];
        /* farthest stack first: the ship heads west, towards screen left */
        [.13, .045, -.04].sort(function (a, b) { return P(local(m, h, 0, b))[3] - P(local(m, h, 0, a))[3]; }).forEach(function (z0, j) { var col = boxes[j]; block(m, h, -.045, .045, z0 - .036, z0 + .036, .05, .085 + (j % 2) * .018, col[0], col[1]); });
        block(m, h, -.05, .05, -.22, -.13, .05, .15, [205, 216, 224], [232, 240, 246]);
        block(m, h, -.016, .016, -.2, -.17, .15, .19, [40, 48, 60], [70, 80, 94]);
      }
      function yacht(at, v, len, mine) {
        var h = Math.atan2(v[0], v[1]), hull = place(YACHT, at, h, len); shadow(hull);
        D.prism(c, cam, hull, 0, len * .1, mine ? [226, 236, 242] : [120, 196, 206], mine ? [246, 250, 252] : [170, 232, 238]);
        block(at, h, -.05 * len, .05 * len, -.2 * len, .1 * len, len * .1, len * .15, [150, 170, 186], [200, 214, 224]);
        var H3 = function (x, y, z) { var p = local(at, h, x * len, z * len); return cam(p[0], y * len, p[1]); };
        var tack = P(local(at, h, 0, len * .47), len * .12), head = H3(0, 1.0, .06), boomEnd = H3(.17, .2, -.36), mast = H3(0, .1, .06), top = H3(0, 1.08, .06), clew = H3(.14, .17, -.08);
        var sail = function (a, b, d, col1, col2) { var gr = c.createLinearGradient(a[0], a[1], d[0], d[1]); gr.addColorStop(0, col1); gr.addColorStop(1, col2); c.fillStyle = gr; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.quadraticCurveTo((b[0] + d[0]) / 2 + 5, (b[1] + d[1]) / 2, d[0], d[1]); c.closePath(); c.fill(); };
        sail(H3(0, .17, .06), head, boomEnd, '#ffffff', '#a9c3d6');
        sail(tack, H3(0, .9, .09), clew, mine ? '#ffd27a' : '#d8f6fa', mine ? '#d9871f' : '#7fc4cf');
        c.strokeStyle = '#eef6fa'; c.lineWidth = 1.6; D.path(c, [mast, top]); c.stroke();
      }
      var ships = [{ d: P(o)[3], f: function () { yacht(o, OWN.v, .3, true); } }, { d: P(m)[3], f: cargo }, { d: P(s)[3], f: function () { yacht(s, SAIL.v, .2, false); } }];
      ships.sort(function (a, b) { return b.d - a.d; }).forEach(function (b) { b.f(); });

      /* the closest approach: the two points and the distance between them, lifted above the water */
      var A = P(oc, .01), B = P(mc, .01);
      c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 6; D.path(c, [[A[0] + 2, A[1] + 4], [B[0] + 2, B[1] + 4]]); c.stroke();
      c.strokeStyle = '#f2b134'; c.lineWidth = 3.5; D.path(c, [A, B]); c.stroke();
      [A, B].forEach(function (q) { c.beginPath(); c.arc(q[0], q[1], 5, 0, 7); c.fillStyle = '#061a2c'; c.fill(); c.lineWidth = 2.5; c.stroke(); });
      var label = 'CPA ' + num(cp.cpa, 2) + ' NM';
      c.font = '700 ' + (narrow ? 11 : 13) + 'px system-ui,sans-serif';
      var w = c.measureText(label).width + 14, lx = Math.max(4, Math.min(A[0], B[0]) - w - 8), ly = (A[1] + B[1]) / 2 - 11;
      c.fillStyle = 'rgba(6,26,44,.92)'; c.fillRect(lx, ly, w, 22); c.strokeStyle = '#f2b134'; c.lineWidth = 1; c.strokeRect(lx + .5, ly + .5, w, 22);
      c.fillStyle = '#ffd98a'; c.textBaseline = 'middle'; c.fillText(label, lx + 7, ly + 11.5);

      tag(tags.me, P(o), 46, 12); tag(tags.cargo, P(m, .2), 0, -12); tags.sail.style.visibility = W < 620 ? 'hidden' : '';
      tag(tags.sail, P(s, .24), 0, -8);
      stage.classList.toggle('danger', danger);
      var sc = 'CPA ' + num(cp.cpa, 2) + ' NM', st = 'TCPA ' + Math.max(0, Math.round(cp.tcpa)) + ' min';
      if (vc.textContent !== sc) vc.textContent = sc;
      if (vt.textContent !== st) vt.textContent = st;
    }
    var api = {
      still: 2 * (DWELL + GLIDE) + 0.5,
      draw: function (t) { this.t = t; var k = clock(t); frame(k.shot); paint(t, k.tau); }
    };
    window.addEventListener('resize', function () { if (api.t != null) api.draw(api.t); });
    document.addEventListener('norohe:lang', function () { shown = -1; if (api.t != null) api.draw(api.t); });
    return api;
  };
})();
