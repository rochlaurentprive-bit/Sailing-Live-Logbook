/* NOROHE drawn scenes: plain SVG/canvas, no library. A scene only runs while it is on screen.
   With "reduce motion" each scene is drawn once, complete and still. */
(function () {
  'use strict';
  var REDUCE = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var NS = 'http://www.w3.org/2000/svg';
  var list = [], running = false, last = 0, frozen = false;

  function $(el, s) { return el.querySelector(s); }
  function $$(el, s) { return Array.prototype.slice.call(el.querySelectorAll(s)); }
  function lang() { return document.documentElement.lang || 'en'; }
  function num(v, d) { var s = v.toFixed(d || 0); return lang() === 'en' ? s : s.replace('.', ','); }
  function set(e, a) { if (e) for (var k in a) e.setAttribute(k, a[k]); }
  function txt(e, s) { if (e && e.textContent !== s) e.textContent = s; }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ramp(t, a, b) { return clamp((t - a) / (b - a)); }
  function ease(p) { return p * p * (3 - 2 * p); }
  function show(e, o) { if (e) e.setAttribute('opacity', o.toFixed(3)); }
  function drawn(e, p) { if (!e) return; e.style.strokeDasharray = '1 1'; e.style.strokeDashoffset = String(1 - p); }

  /* moving dots along every path[data-flow]; data-flow = dots per path */
  function flows(el) {
    return $$(el, 'path[data-flow]').map(function (p) {
      var n = +p.getAttribute('data-flow') || 3, g = document.createElementNS(NS, 'g'), dots = [];
      g.setAttribute('class', 'dots ' + (p.getAttribute('data-kind') || ''));
      for (var i = 0; i < n; i++) { var c = document.createElementNS(NS, 'circle'); c.setAttribute('r', p.getAttribute('data-r') || '4'); g.appendChild(c); dots.push(c); }
      p.parentNode.insertBefore(g, p.nextSibling);
      var L = 0, pos = 0;
      return {
        path: p, group: g, rate: 90,
        step: function (dt, alpha) {
          if (!L) { try { L = p.getTotalLength(); } catch (e) { return; } }
          pos += dt * this.rate;
          for (var i = 0; i < dots.length; i++) {
            var d = ((pos + i * L / n) % L + L) % L, q = p.getPointAtLength(d);
            dots[i].setAttribute('cx', q.x.toFixed(1)); dots[i].setAttribute('cy', q.y.toFixed(1));
          }
          g.setAttribute('opacity', alpha == null ? 1 : alpha);
        }
      };
    });
  }

  var F = {};

  /* ---------- home: the boat wakes up ---------- */
  F.hero = function (el) {
    var boat = $(el, '.boat'), draws = $$(el, '.dr'), sensors = $$(el, '.sn'), chips = $$(el, '.chip'), cables = $$(el, '.cable'),
      fl = flows(el), waves = $$(el, '.wave'), screen = $(el, '.screen'), arcs = $$(el, '.arc'), vane = $(el, '.vane'),
      streaks = $(el, '.streaks'), sonar = $$(el, '.sonar'), sails = $(el, '.sails');
    var vals = { wind: $$(el, '[data-v=wind]'), depth: $$(el, '[data-v=depth]'), speed: $$(el, '[data-v=speed]'), batt: $$(el, '[data-v=batt]'), cabin: $$(el, '[data-v=cabin]'), ais: $$(el, '[data-v=ais]') };
    var cx = +el.getAttribute('data-cx'), cy = +el.getAttribute('data-cy');
    function put(a, s) { a.forEach(function (e) { txt(e, s); }); }
    return {
      still: 30,
      draw: function (t, dt) {
        draws.forEach(function (p, i) { drawn(p, ease(ramp(t, 0.1 + i * 0.07, 1.3 + i * 0.07))); });
        show(sails, ease(ramp(t, 1.0, 1.9)));
        sensors.forEach(function (s, i) { show(s, ramp(t, 1.5 + i * 0.22, 1.8 + i * 0.22)); });
        cables.forEach(function (p, i) { drawn(p, ease(ramp(t, 1.8 + i * 0.12, 2.8 + i * 0.12))); });
        fl.forEach(function (f, i) { f.rate = f.path.classList.contains('air') ? 130 : 110; f.step(dt, ramp(t, 2.6 + i * 0.1, 3.2 + i * 0.1)); });
        arcs.forEach(function (a, i) { var p = (t * 0.7 - i * 0.22) % 1; if (p < 0) p += 1; show(a, ramp(t, 3.4, 3.8) * (REDUCE ? 0.6 : 1 - p)); });
        show(screen, ease(ramp(t, 4.0, 5.0)));
        chips.forEach(function (c, i) { show(c, ease(ramp(t, 2.8 + (i % 6) * 0.25, 3.3 + (i % 6) * 0.25))); });
        var roll = Math.sin(t * 0.9) * 1.3;
        set(boat, { transform: 'rotate(' + roll.toFixed(2) + ' ' + cx + ' ' + cy + ')' });
        set(vane, { transform: 'rotate(' + (Math.sin(t * 1.7) * 14 + Math.sin(t * 0.6) * 9).toFixed(1) + ' 400 58)' });
        waves.forEach(function (w, i) { set(w, { transform: 'translate(' + (-((t * (14 + i * 11)) % 200)).toFixed(1) + ' 0)' }); });
        set(streaks, { transform: 'translate(' + ((t * 70) % 240 - 120).toFixed(1) + ' 0)' });
        show(streaks, ramp(t, 0.8, 2) * 0.8);
        sonar.forEach(function (s, i) { var p = (t * 0.55 + i / 3) % 1; set(s, { transform: 'translate(450 512) scale(' + (0.3 + p * 1.5).toFixed(2) + ')' }); show(s, ramp(t, 2.4, 3) * (1 - p)); });
        put(vals.wind, num(14.2 + Math.sin(t * 0.8) * 1.3 + Math.sin(t * 2.3) * 0.4, 1) + ' kn');
        put(vals.depth, num(8.4 + Math.sin(t * 0.35) * 1.6, 1) + ' m');
        put(vals.speed, num(5.8 + Math.sin(t * 0.55) * 0.4, 1) + ' kn');
        put(vals.batt, num(13.1 + Math.sin(t * 0.2) * 0.06, 2) + ' V');
        put(vals.cabin, num(19.3 + Math.sin(t * 0.12) * 0.2, 1) + ' °C');
        put(vals.ais, '2');
      }
    };
  };

  /* ---------- instruments: true and apparent wind ---------- */
  F.wind = function (el) {
    var bsI = $(el, '[data-in=bs]'), twaI = $(el, '[data-in=twa]'), user = false, TWS = 12;
    [bsI, twaI].forEach(function (i) { i.addEventListener('input', function () { user = true; if (REDUCE || frozen) api.draw(api.t || 3, 0); }); });
    var api = {
      still: 3,
      draw: function (t) {
        this.t = t;
        if (!user) { bsI.value = (4.5 + 3.5 * Math.sin(t * 0.7 - 1)).toFixed(1); twaI.value = Math.round(85 + 35 * Math.sin(t * 0.23)); }
        var vb = +bsI.value, a = +twaI.value * Math.PI / 180;
        var x = TWS * Math.sin(a), y = TWS * Math.cos(a) + vb, awa = Math.atan2(x, y) * 180 / Math.PI, aws = Math.hypot(x, y);
        set($(el, '.n-true'), { transform: 'rotate(' + (+twaI.value) + ' 210 210)' });
        set($(el, '.n-app'), { transform: 'rotate(' + awa.toFixed(1) + ' 210 210)' });
        txt($(el, '.v-aws'), num(aws, 1)); txt($(el, '.v-awa'), Math.round(awa) + '°');
        txt($(el, '.v-twa'), Math.round(+twaI.value) + '°');
        $$(el, '.v-bs').forEach(function (e) { txt(e, num(vb, 1) + ' kn'); });
        txt($(el, '.o-twa'), Math.round(+twaI.value) + '°');
        var k = 13, Bx = 170, By = 265, P1x = Bx + k * TWS * Math.sin(a), P1y = By - k * TWS * Math.cos(a), P2y = P1y - k * vb;
        set($(el, '.t-true'), { x1: P1x, y1: P1y, x2: Bx, y2: By });
        set($(el, '.t-head'), { x1: P1x, y1: P2y, x2: P1x, y2: P1y });
        set($(el, '.t-app'), { x1: P1x, y1: P2y, x2: Bx, y2: By });
        show($(el, '.t-head'), vb < 0.4 ? 0 : 1);
      }
    };
    return api;
  };

  /* ---------- AIS: closest approach ---------- */
  F.ais = function (el) {
    var PX = 110, own0 = { x: 230, y: 440 }, t0 = { x: 526, y: 262 };
    return {
      still: 4,
      draw: function (t) {
        var T = t % 14, min = T * 1.3, h = min / 60;          /* simulated minutes */
        var o = { x: own0.x, y: own0.y - 6 * h * PX }, g = { x: t0.x - 12 * h * PX, y: t0.y };
        var tcpa = 14 - min, rest = Math.max(tcpa, 0) / 60;
        var oc = { x: o.x, y: o.y - 6 * rest * PX }, gc = { x: g.x - 12 * rest * PX, y: g.y };
        set($(el, '.own'), { transform: 'translate(' + o.x + ' ' + o.y.toFixed(1) + ')' });
        set($(el, '.tgt'), { transform: 'translate(' + g.x.toFixed(1) + ' ' + g.y + ')' });
        set($(el, '.ring'), { cx: o.x, cy: o.y });
        set($(el, '.p-own'), { x1: o.x, y1: o.y, x2: oc.x, y2: oc.y }); set($(el, '.p-tgt'), { x1: g.x, y1: g.y, x2: gc.x, y2: gc.y });
        set($(el, '.p-cpa'), { x1: oc.x, y1: oc.y, x2: gc.x, y2: gc.y }); set($(el, '.d-own'), { cx: oc.x, cy: oc.y }); set($(el, '.d-tgt'), { cx: gc.x, cy: gc.y });
        var danger = tcpa > 0 && tcpa < 12;
        el.classList.toggle('danger', danger);
        txt($(el, '.v-cpa'), 'CPA ' + num(0.25, 2) + ' NM');
        txt($(el, '.v-tcpa'), 'TCPA ' + Math.max(0, Math.ceil(tcpa)) + ' min');
        show($(el, '.lb-alarm'), danger ? 1 : 0); show($(el, '.lb-watch'), danger ? 0 : 1);
        set($(el, '.sail2'), { transform: 'translate(' + (110 + T * 2.4).toFixed(1) + ' ' + (150 + T).toFixed(1) + ') rotate(115)' });
        show($(el, '.pred'), tcpa > 0 ? 1 : 0);
      }
    };
  };

  /* ---------- radar (demonstration) ---------- */
  F.radar = function (el) {
    var blips = $$(el, '.blip'), sw = $(el, '.sweep');
    return {
      still: 2.4,
      draw: function (t) {
        var a = (t * 110) % 360;
        set(sw, { transform: 'rotate(' + a.toFixed(1) + ' 250 250)' });
        blips.forEach(function (b) { var age = (a - +b.getAttribute('data-a') + 360) % 360; show(b, REDUCE ? 0.9 : Math.max(0.12, 1 - age / 330)); });
      }
    };
  };

  /* ---------- anchor watch ---------- */
  F.anchor = function (el) {
    var A = { x: 300, y: 250 }, R = 130, trail = [];
    return {
      still: 15,
      draw: function (t) {
        var T = t % 18;
        var ang = 180 + 62 * ease(ramp(T, 1, 8)) + Math.sin(T * 2.1) * 6;    /* downwind bearing, clockwise from north */
        var drag = ease(ramp(T, 9, 15)) * 100;
        var r = ang * Math.PI / 180, ax = A.x + Math.sin(r) * drag, ay = A.y - Math.cos(r) * drag;
        var bx = ax + Math.sin(r) * 102, by = ay - Math.cos(r) * 102;
        var d = Math.hypot(bx - A.x, by - A.y), alarm = d > R;
        if (T < 0.1) trail = [];
        var lastP = trail[trail.length - 1];
        if (!lastP || Math.hypot(lastP[0] - bx, lastP[1] - by) > 3) trail.push([bx, by]);
        if (REDUCE || (trail.length < 3 && T > 2)) { trail = []; for (var q = 0; q <= 40; q++) { var s = T * q / 40, an = (180 + 62 * ease(ramp(s, 1, 8)) + Math.sin(s * 2.1) * 6) * Math.PI / 180, dr = ease(ramp(s, 9, 15)) * 100 + 102; trail.push([A.x + Math.sin(an) * dr, A.y - Math.cos(an) * dr]); } }
        set($(el, '.trail'), { points: trail.map(function (p) { return p[0].toFixed(0) + ',' + p[1].toFixed(0); }).join(' ') });
        set($(el, '.chain'), { x1: ax, y1: ay, x2: bx, y2: by });
        set($(el, '.anch'), { transform: 'translate(' + ax.toFixed(1) + ' ' + ay.toFixed(1) + ')' });
        set($(el, '.abt'), { transform: 'translate(' + bx.toFixed(1) + ' ' + by.toFixed(1) + ') rotate(' + ((ang + 180) % 360).toFixed(1) + ')' });
        set($(el, '.windarrow'), { transform: 'rotate(' + ((ang + 180) % 360).toFixed(1) + ' 520 90)' });
        el.classList.toggle('alarm', alarm);
        show($(el, '.lb-ok'), alarm ? 0 : 1); show($(el, '.lb-al'), alarm ? 1 : 0);
        txt($(el, '.v-dist'), Math.round(d / R * 40) + ' m / 40 m');
        $$(el, '.siren').forEach(function (s, i) { var p = (t * 0.9 + i / 3) % 1; set(s, { r: (20 + p * 90).toFixed(0), cx: bx, cy: by }); show(s, alarm ? 1 - p : 0); });
      }
    };
  };

  /* ---------- man overboard: hold the button ---------- */
  F.mob = function (el) {
    var btn = $(el, '.mobbtn'), ring = $(el, '.mobfill'), holdAt = 0, mark = null, user = false, now = 0;
    function x(t) { return 70 + ((t * 38) % 470); }
    function drop() { mark = { x: x(now), t: now }; el.classList.add('marked'); if (navigator.vibrate) { try { navigator.vibrate(80); } catch (e) { } } }
    var timer = 0, t1 = 0;
    function down(e) { if (e.type === 'keydown' && e.key !== ' ' && e.key !== 'Enter') return; if (e.type === 'keydown') e.preventDefault(); if (timer) return; user = true; mark = null; el.classList.remove('marked'); btn.classList.add('holding'); t1 = Date.now(); timer = setTimeout(function () { drop(); timer = 0; btn.classList.remove('holding'); if (REDUCE || frozen) api.draw(now, 0); }, 1000); }
    function up() { if (timer) { clearTimeout(timer); timer = 0; } btn.classList.remove('holding'); }
    btn.addEventListener('pointerdown', down); btn.addEventListener('keydown', down);
    ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur'].forEach(function (n) { btn.addEventListener(n, up); });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    var api = {
      still: 8,
      draw: function (t) {
        now = t;
        if (!user) { var T = t % 12.4; if (T < 3) { mark = null; } else if (T > 4 && !mark) { mark = { x: x(t - T + 4), t: t - T + 4 }; } el.classList.toggle('marked', !!mark); ring.style.strokeDashoffset = String(1 - ramp(T, 3, 4)); }
        else ring.style.strokeDashoffset = timer ? String(1 - clamp((Date.now() - t1) / 1000)) : (mark ? '0' : '1');
        var bx = x(t), by = 120 + Math.sin(t * 1.6) * 4;
        set($(el, '.mboat'), { transform: 'translate(' + bx.toFixed(1) + ' ' + by.toFixed(1) + ')' });
        show($(el, '.person'), mark ? 1 : 0); show($(el, '.back'), mark ? 1 : 0);
        if (mark) {
          var dist = Math.abs(bx - mark.x);
          set($(el, '.person'), { transform: 'translate(' + mark.x.toFixed(1) + ' ' + (150 + Math.sin(t * 2.4) * 3).toFixed(1) + ')' });
          set($(el, '.back'), { x1: bx, y1: by + 14, x2: mark.x, y2: 150 });
          txt($(el, '.v-d'), Math.round(dist * 0.9) + ' m'); txt($(el, '.v-b'), (bx >= mark.x ? 270 : 90) + '°');
        } else { txt($(el, '.v-d'), '--'); txt($(el, '.v-b'), '--'); }
      }
    };
    return api;
  };

  /* ---------- low pressure system (northern hemisphere) ---------- */
  F.low = function (el) {
    var cv = $(el, 'canvas'), ctx = cv.getContext('2d'), W = 0, H = 0, s = 1, ox = 0, oy = 0, P = [], C = { x: 440, y: 290 };
    function size() {
      var r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 1.5);
      if (Math.round(r.width * d) === cv.width && Math.round(r.height * d) === cv.height) return;
      cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); W = cv.width; H = cv.height;
      s = Math.max(W / 1000, H / 560); ox = (W - 1000 * s) / 2; oy = (H - 560 * s) / 2;
      var n = r.width < 600 ? 260 : 620; P = []; for (var i = 0; i < n; i++) P.push(spawn({}));
    }
    function spawn(p) { p.x = -80 + Math.random() * 1160; p.y = -80 + Math.random() * 720; p.life = 1 + Math.random() * 4; p.tail = []; return p; }
    function vel(x, y) {
      var dx = x - C.x, dy = (y - C.y) * 1.25, r = Math.hypot(dx, dy) || 1, v = 150 * Math.min(r / 90, 1) / (1 + r / 420);
      return [(dy / r - 0.36 * dx / r) * v, (-dx / r - 0.36 * dy / r) * v * 0.82];
    }
    function paint(dt) {
      size(); ctx.clearRect(0, 0, W, H); ctx.lineCap = 'round';
      P.forEach(function (p) {
        p.life -= dt; var u = vel(p.x, p.y); p.x += u[0] * dt; p.y += u[1] * dt;
        p.tail.push([p.x, p.y]); if (p.tail.length > 14) p.tail.shift();
        if (p.life < 0 || Math.hypot(p.x - C.x, p.y - C.y) < 24) { spawn(p); return; }
        if (p.tail.length < 3) return;
        var sp = Math.hypot(u[0], u[1]);
        ctx.strokeStyle = sp > 108 ? 'rgba(242,177,52,.85)' : sp > 88 ? 'rgba(130,220,200,.75)' : 'rgba(79,179,232,.65)';
        ctx.lineWidth = 1.8 * s; ctx.beginPath();
        p.tail.forEach(function (q, i) { var X = ox + q[0] * s, Y = oy + q[1] * s; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
        ctx.stroke();
      });
      var bx = 700, by = 400, u = vel(bx, by), a = Math.atan2(u[1], u[0]) * 180 / Math.PI;
      set($(el, '.wx-arrow'), { transform: 'translate(' + bx + ' ' + by + ') rotate(' + a.toFixed(0) + ')' });
    }
    var warmed = 0;
    return {
      still: 1,
      draw: function (t, dt) { size(); if (warmed !== cv.width) { warmed = cv.width; for (var i = 0; i < 24; i++) paint(0.05); } paint(Math.max(dt, REDUCE ? 0.001 : 0)); }
    };
  };

  /* ---------- laylines ---------- */
  F.layline = function (el) {
    var S = [150, 520], K = [423, 217], M = [300, 80], L1 = Math.hypot(K[0] - S[0], K[1] - S[1]), L2 = Math.hypot(M[0] - K[0], M[1] - K[1]);
    return {
      still: 3.6,
      draw: function (t) {
        var T = t % 13, d = Math.min(T * 58, L1 + L2), x, y, h, a = S, b = K;
        if (d < L1) { x = S[0] + (K[0] - S[0]) * d / L1; y = S[1] + (K[1] - S[1]) * d / L1; h = 42; }
        else { var q = (d - L1) / L2; x = K[0] + (M[0] - K[0]) * q; y = K[1] + (M[1] - K[1]) * q; h = -42; }
        set($(el, '.lboat'), { transform: 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + h + ')' });
        set($(el, '.wake'), { points: S.join(',') + (d > L1 ? ' ' + K.join(',') : '') + ' ' + x.toFixed(0) + ',' + y.toFixed(0) });
        var left = (L1 - d) / 58, state = d < L1 - 12 ? 0 : d < L1 + 40 ? 1 : 2;
        show($(el, '.ll-in'), state === 0 ? 1 : 0); show($(el, '.ll-now'), state === 1 ? 1 : 0); show($(el, '.ll-on'), state === 2 ? 1 : 0);
        txt($(el, '.v-min'), state === 0 ? Math.max(1, Math.ceil(left * 1.4)) + ' min' : '');
        $(el, '.lay-r').classList.toggle('hot', state === 1);
      }
    };
  };

  /* ---------- routing isochrones ---------- */
  F.iso = function (el) {
    var fronts = $$(el, '.front'), route = $(el, '.route'), S = [70, 400], I = { x: 300, y: 240, a: 92, b: 62 };
    fronts.forEach(function (f, i) {
      var pts = [], R = (i + 1) * 78;
      for (var deg = -8; deg <= 98; deg += 3) {
        var a = deg * Math.PI / 180, sp = 0.86 + 0.14 * Math.sin(a * 3 + 0.6), x = S[0], y = S[1];
        for (var r = 0; r <= R * sp; r += 4) {
          var nx = S[0] + Math.cos(a) * r, ny = S[1] - Math.sin(a) * r;
          if (Math.pow((nx - I.x) / (I.a + 8), 2) + Math.pow((ny - I.y) / (I.b + 8), 2) < 1 || nx > 585 || ny < 20) break;
          x = nx; y = ny;
        }
        pts.push((pts.length ? 'L' : 'M') + x.toFixed(0) + ' ' + y.toFixed(0));
      }
      f.setAttribute('d', pts.join(''));
    });
    return {
      still: 20,
      draw: function (t) {
        var T = REDUCE ? 8 : t % 10;
        fronts.forEach(function (f, i) { drawn(f, ease(ramp(T, i * 0.55, i * 0.55 + 0.7))); show(f, T > i * 0.55 ? 1 - i * 0.07 : 0); });
        var p = ease(ramp(T, 4.6, 7.2));
        drawn(route, p); show(route, p > 0 ? 1 : 0);
        if (route.getTotalLength) { var q = route.getPointAtLength(route.getTotalLength() * p); set($(el, '.rboat'), { cx: q.x, cy: q.y }); }
      }
    };
  };

  /* ---------- tide and water under the keel ---------- */
  F.tide = function (el) {
    return {
      still: 5,
      draw: function (t) {
        var c = Math.cos(t * 2 * Math.PI / 11), y = 140 - 46 * c;
        var d = 'M0 ' + y.toFixed(1); for (var x = 0; x <= 600; x += 30) d += ' L' + x + ' ' + (y + Math.sin(x * 0.045 + t * 2) * 3).toFixed(1);
        set($(el, '.water'), { d: d + ' L600 360 L0 360 Z' });
        set($(el, '.tboat'), { transform: 'translate(300 ' + y.toFixed(1) + ')' });
        var keel = y + 74, bed = 286, gap = bed - keel;
        set($(el, '.gap'), { y1: keel, y2: bed }); set($(el, '.gaplb'), { transform: 'translate(322 ' + ((keel + bed) / 2).toFixed(1) + ')' });
        txt($(el, '.v-uk'), num(gap / 26, 1) + ' m');
        el.classList.toggle('low', gap < 45);
        set($(el, '.tdot'), { cx: 30 + ((t / 11) % 1) * 160, cy: 40 - 18 * c });
      }
    };
  };

  /* ---------- energy flow ---------- */
  F.energy = function (el) {
    var hourI = $(el, '[data-in=hour]'), user = false, fl = flows(el), by = {};
    fl.forEach(function (f) { by[f.path.getAttribute('data-src')] = f; });
    function power(h) {
      var sol = h > 6.5 && h < 19.5 ? Math.round(Math.sin((h - 6.5) / 13 * Math.PI) * 190) : 0;
      return { solar: sol, shore: 0, alt: h >= 9 && h < 10.5 ? 220 : 0, fridge: (h % 2) < 1.2 ? 48 : 6, nav: 24, light: (h >= 19.5 || h < 1) ? 22 : (h < 7 ? 6 : 0) };
    }
    var soc = [], c = 68; for (var i = 0; i <= 96; i++) { var p = power(i / 4); c += (p.solar + p.shore + p.alt - p.fridge - p.nav - p.light) * 0.25 / 40; c = Math.max(30, Math.min(100, c)); soc.push(c); }
    hourI.addEventListener('input', function () { user = true; if (REDUCE || frozen) api.draw(0, 0.6); });
    var api = {
      still: 7.5,
      draw: function (t, dt) {
        if (!user) hourI.value = ((6 + t * 1.5) % 24).toFixed(2);
        var h = +hourI.value, p = power(h), pc = soc[Math.round(h * 4)];
        Object.keys(by).forEach(function (k) { var f = by[k], w = p[k]; f.rate = 30 + w * 0.8; f.step(dt, w > 7 ? 1 : 0); f.path.style.strokeWidth = String(w > 7 ? 2 + w / 28 : 1.5); f.path.classList.toggle('off', w <= 7); });
        Object.keys(p).forEach(function (k) { txt($(el, '.w-' + k), p[k] + ' W'); });
        txt($(el, '.v-soc'), Math.round(pc) + ' %');
        set($(el, '.fill'), { y: (330 - pc * 1.2).toFixed(1), height: (pc * 1.2).toFixed(1) });
        var hh = Math.floor(h), mm = Math.floor((h - hh) * 4) * 15;
        txt($(el, '.o-hour'), (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm);
        var day = clamp(Math.sin((h - 6) / 13 * Math.PI) * 1.6);
        show($(el, '.sun'), day); show($(el, '.moon'), 1 - day); el.style.setProperty('--day', day.toFixed(2));
      }
    };
    return api;
  };

  /* ---------- climate on the plan of the boat ---------- */
  F.climate = function (el) {
    var curve = $(el, '.pcurve'), dot = $(el, '.pdot');
    return {
      still: 9,
      draw: function (t) {
        $$(el, '.cs').forEach(function (c, i) {
          show(c, ramp(t, 0.3 + i * 0.35, 0.8 + i * 0.35));
          var base = +c.getAttribute('data-t'), h = +c.getAttribute('data-h');
          txt($(c, '.v-t'), num(base + Math.sin(t * 0.4 + i * 2) * 0.3, 1) + ' °C');
          txt($(c, '.v-h'), Math.round(h + Math.sin(t * 0.3 + i) * 2) + ' %');
        });
        $$(el, '.pulse').forEach(function (c, i) { var p = (t * 0.6 + i * 0.27) % 1; set(c, { r: (7 + p * 22).toFixed(1) }); show(c, REDUCE ? 0 : 1 - p); });
        var p = REDUCE ? 1 : ease(ramp(t % 11, 0.4, 7));
        drawn(curve, p);
        if (curve.getTotalLength) { var q = curve.getPointAtLength(curve.getTotalLength() * p); set(dot, { cx: q.x, cy: q.y }); }
        txt($(el, '.v-hpa'), Math.round(1018 - 4 * p) + ' hPa');
      }
    };
  };

  /* ---------- logbook writes itself ---------- */
  F.log = function (el) {
    var track = $(el, '.track'), pins = $$(el, '.pin'), items = $$(el, '.entries li'), boat = $(el, '.lgboat');
    return {
      still: 20,
      draw: function (t) {
        var p = REDUCE ? 1 : ramp(t % 12, 0.3, 9);
        drawn(track, p);
        if (track.getTotalLength) { var L = track.getTotalLength(), q = track.getPointAtLength(L * p), q2 = track.getPointAtLength(Math.min(L, L * p + 3));
          set(boat, { transform: 'translate(' + q.x.toFixed(1) + ' ' + q.y.toFixed(1) + ') rotate(' + (Math.atan2(q2.x - q.x, q.y - q2.y) * 180 / Math.PI || 0).toFixed(0) + ')' }); }
        pins.forEach(function (pin, i) { var on = p >= +pin.getAttribute('data-at') - 0.002 && (p > 0.001); pin.classList.toggle('on', on); if (items[i]) items[i].classList.toggle('on', on); });
      }
    };
  };

  /* ---------- papers: scan, deadlines, lock ---------- */
  F.papers = function (el) {
    return {
      still: 9,
      draw: function (t) {
        var T = REDUCE ? 9 : t % 11;
        $$(el, '.doc').forEach(function (d, i) { var p = ease(ramp(T, 0.2 + i * 0.5, 1.1 + i * 0.5)); set(d, { transform: 'translate(0 ' + ((1 - p) * -90).toFixed(1) + ')' }); show(d, p); });
        var sc = ramp(T, 2.4, 4.4); set($(el, '.scan'), { y: (60 + sc * 210).toFixed(1) }); show($(el, '.scan'), sc > 0 && sc < 1 ? 1 : 0);
        $$(el, '.badge').forEach(function (b, i) { show(b, ramp(T, 4.3 + i * 0.4, 4.7 + i * 0.4)); });
        var lk = ease(ramp(T, 6, 6.8)); set($(el, '.shackle'), { transform: 'translate(0 ' + ((1 - lk) * -16).toFixed(1) + ')' });
        el.classList.toggle('locked', lk > 0.95);
        show($(el, '.locklb'), ramp(T, 6.8, 7.4));
      }
    };
  };

  /* ---------- wiring diagram (Raspberry Pi page) ---------- */
  F.wiring = function (el) {
    var fl = flows(el), dr = $$(el, '.dr'), since = 0, mode = el.getAttribute('data-mode'), user = false;
    function setMode(m) { mode = m; el.setAttribute('data-mode', m); $$(el, '[data-m]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-m') === m ? 'true' : 'false'); }); }
    $$(el, '[data-m]').forEach(function (b) { b.addEventListener('click', function () { user = true; setMode(b.getAttribute('data-m')); since = api.t || 0; if (REDUCE || frozen) api.draw(since + 20, 0.3); }); });
    var api = {
      still: 20,
      draw: function (t, dt) {
        this.t = t;
        if (!user && !REDUCE) { var m = (t % 18) < 9 ? 'direct' : 'pi'; if (m !== mode) { setMode(m); since = t; } }
        var u = t - since;
        dr.forEach(function (p) { var o = +p.getAttribute('data-o') || 0; drawn(p, ease(ramp(u, o, o + 0.8))); });
        fl.forEach(function (f) { var o = +f.path.getAttribute('data-o') || 0; f.rate = 80; f.step(dt, ramp(u, o + 0.6, o + 1.1)); });
      }
    };
    return api;
  };

  /* ---------- hardware levels ---------- */
  F.levels = function (el) {
    var fl = flows(el);
    var secs = $$(document, '[data-level]');
    function pick() { var mid = window.innerHeight * 0.55, lv = 1; secs.forEach(function (s) { if (s.getBoundingClientRect().top < mid) lv = +s.getAttribute('data-level'); }); el.setAttribute('data-lv', REDUCE ? 3 : lv); }
    window.addEventListener('scroll', pick, { passive: true }); pick();
    return { still: 3, draw: function (t, dt) { fl.forEach(function (f) { f.rate = 60; f.step(dt, 1); }); } };
  };

  /* ---------- integration diagram ---------- */
  F.integ = function (el) {
    var fl = flows(el), links = $$(el, '.lk'), nodes = $$(el, '.nd');
    return {
      still: 20,
      draw: function (t, dt) {
        nodes.forEach(function (n, i) { show(n, ease(ramp(t, i * 0.09, 0.5 + i * 0.09))); });
        links.forEach(function (l, i) { if (l.classList.contains('tried')) drawn(l, ease(ramp(t, 0.8 + i * 0.07, 1.6 + i * 0.07))); else show(l, ramp(t, 1 + i * 0.07, 1.6 + i * 0.07)); });
        fl.forEach(function (f) { var k = f.path.classList; f.rate = k.contains('tried') ? 85 : 35; f.step(dt, ramp(t, 2.2, 3) * (k.contains('tried') ? 1 : 0.55)); });
      }
    };
  };

  /* ---------- engine ---------- */
  function paintStill(s) { s.draw(s.still, 0.6); }
  function loop(ts) {
    var dt = Math.min(0.06, last ? (ts - last) / 1000 : 0.016); last = ts;
    var any = false;
    if (!frozen) list.forEach(function (s) { if (s.vis) { any = true; s.time += dt; s.draw(s.time, dt); } });
    if (any && !document.hidden) requestAnimationFrame(loop); else { running = false; last = 0; }
  }
  function wake() { if (!running && !REDUCE && !frozen) { running = true; requestAnimationFrame(loop); } }

  $$(document, '[data-scene]').forEach(function (el) {
    var f = F[el.getAttribute('data-scene')]; if (!f) return;
    var s = f(el); s.el = el; s.time = 0; s.vis = false; list.push(s);
  });
  if (!('IntersectionObserver' in window)) { list.forEach(paintStill); }
  else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        list.forEach(function (s) {
          if (s.el !== e.target) return;
          s.vis = e.isIntersecting; s.el.classList.toggle('run', s.vis);
          if (s.vis && REDUCE) paintStill(s);
        });
      });
      wake();
    }, { threshold: 0.12 });
    list.forEach(function (s) { if (!REDUCE) s.draw(0, 0); io.observe(s.el); });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) wake(); });
  document.addEventListener('norohe:lang', function () { list.forEach(function (s) { if (REDUCE && s.vis) paintStill(s); }); });
  $$(document, '[data-replay]').forEach(function (b) { b.addEventListener('click', function () { var h = b.closest('figure') || document; list.forEach(function (s) { if (h.contains(s.el)) s.time = 0; }); wake(); }); });
  /* used by the visual checks only: freeze every scene at a given second */
  window.NHseek = function (t) { frozen = true; list.forEach(function (s) { if (s.el.getBoundingClientRect().width) { s.draw(t > 0.6 ? t - 0.6 : 0, 0.016); for (var i = 0; i < 12; i++) s.draw(t - 0.6 + (i + 1) * 0.05, 0.05); } }); };
})();
