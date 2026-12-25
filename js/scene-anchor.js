/* NOROHE safety page: the anchor watch in relief. Metres. The chain is a true catenary: with a horizontal pull H and a
   chain weight w, a = H/w, the lifted length is s = sqrt(h*h + 2ah) over a horizontal distance a*acosh(1 + h/a); the
   rest of the chain lies on the bottom. The pull grows with the square of the wind (a = 72 m at 33 kn, where all
   30 m are lifted and, in this illustration, the anchor starts to drag). */
(function () {
  'use strict';
  var D = window.NHdepth, Y = window.NHboat; if (!D || !Y) return;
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
    var sprites = { top: {}, side: {} }, user = false, drag = 0, last = null, drawn = -9, trail = [], api;
    var ground = document.createElement('canvas'), groundKey = '';      /* what never moves is painted once */
    function lang() { return document.documentElement.lang || 'en'; }
    function kn() { return lang() === 'fr' ? ' nds' : ' kn'; }
    function num(v, d) { var s = v.toFixed(d || 0); return lang() === 'en' ? s : s.replace('.', ','); }
    function txt(e, s) { if (e.textContent !== s) e.textContent = s; }

    /* the zoom and the offsets that put everything which can be on show inside the box W x top */
    var framed = {};
    function frameFor(W, top, reach, size) {
      var key = W + ',' + top + ',' + reach; if (framed.key === key) return framed.o;
      var base = { tx: 0, tz: 0, el: 0.62, az: -0.25, dist: 230, f: 230, cx: 0, cy: 0 }, probe = D.camera(base), pts = [], i;
      for (i = 0; i < 72; i++) pts.push(probe(Math.cos(i / 72 * 6.2832) * (LIMIT + 1), 0, Math.sin(i / 72 * 6.2832) * (LIMIT + 1)));
      for (i = 0; i <= 15; i++) {
        var b = 2.3 + i * 0.11, side = 2.2 * size;
        [-1, 1].forEach(function (k) { pts.push(probe(Math.sin(b) * reach + Math.cos(b) * side * k, 0, Math.cos(b) * reach - Math.sin(b) * side * k)); });
        var mast = reach - 6.6 * size; pts.push(probe(Math.sin(b) * mast, Y.HEAD * size, Math.cos(b) * mast));
      }
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      pts.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
      var z = Math.min((W - 16) / (x1 - x0), (top - 14) / (y1 - y0));
      base.f = 230 * z; base.cx = W / 2 - (x0 + x1) / 2 * z; base.cy = top / 2 - (y0 + y1) / 2 * z;
      framed = { key: key, o: base }; return base;
    }

    /* the cut through the water: the same chain and the same boat seen from the side, true to the metre */
    function cut(g, t, W, Hh, top, c, narrow) {
      var y0 = top + 2, hh = Hh - y0 - 8, i;
      var m = Math.min((W - 30) / (L + 15), (hh - 34) / (DEPTH + Y.HEAD + 0.6));
      var x0 = drag * 0.2, sx = function (v) { return (narrow ? 38 : 56) + v * m; }, sy = function (v) { return y0 + hh - 30 - v * m; };
      var sea = sy(DEPTH), bed = sy(0), swell = function (x) { return sea + Math.sin(x * 0.045 + t * 1.8) * 1.6 + Math.sin(x * 0.11 - t * 2.4) * 0.8; };
      g.save(); g.beginPath(); g.rect(8, y0, W - 16, hh); g.clip();
      var sky = g.createLinearGradient(0, y0, 0, sea); sky.addColorStop(0, '#08213a'); sky.addColorStop(1, '#1d4a6e'); g.fillStyle = sky; g.fillRect(8, y0, W - 16, sea - y0);
      var wg = g.createLinearGradient(0, sea, 0, bed); wg.addColorStop(0, '#1b6d94'); wg.addColorStop(1, '#0a2f4c'); g.fillStyle = wg; g.fillRect(8, sea, W - 16, bed - sea);
      /* light shafts */
      for (i = 0; i < 5; i++) { var lx = W * (0.08 + i * 0.21) + Math.sin(t * 0.4 + i * 2) * 14; g.fillStyle = 'rgba(170,230,255,.05)'; g.beginPath(); g.moveTo(lx, sea); g.lineTo(lx + 16, sea); g.lineTo(lx + 60, bed); g.lineTo(lx + 24, bed); g.fill(); }
      /* the bottom: sand with ripples, stones and weed */
      var ground = function (x) { return bed + Math.sin(x * 0.021 + 1) * 2.5 + Math.sin(x * 0.09) * 1.2; };
      var sg = g.createLinearGradient(0, bed - 3, 0, y0 + hh); sg.addColorStop(0, '#8a8260'); sg.addColorStop(0.25, '#5d5a45'); sg.addColorStop(1, '#2b3130');
      g.fillStyle = sg; g.beginPath(); g.moveTo(8, y0 + hh); for (i = 8; i <= W - 8; i += 6) g.lineTo(i, ground(i)); g.lineTo(W - 8, ground(W - 8)); g.lineTo(W - 8, y0 + hh); g.fill();
      for (i = 0; i < 70; i++) { var px = 8 + ((i * 0.618034) % 1) * (W - 16), py = ground(px) + 3 + ((i * 0.2717) % 1) * 20; g.fillStyle = i % 3 ? 'rgba(20,24,22,.35)' : 'rgba(230,220,180,.3)'; g.beginPath(); g.ellipse(px, py, 1 + i % 4, 0.8 + i % 2, 0, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(70,130,96,.75)'; g.lineWidth = 1.6;
      [0.1, 0.13, 0.62, 0.9, 0.93].forEach(function (u, n) { var wx = W * u; for (var k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(wx, ground(wx) + 2); g.quadraticCurveTo(wx + k * 5, ground(wx) - 7, wx + k * 7 + Math.sin(t * 1.2 + n + k) * 4, ground(wx) - 13 - (n % 3) * 3); g.stroke(); } });
      /* the boat, sails stowed; what is under water is veiled */
      var fx = sx(x0 + c.reach), origin = fx + Y.BOW[0] * m, lift = Math.sin(t * 1.3) * 1.2;
      var side = function (x, y, z) { return [origin + x * m, sea - y * m + lift, m, z]; };
      Y.cached(g, sprites.side, { cam: side, pos: [0, 0, 0], hdg: -Math.PI / 2, sails: 'down', keel: true, lod: D.lite ? 1 : 2, key: Math.round(m * 100) }, cv.k);
      g.fillStyle = 'rgba(28,110,150,.26)'; g.beginPath(); for (i = 8; i <= W - 8; i += 6) g.lineTo(i, swell(i)); g.lineTo(W - 8, bed - 6); g.lineTo(8, bed - 6); g.fill();
      g.strokeStyle = 'rgba(190,235,255,.9)'; g.lineWidth = 1.6; g.beginPath(); for (i = 8; i <= W - 8; i += 6) g.lineTo(i, swell(i)); g.stroke();
      /* the chain, link by link: from the bow roller down to the bottom, then lying on it to the anchor */
      var ax0 = sx(x0), pts = [], roller = [fx, sea - Y.BOW[1] * m + lift];
      for (i = 0; i <= 90; i++) { var d = c.reach * i / 90, h = rise(c, d), x = sx(x0 + d); pts.push([x, h <= 0 ? ground(x) - 1.5 : Math.min(ground(x) - 1.5, sy(h) + (roller[1] - sy(H)) * (h / H))]); }
      pts[pts.length - 1] = roller;
      var carry = 0, link = 0, step = Math.max(2.6, m * 0.13);
      for (i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        for (var at = step - carry; at <= len; at += step, link++) {
          var cx = a[0] + (b[0] - a[0]) * at / len, cy = a[1] + (b[1] - a[1]) * at / len;
          g.save(); g.translate(cx, cy); g.rotate(ang); g.strokeStyle = link % 2 ? '#9fb6c4' : '#eef5f9'; g.lineWidth = 1;
          g.beginPath(); g.ellipse(0, 0, step * 0.68, link % 2 ? 0.7 : step * 0.36, 0, 0, 7); g.stroke(); g.restore();
        }
        carry = (carry + len) % step;
      }
      /* the anchor: shank up to the chain, roll bar, plough dug into the sand */
      var k = Math.max(narrow ? 1.2 : 1.8, m / 8), ay = ground(ax0);
      g.save(); g.translate(ax0, ay - 2); g.scale(k, k); g.lineJoin = 'round'; g.lineCap = 'round';
      var steel = g.createLinearGradient(0, -10, 0, 8); steel.addColorStop(0, '#f4f7f9'); steel.addColorStop(1, '#7d94a3');
      g.strokeStyle = '#d7e3ea'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-9, 1); g.bezierCurveTo(-9, -12, -19, -11, -17, 3); g.stroke();   /* roll bar */
      g.fillStyle = steel; g.strokeStyle = '#2f4555'; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(1, -1.6); g.lineTo(-4, -3); g.lineTo(-13, 0); g.lineTo(-13, 2.6); g.lineTo(-4, 0); g.lineTo(1, 1); g.closePath(); g.fill(); g.stroke();   /* shank */
      g.beginPath(); g.moveTo(-8, 0.5); g.lineTo(-20, 3); g.lineTo(-13, 9); g.lineTo(-11, 3.5); g.closePath(); g.fill(); g.stroke();                               /* fluke */
      g.beginPath(); g.arc(0.5, -0.3, 1.5, 0, 7); g.stroke(); g.restore();
      g.fillStyle = 'rgba(132,124,92,.92)'; g.beginPath(); g.ellipse(ax0 - 13 * k, ay + 6 * k, 9 * k, 2.6 * k, 0.1, 0, 7); g.fill();   /* sand over the point */
      /* dimensions */
      var tick = function (x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
      g.strokeStyle = '#ffd98a'; g.fillStyle = '#ffe3a6'; g.lineWidth = 1.2; g.font = '700 ' + (narrow ? 10.5 : 13) + 'px system-ui,sans-serif'; g.textBaseline = 'middle';
      var vx = W - (narrow ? 34 : 52); tick(vx, sea + 2, vx, bed - 2); tick(vx - 5, sea + 2, vx + 5, sea + 2); tick(vx - 5, bed - 2, vx + 5, bed - 2);
      g.textAlign = 'right'; g.fillText(DEPTH + ' m', vx - 8, (sea + bed) / 2);
      var by = y0 + hh - 12; tick(ax0, by, fx, by); tick(ax0, by - 5, ax0, by + 5); tick(fx, by - 5, fx, by + 5);
      var label = L + ' m  \u00b7  ' + num(L / H, 1) + ' : 1  \u00b7  \u2194 ' + num(c.reach, 1) + ' m', lw = g.measureText(label).width + 16, mid = Math.max(lw / 2 + 12, (ax0 + fx) / 2);
      g.textAlign = 'center'; g.fillStyle = 'rgba(8,24,36,.92)'; g.fillRect(mid - lw / 2, by - 10, lw, 20); g.fillStyle = '#ffe3a6'; g.fillText(label, mid, by + 1);
      g.textAlign = 'left';
      g.restore();
      g.strokeStyle = 'rgba(120,190,235,.3)'; g.lineWidth = 1; g.strokeRect(8.5, y0 + 0.5, W - 17, hh - 1);
    }

    function paint(t, wind, bearing) {
      if (t > drawn && t - drawn < 0.03) return;                         /* thirty pictures a second */
      if (!cv.fit()) return;
      drawn = t;
      var g = cv.ctx, W = cv.w, Hh = cv.h, narrow = W < 440, top = Hh * 0.56;
      var c = chain(wind), away = drag + c.reach + GPS, alarm = away > LIMIT, i;
      var dx = Math.sin(bearing), dz = Math.cos(bearing), ax = dx * drag, az = dz * drag;
      /* the view from above is framed so that the whole boat, mast included, stays above the section: the boat only
         ever lies on the near side of the anchor (bearings 2.4 to 3.9), and the frame widens when the anchor drags */
      var size = narrow ? 2 : 1.7, reach = Math.round(Math.max(LIMIT + 1, drag + c.reach + 10.6 * size + 1));
      var frame = frameFor(W, top, reach, size), cam = D.camera(frame);
      var P = function (x, y, z) { return cam(x, y * V, z); };
      function circle(r, y, x0, z0) { var pts = []; for (var j = 0; j < 72; j++) pts.push(P(x0 + Math.cos(j / 72 * 6.2832) * r, y, z0 + Math.sin(j / 72 * 6.2832) * r)); return pts; }
      function paintGround(g) {
      var gr = g.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#0a3050'); gr.addColorStop(0.7, '#082a45'); gr.addColorStop(1, '#061c30');
      g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
      /* the sea bed: a disc of sand with its relief lines */
      D.path(g, circle(reach + 3, -DEPTH, 0, 0), true);
      var p0 = P(-30, -DEPTH, 25), sand = g.createRadialGradient(p0[0], p0[1], 0, p0[0], p0[1], W * 0.8); sand.addColorStop(0, '#3d5a58'); sand.addColorStop(1, '#152f3a');
      g.fillStyle = sand; g.fill();
      g.lineWidth = 1; g.strokeStyle = 'rgba(200,225,200,.13)';
      [10, 20, 30, 40].forEach(function (r) { D.path(g, circle(r, -DEPTH, 0, 0), true); g.stroke(); });
      for (i = 0; i < 90; i++) { var an = i * 2.39996, rr = 43 * Math.sqrt((i + .5) / 90), q = P(Math.cos(an) * rr, -DEPTH, Math.sin(an) * rr); g.fillStyle = 'rgba(210,225,190,' + (0.10 + 0.1 * ((i * 7) % 3)) + ')'; g.beginPath(); g.ellipse(q[0], q[1], q[2] * (0.25 + (i % 4) * 0.12), q[2] * 0.14, 0, 0, 7); g.fill(); }

      /* the water: a clear disc over the bottom, with moving swell */
      D.path(g, circle(reach + 3, 0, 0, 0), true);
      var w0 = P(-30, 0, 30), sea = g.createRadialGradient(w0[0], w0[1], 0, w0[0], w0[1], W * 0.9); sea.addColorStop(0, 'rgba(96,180,225,.24)'); sea.addColorStop(1, 'rgba(20,90,140,.16)');
      g.fillStyle = sea; g.fill(); g.strokeStyle = 'rgba(150,215,245,.35)'; g.lineWidth = 1; g.stroke();
      }
      var gk = cv.cv.width + 'x' + cv.cv.height + ':' + reach;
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

      /* the boat: bow on the chain, head to wind, sails stowed (drawn larger than the ground, to be seen) */
      var bow = [ax + dx * bx, az + dz * bx], head = bearing + Math.PI, off = Y.BOW[0] * size;
      var boat = { cam: cam, pos: [bow[0] + dx * off, 0, bow[1] + dz * off], hdg: head, scale: size, sails: 'down', lod: D.lite ? 1 : 2,
        key: 'top' };
      D.path(g, Y.outline(boat).map(function (p) { return P(p[0] + 1.6, 0, p[1] - 1); }), true); g.fillStyle = 'rgba(0,10,20,.42)'; g.fill();
      Y.cached(g, sprites.top, boat, cv.k);
      var gps = [bow[0] + dx * GPS, bow[1] + dz * GPS], Gp = cam(gps[0], 4, gps[1]); g.fillStyle = '#e8742a'; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(Gp[0], Gp[1], 4, 0, 7); g.fill(); g.stroke();
      /* wind: streaks over the water, towards the boat's stern, faster when it blows harder */
      g.lineWidth = 1.4;
      for (i = 0; i < 14; i++) {
        var u = ((t * wind * 0.012 + i * 0.137) % 1), off = ((i * 0.6180339) % 1) * 60 - 30, along = u * 80 - 42;
        var q0 = P(dx * along + dz * off, 4.5, dz * along - dx * off), q1 = P(dx * (along + 2 + wind * 0.14) + dz * off, 4.5, dz * (along + 2 + wind * 0.14) - dx * off);
        g.strokeStyle = 'rgba(220,240,255,' + (Math.sin(u * Math.PI) * Math.min(0.6, wind / 55)).toFixed(3) + ')'; D.path(g, [q0, q1]); g.stroke();
      }

      cut(g, t, W, Hh, top, c, narrow);

      var lp = P(LIMIT * 0.62, 0, LIMIT * 0.78);
      var half = tag.offsetWidth / 2 + 4;   // the label stays inside the frame, however long its translation
      tag.style.transform = 'translate(' + Math.max(half, Math.min(stage.clientWidth - half, lp[0])).toFixed(0) + 'px,' + (lp[1] - 4).toFixed(0) + 'px) translate(-50%,-100%)';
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
