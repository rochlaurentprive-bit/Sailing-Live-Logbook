/* NOROHE safety page: the anchor watch in relief. Metres. The chain is a true catenary: with a horizontal pull H and a
   chain weight w, a = H/w, the lifted length is s = sqrt(h*h + 2ah) over a horizontal distance a*acosh(1 + h/a); the
   rest of the chain lies on the bottom. The pull grows with the square of the wind (a = 72 m at 33 kn, where all
   30 m are lifted and, in this illustration, the anchor starts to drag). */
(function () {
  'use strict';
  var D = window.NHdepth; if (!D) return;
  var L = 30, DEPTH = 5, BOW = 1.2, H = DEPTH + BOW, FULL = (L * L - H * H) / (2 * H), LIMIT = 40, GPS = 8, V = 2.6;   /* V: heights drawn taller */
  function chain(wind) {
    var a = Math.max(0.5, FULL * Math.pow(Math.min(wind, 33) / 33, 2)), s = Math.min(L, Math.sqrt(H * H + 2 * a * H)), x = a * Math.acosh(1 + H / a);
    return { a: a, s: s, ground: L - s, x: x, reach: L - s + x };
  }
  /* height of the chain above the bottom at the horizontal distance d from the anchor */
  function rise(c, d) { return d <= c.ground ? 0 : Math.min(H, c.a * (Math.cosh((d - c.ground) / c.a) - 1)); }
  function ramp(t, a, b) { var p = Math.max(0, Math.min(1, (t - a) / (b - a))); return p * p * (3 - 2 * p); }
  var CYCLE = 20;

  (window.NH3d = window.NH3d || {}).anchor = function (el) {
    var cv = D.canvas(el.querySelector('canvas'), 1.5), stage = el.querySelector('.stage3d');
    var slider = el.querySelector('[data-in=wind]'), out = el.querySelector('.o-wind'), dist = el.querySelector('.v-dist'), tag = el.querySelector('.t-circle');
    var user = false, drag = 0, last = null, drawn = -9, trail = [], api;
    var ground = document.createElement('canvas'), groundKey = '';      /* what never moves is painted once */
    function lang() { return document.documentElement.lang || 'en'; }
    function kn() { return lang() === 'fr' ? ' nds' : ' kn'; }
    function num(v, d) { var s = v.toFixed(d || 0); return lang() === 'en' ? s : s.replace('.', ','); }
    function txt(e, s) { if (e.textContent !== s) e.textContent = s; }

    function paint(t, wind, bearing) {
      if (t > drawn && t - drawn < 0.03) return;                         /* thirty pictures a second */
      if (!cv.fit()) return;
      drawn = t;
      var g = cv.ctx, W = cv.w, Hh = cv.h, narrow = W < 440, top = Hh * 0.7;
      var c = chain(wind), away = drag + c.reach + GPS, alarm = away > LIMIT, i;
      var dx = Math.sin(bearing), dz = Math.cos(bearing), ax = dx * drag, az = dz * drag;
      var cam = D.camera({ tx: 0, tz: -2, el: 0.62, az: -0.25, dist: 230, f: 230 * W / (narrow ? 94 : 100), cx: W / 2, cy: top * 0.45 });
      var P = function (x, y, z) { return cam(x, y * V, z); };
      function circle(r, y, x0, z0) { var pts = []; for (var j = 0; j < 72; j++) pts.push(P(x0 + Math.cos(j / 72 * 6.2832) * r, y, z0 + Math.sin(j / 72 * 6.2832) * r)); return pts; }
      function paintGround(g) {
      var gr = g.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#0a3050'); gr.addColorStop(0.7, '#082a45'); gr.addColorStop(1, '#061c30');
      g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
      /* the sea bed: a disc of sand with its relief lines */
      D.path(g, circle(45, -DEPTH, 0, 0), true);
      var p0 = P(-30, -DEPTH, 25), sand = g.createRadialGradient(p0[0], p0[1], 0, p0[0], p0[1], W * 0.8); sand.addColorStop(0, '#3d5a58'); sand.addColorStop(1, '#152f3a');
      g.fillStyle = sand; g.fill();
      g.lineWidth = 1; g.strokeStyle = 'rgba(200,225,200,.13)';
      [10, 20, 30, 40].forEach(function (r) { D.path(g, circle(r, -DEPTH, 0, 0), true); g.stroke(); });
      for (i = 0; i < 90; i++) { var an = i * 2.39996, rr = 43 * Math.sqrt((i + .5) / 90), q = P(Math.cos(an) * rr, -DEPTH, Math.sin(an) * rr); g.fillStyle = 'rgba(210,225,190,' + (0.10 + 0.1 * ((i * 7) % 3)) + ')'; g.beginPath(); g.ellipse(q[0], q[1], q[2] * (0.25 + (i % 4) * 0.12), q[2] * 0.14, 0, 0, 7); g.fill(); }

      /* the water: a clear disc over the bottom, with moving swell */
      D.path(g, circle(45, 0, 0, 0), true);
      var w0 = P(-30, 0, 30), sea = g.createRadialGradient(w0[0], w0[1], 0, w0[0], w0[1], W * 0.9); sea.addColorStop(0, 'rgba(96,180,225,.24)'); sea.addColorStop(1, 'rgba(20,90,140,.16)');
      g.fillStyle = sea; g.fill(); g.strokeStyle = 'rgba(150,215,245,.35)'; g.lineWidth = 1; g.stroke();
      }
      var gk = cv.cv.width + 'x' + cv.cv.height;
      if (gk !== groundKey) { groundKey = gk; ground.width = cv.cv.width; ground.height = cv.cv.height; var bg = ground.getContext('2d'); bg.setTransform(cv.k, 0, 0, cv.k, 0, 0); paintGround(bg); }
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(ground, 0, 0); g.setTransform(cv.k, 0, 0, cv.k, 0, 0);
      var at = function (d, y) { return P(ax + dx * d, -DEPTH + (y || 0), az + dz * d); };
      var bx = c.reach, pts = [], shade = [];
      for (i = 0; i <= 60; i++) { var d = bx * i / 60; pts.push(at(d, rise(c, d))); shade.push(at(d)); }
      /* shadow of the chain on the bottom, the drag furrow, the chain, the anchor */
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = 'rgba(0,8,14,.45)'; g.lineWidth = 5; D.path(g, shade); g.stroke();
      if (drag > 0.2) { g.setLineDash([3, 5]); g.strokeStyle = 'rgba(255,180,120,.85)'; g.lineWidth = 3; D.path(g, [P(0, -DEPTH, 0), at(0)]); g.stroke(); g.setLineDash([]); }
      g.strokeStyle = '#e8f1f6'; g.lineWidth = 2.6; D.path(g, pts); g.stroke();
      g.setLineDash([1.5, 4]); g.strokeStyle = '#506b7c'; D.path(g, pts); g.stroke(); g.setLineDash([]);
      var A = at(0), k = narrow ? 0.65 : 0.85;
      g.save(); g.translate(A[0], A[1]); g.scale(k, k); g.strokeStyle = '#f2b134'; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(0, -9); g.lineTo(0, 8); g.moveTo(-5, -5); g.lineTo(5, -5); g.moveTo(-8, 1); g.quadraticCurveTo(-7, 9, 0, 8); g.quadraticCurveTo(7, 9, 8, 1); g.stroke();
      g.beginPath(); g.arc(0, -11, 2, 0, 7); g.stroke(); g.restore();

      g.lineWidth = 1.3;
      for (i = 0; i < (D.lite ? 24 : 60); i++) {
        var x = ((i * 0.618034) % 1) * 74 - 37, z = ((i * 0.6472) % 1) * 70 - 35, ph = 0.5 + 0.5 * Math.sin(t * 1.3 + i * 1.9);
        if (x * x + z * z > 1600) continue;
        var s0 = P(x - 1.4, 0, z), s1 = P(x, 0.25 * ph, z), s2 = P(x + 1.4, 0, z);
        g.strokeStyle = 'rgba(185,230,255,' + (0.06 + 0.2 * ph).toFixed(3) + ')'; g.beginPath(); g.moveTo(s0[0], s0[1]); g.quadraticCurveTo(s1[0], s1[1], s2[0], s2[1]); g.stroke();
      }
      /* the alarm circle, centred on the marked anchor, with a low fence of light */
      var col = alarm ? '255,107,92' : '70,221,154', ring = circle(LIMIT, 0, 0, 0), high = circle(LIMIT, 1.1, 0, 0);
      for (i = 0; i < 72; i++) { var j = (i + 1) % 72; D.path(g, [ring[i], ring[j], high[j], high[i]], true); g.fillStyle = 'rgba(' + col + ',' + (alarm ? 0.2 + 0.1 * Math.sin(t * 7) : 0.11) + ')'; g.fill(); }
      D.path(g, ring, true); g.fillStyle = 'rgba(' + col + ',.06)'; g.fill(); g.setLineDash([8, 6]); g.strokeStyle = 'rgb(' + col + ')'; g.lineWidth = 2.5; g.stroke(); g.setLineDash([]);
      var home = P(0, 0, 0), deep = P(0, -DEPTH, 0);
      g.setLineDash([2, 4]); g.strokeStyle = 'rgba(70,221,154,.6)'; g.lineWidth = 1.2; D.path(g, [home, deep]); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgb(' + col + ')'; g.beginPath(); g.arc(home[0], home[1], 3.5, 0, 7); g.fill();
      /* where the boat has been */
      if (trail.length > 1) { g.strokeStyle = 'rgba(242,177,52,.8)'; g.lineWidth = 2; D.path(g, trail.map(function (p) { return P(p[0], 0, p[1]); })); g.stroke(); }

      /* the boat: bow on the chain, head to wind */
      var bow = [ax + dx * bx, az + dz * bx];
      var at2 = function (side, aft) { return [bow[0] + dx * aft + dz * side, bow[1] + dz * aft - dx * side]; };
      var hull = [at2(0, 0), at2(-1.4, 2.6), at2(-1.8, 6), at2(-1.45, 10), at2(1.45, 10), at2(1.8, 6), at2(1.4, 2.6)];
      var cross = 0; for (i = 0; i < hull.length; i++) { var h1 = hull[i], h2 = hull[(i + 1) % hull.length]; cross += h1[0] * h2[1] - h2[0] * h1[1]; }
      if (cross > 0) hull.reverse();                                          /* clockwise seen from above */
      D.path(g, hull.map(function (p) { return P(p[0] + 1.6, 0, p[1] - 1); }), true); g.fillStyle = 'rgba(0,10,20,.4)'; g.fill();
      D.prism(g, cam, hull, 0, BOW * V, [214, 228, 236], [244, 249, 252]);
      var mast = at2(0, 4.2), foot = P(mast[0], BOW, mast[1]), head = P(mast[0], 7.5, mast[1]), end = at2(0, 8.6), boom = P(end[0], BOW + 0.9, end[1]);
      g.strokeStyle = '#f2f7fa'; g.lineWidth = 2; D.path(g, [foot, head]); g.stroke(); D.path(g, [P(mast[0], BOW + 0.9, mast[1]), boom]); g.lineWidth = 3.5; g.strokeStyle = '#f2b134'; g.stroke();
      g.strokeStyle = 'rgba(240,248,252,.5)'; g.lineWidth = 1; D.path(g, [P(bow[0], BOW, bow[1]), head, P(hull[3][0], BOW, hull[3][1])]); g.stroke();
      var gps = at2(0, GPS), Gp = P(gps[0], BOW + 0.2, gps[1]); g.fillStyle = '#e8742a'; g.beginPath(); g.arc(Gp[0], Gp[1], 3.5, 0, 7); g.fill();
      /* wind: streaks over the water, towards the boat's stern, faster when it blows harder */
      g.lineWidth = 1.4;
      for (i = 0; i < 14; i++) {
        var u = ((t * wind * 0.012 + i * 0.137) % 1), off = ((i * 0.6180339) % 1) * 60 - 30, along = u * 80 - 42;
        var q0 = P(dx * along + dz * off, 4.5, dz * along - dx * off), q1 = P(dx * (along + 2 + wind * 0.14) + dz * off, 4.5, dz * (along + 2 + wind * 0.14) - dx * off);
        g.strokeStyle = 'rgba(220,240,255,' + (Math.sin(u * Math.PI) * Math.min(0.6, wind / 55)).toFixed(3) + ')'; D.path(g, [q0, q1]); g.stroke();
      }

      /* ---- the cut through the water: the same chain, seen from the side, true to the metre ---- */
      var y0 = top + 4, hh = Hh - y0 - 10;
      g.fillStyle = 'rgba(4,19,33,.92)'; g.fillRect(10, y0, W - 20, hh);
      g.strokeStyle = 'rgba(120,190,235,.28)'; g.lineWidth = 1; g.strokeRect(10.5, y0 + .5, W - 21, hh - 1);
      var m = Math.min((W - 70) / 46, (hh - 30) / (DEPTH + BOW + 1.5)), sx = function (v) { return 34 + v * m; }, sy = function (v) { return y0 + hh - 16 - v * m; };
      var ex = drag / (drag + 30);                                            /* the dragged anchor slides to the right */
      var x0 = ex * 12;
      var wg = g.createLinearGradient(0, sy(DEPTH), 0, sy(0)); wg.addColorStop(0, 'rgba(79,179,232,.3)'); wg.addColorStop(1, 'rgba(79,179,232,.08)');
      g.fillStyle = wg; g.fillRect(12, sy(DEPTH), W - 24, DEPTH * m);
      g.strokeStyle = '#8fd8ff'; g.lineWidth = 1.5; g.beginPath(); for (i = 12; i <= W - 12; i += 8) g.lineTo(i, sy(DEPTH) + Math.sin(i * 0.08 + t * 2) * 1.2); g.stroke();
      g.fillStyle = '#35514f'; g.fillRect(12, sy(0), W - 24, y0 + hh - 2 - sy(0));
      g.beginPath(); for (i = 0; i <= 50; i++) { var dd = c.reach * i / 50; g.lineTo(sx(x0 + dd), sy(rise(c, dd))); }
      g.strokeStyle = '#eef6fa'; g.lineWidth = 2.5; g.stroke();
      g.fillStyle = '#f2b134'; g.beginPath(); g.arc(sx(x0), sy(0), 4, 0, 7); g.fill();
      var ex2 = sx(x0 + c.reach), ey = sy(H);
      g.fillStyle = '#f4f9fc'; g.beginPath(); g.moveTo(ex2 - 3, ey - 2); g.lineTo(ex2 + 10 * m, ey - 2); g.lineTo(ex2 + 9.4 * m, ey + BOW * m); g.lineTo(ex2 + 1.6 * m, ey + BOW * m + 2); g.closePath(); g.fill();
      g.strokeStyle = '#f4f9fc'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(ex2 + 4.2 * m, ey - 2); g.lineTo(ex2 + 4.2 * m, Math.max(y0 + 6, ey - 6 * m)); g.stroke();
      g.font = '600 ' + (narrow ? 10 : 12) + 'px system-ui,sans-serif'; g.fillStyle = '#cfe6f5'; g.textBaseline = 'alphabetic';
      g.fillText(DEPTH + ' m', 16, (sy(0) + sy(DEPTH)) / 2 + 4);
      g.fillText(L + ' m ⟶ ' + num(c.reach, 1) + ' m', sx(x0) + 8, y0 + hh - 4);

      var lp = P(LIMIT * 0.62, 0, LIMIT * 0.78);
      tag.style.transform = 'translate(' + lp[0].toFixed(0) + 'px,' + (lp[1] - 4).toFixed(0) + 'px) translate(-50%,-100%)';
      stage.classList.toggle('alarm', alarm);
      txt(dist, Math.round(away) + ' m / ' + LIMIT + ' m');
    }

    api = {
      still: 9,
      draw: function (t, dt) {
        this.t = t;
        var T = D.REDUCE ? 9 : t % CYCLE, wind, bearing;
        if (last != null && T < last - 1 && !user) { drag = 0; trail = []; }
        last = T;
        if (user) wind = +slider.value;
        else { wind = 8 + 16 * ramp(T, 1, 8) + 14 * ramp(T, 9.5, 12.5) - 28 * ramp(T, 18.5, CYCLE); slider.value = Math.round(wind); }
        bearing = 2.55 + 1.15 * ramp(T, 2, 9) + Math.sin(t * 0.55) * 0.14;      /* the wind veers, the boat hunts */
        if (dt) {
          if (wind > 33) drag = Math.min(16, drag + dt * (wind - 33) * 0.8);
          if (user && wind < 12) drag = 0;
        }
        var c = chain(wind), r = drag + c.reach + GPS, p = [Math.sin(bearing) * r, Math.cos(bearing) * r], q = trail[trail.length - 1];
        if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.5) { trail.push(p); if (trail.length > 120) trail.shift(); }
        txt(out, Math.round(wind) + kn());
        paint(t, wind, bearing);
      }
    };
    slider.addEventListener('input', function () { user = true; drawn = -9; api.draw(api.t || 9, 0.016); });
    window.addEventListener('resize', function () { drawn = -9; if (api.t != null) api.draw(api.t, 0); });
    document.addEventListener('norohe:lang', function () { drawn = -9; if (api.t != null) api.draw(api.t, 0); });
    return api;
  };
})();
