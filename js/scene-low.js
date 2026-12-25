/* NOROHE weather page: a low passing north of the boat (northern hemisphere). x east, y north, kilometres, in the
   frame of the low. One pressure field gives everything: isobars are its contours; the wind is the gradient wind of
   that field (f at 47 degrees N), taken at three quarters over the sea and turned 20 degrees towards the low; the two
   fronts are troughs in the field, so the isobars bend and the wind veers as they pass. */
(function () {
  'use strict';
  var D = window.NHdepth, Y = window.NHboat; if (!D || !Y) return;
  var BY = -330, SPAN = 1800, CYCLE = 26, HOURS = 36;                              /* the low travels SPAN km in HOURS */
  var WARM = [[0, 0], [230, -80], [470, -230], [640, -430], [760, -650]], COLD = [[0, 0], [-40, -210], [-150, -430], [-330, -620], [-560, -760]];
  function near(line, x, y) {                                                      /* distance to a front, and how far along it */
    var best = 1e9, at = 0, run = 0;
    for (var i = 0; i < line.length - 1; i++) {
      var a = line[i], b = line[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
      var d = Math.hypot(x - a[0] - dx * u, y - a[1] - dy * u); if (d < best) { best = d; at = run + u * Math.sqrt(l2); }
      run += Math.sqrt(l2);
    }
    return [best, at];
  }
  function pressure(x, y) {
    var p = 1022 - 30 * Math.exp(-(x * x / 1.15 + y * y) / (2 * 430 * 430));
    [WARM, COLD].forEach(function (f) { var n = near(f, x, y); p -= 2.6 * Math.exp(-n[0] / 130) * Math.min(1, n[1] / 260) * Math.exp(-Math.pow(n[1] / 900, 3)); });
    return p;
  }
  function wind(x, y) {                                                            /* knots, towards east and north */
    var e = 12, gx = (pressure(x + e, y) - pressure(x - e, y)) / (2 * e), gy = (pressure(x, y + e) - pressure(x, y - e)) / (2 * e);
    var g = Math.hypot(gx, gy) * 0.1, f = 1.066e-4, r = Math.max(60000, Math.hypot(x, y) * 1000);          /* Pa per metre */
    var geo = g / (1.2 * f), v = (-f * r + Math.sqrt(f * r * f * r + 4 * f * r * geo)) / 2 * 0.75 * 1.944;
    var l = Math.hypot(gx, gy) || 1, ux = -gy / l, uy = gx / l, c = Math.cos(0.35), s = Math.sin(0.35);
    return [(ux * c - uy * s) * v, (ux * s + uy * c) * v, v];
  }
  function frontX(line, y) { for (var i = 0; i < line.length - 1; i++) { var a = line[i], b = line[i + 1]; if (y <= a[1] && y >= b[1]) return a[0] + (b[0] - a[0]) * (a[1] - y) / (a[1] - b[1]); } return line[line.length - 1][0]; }
  var BF = [1, 4, 7, 11, 17, 22, 28, 34, 41, 48, 56, 64];
  function beaufort(v) { var i = 0; while (i < 12 && v >= BF[i]) i++; return i; }
  function colour(v, a) { var c = v < 11 ? '120,196,240' : v < 17 ? '96,220,200' : v < 22 ? '140,226,120' : v < 28 ? '255,214,90' : v < 34 ? '255,160,60' : '255,104,90'; return 'rgba(' + c + ',' + a + ')'; }
  var DIRS = { en: 'N NE E SE S SW W NW', fr: 'N NE E SE S SO O NO', nl: 'N NO O ZO Z ZW W NW', de: 'N NO O SO S SW W NW', es: 'N NE E SE S SO O NO', da: 'N NØ Ø SØ S SV V NV', sv: 'N NO O SO S SV V NV', nb: 'N NØ Ø SØ S SV V NV', fi: 'P KO I KA E LO L LU', it: 'N NE E SE S SO O NO', el: 'Β ΒΑ Α ΝΑ Ν ΝΔ Δ ΒΔ', pt: 'N NE E SE S SO O NO' };

  (window.NH3d = window.NH3d || {}).low = function (el) {
    var cv = D.canvas(el.querySelector('canvas'), 1.5), stage = el.querySelector('.stage3d');
    var slider = el.querySelector('[data-in=time]'), out = el.querySelector('.o-time');
    var vPh = Array.prototype.slice.call(el.querySelectorAll('.ph')), vW = el.querySelector('.v-wind'), vF = el.querySelector('.v-force'), vP = el.querySelector('.v-press');
    var user = null, parts = [], map = document.createElement('canvas'), key = '', sprite = {}, drawn = -9, api;
    function lang() { return document.documentElement.lang || 'en'; }
    function txt(e, s) { if (e.textContent !== s) e.textContent = s; }
    for (var i = 0; i < 520; i++) parts.push({ x: 0, y: 0, life: -1 });

    /* what belongs to the low (shading, isobars, fronts) is painted once per size, then only slid across */
    var series = { p: [], w: [] };                                                 /* at the boat, over the whole passage */
    for (i = 0; i <= 90; i++) { series.p.push(pressure(SPAN * (0.5 - i / 90), BY)); series.w.push(wind(SPAN * (0.5 - i / 90), BY)[2]); }
    var X0 = -2400, X1 = 2400, Y0, Y1;
    function buildMap(k, dpr) {
      var m = map.getContext('2d'), w = Math.round((X1 - X0) * k * dpr), h = Math.round((Y1 - Y0) * k * dpr);
      map.width = w; map.height = h;
      var step = 25, nx = Math.ceil((X1 - X0) / step) + 1, ny = Math.ceil((Y1 - Y0) / step) + 1, F = [], i, j;
      for (j = 0; j < ny; j++) { F.push([]); for (i = 0; i < nx; i++) F[j].push(pressure(X0 + i * step, Y1 - j * step)); }
      /* relief: the lower the pressure the deeper the colour, lit from the north west */
      var img = document.createElement('canvas'); img.width = nx; img.height = ny; var ig = img.getContext('2d'), d = ig.createImageData(nx, ny);
      for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
        var p = F[j][i], low = Math.max(0, Math.min(1, (1022 - p) / 30)), sh = ((F[j][Math.min(nx - 1, i + 1)] - F[j][Math.max(0, i - 1)]) + (F[Math.min(ny - 1, j + 1)][i] - F[Math.max(0, j - 1)][i])) * 22, o = (j * nx + i) * 4;
        d.data[o] = 16 + 12 * (1 - low) + sh * 0.6 + 30 * low * low; d.data[o + 1] = 62 - 30 * low + sh; d.data[o + 2] = 100 - 24 * low + sh; d.data[o + 3] = 255;
      }
      ig.putImageData(d, 0, 0); m.imageSmoothingEnabled = true; m.drawImage(img, 0, 0, nx, ny, -step * k * dpr / 2, -step * k * dpr / 2, nx * step * k * dpr, ny * step * k * dpr);
      m.setTransform(k * dpr, 0, 0, k * dpr, -X0 * k * dpr, Y1 * k * dpr);             /* from here on: kilometres */
      var px = 1 / k;
      /* isobars, every 4 hPa */
      for (var level = 996; level <= 1020; level += 4) {
        m.strokeStyle = 'rgba(214,234,248,' + (level % 8 === 4 ? 0.62 : 0.42) + ')'; m.lineWidth = 1.4 * px; m.beginPath();
        for (j = 0; j < ny - 1; j++) for (i = 0; i < nx - 1; i++) {
          var c = [F[j][i], F[j][i + 1], F[j + 1][i + 1], F[j + 1][i]], pts = [], x = X0 + i * step, y = -(Y1 - j * step);
          var edge = [[x, y, x + step, y], [x + step, y, x + step, y + step], [x + step, y + step, x, y + step], [x, y + step, x, y]];
          for (var e = 0; e < 4; e++) { var a = c[e], b = c[(e + 1) % 4]; if ((a < level) !== (b < level)) { var u = (level - a) / (b - a), q = edge[e]; pts.push([q[0] + (q[2] - q[0]) * u, q[1] + (q[3] - q[1]) * u]); } }
          if (pts.length >= 2) { m.moveTo(pts[0][0], pts[0][1]); m.lineTo(pts[1][0], pts[1][1]); }
        }
        m.stroke();
      }
      m.font = '700 ' + 12 * px + 'px system-ui,sans-serif'; m.textAlign = 'center'; m.textBaseline = 'middle';
      for (level = 996; level <= 1016; level += 4) {                                    /* labels due north and north-west */
        [[-1, 0.04], [0.55, -0.83]].forEach(function (dir) {
          for (var r = 30; r < 1300; r += 8) if (pressure(dir[0] * r, dir[1] * r) >= level) {
            if (dir[1] * r > Y1 - 20 || dir[1] * r < Y0 + 20) return;
            m.fillStyle = 'rgba(10,34,58,.9)'; m.fillRect(dir[0] * r - 17 * px, -dir[1] * r - 8 * px, 34 * px, 16 * px); m.fillStyle = '#e4f1fa'; m.fillText(String(level), dir[0] * r, -dir[1] * r); return;
          }
        });
      }
      /* the fronts, with their symbols on the side they are moving to */
      [[WARM, '#ff6f5e', false], [COLD, '#62b4ff', true]].forEach(function (f) {
        m.strokeStyle = f[1]; m.fillStyle = f[1]; m.lineWidth = 3.4 * px; m.lineJoin = 'round'; m.beginPath();
        f[0].forEach(function (q, i) { if (i) m.lineTo(q[0], -q[1]); else m.moveTo(q[0], -q[1]); }); m.stroke();
        var run = 0, nextAt = 70;
        for (var s = 0; s < f[0].length - 1; s++) {
          var a = f[0][s], b = f[0][s + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), an = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
          while (nextAt < run + len) {
            var u = (nextAt - run) / len, cx = a[0] + (b[0] - a[0]) * u, cy = -(a[1] + (b[1] - a[1]) * u), r = 9 * px;
            m.save(); m.translate(cx, cy); m.rotate(an); m.beginPath();
            if (f[2]) { m.moveTo(-r, 0); m.lineTo(0, -r * 1.3); m.lineTo(r, 0); }              /* cold: triangles to the east */
            else m.arc(0, 0, r, Math.PI, 0);                                                   /* warm: half discs to the north east */
            m.fill(); m.restore(); nextAt += 28 * px;
          }
          run += len;
        }
      });
      /* the centre */
      m.font = '800 ' + 40 * px + 'px system-ui,sans-serif'; m.fillStyle = '#ff8a7c'; m.shadowColor = 'rgba(255,110,90,.9)'; m.shadowBlur = 18;
      m.fillText({ fr: 'D', de: 'T', es: 'B', fi: 'M', it: 'B', el: 'Χ', pt: 'B' }[lang()] || 'L', 0, 0); m.shadowBlur = 0;
      m.font = '700 ' + 13 * px + 'px system-ui,sans-serif'; m.fillStyle = '#ffd5cd'; m.fillText('992', 0, 30 * px);
    }

    function paint(t, u, dt) {
      if (!cv.fit()) return;
      var g = cv.ctx, W = cv.w, H = cv.h, narrow = W < 560, i;
      var graph = narrow ? 76 : 92, mh = H - graph, k = W / (narrow ? 1150 : 1900), lx = SPAN * (u - 0.5);    /* where the low is */
      var bsx = W * (narrow ? 0.5 : 0.52), bsy = mh * (narrow ? 0.64 : 0.66), top = BY + bsy / k, bottom = BY - (mh - bsy) / k;
      var nk = [W, H, lang()].join();
      if (nk !== key) { key = nk; Y1 = top + 20; Y0 = bottom - 20; buildMap(k, cv.k); sprite = {}; parts.forEach(function (p) { p.life = -1; }); }
      var sx = function (x) { return bsx + (x + lx) * k; }, sy = function (y) { return bsy - (y - BY) * k; };      /* x in the frame of the low */
      g.save(); g.beginPath(); g.rect(0, 0, W, mh); g.clip();
      g.fillStyle = '#0d3252'; g.fillRect(0, 0, W, mh);
      g.drawImage(map, Math.round(sx(X0) * cv.k) / cv.k, Math.round(sy(Y1) * cv.k) / cv.k, map.width / cv.k, map.height / cv.k);
      /* the wind: threads carried by the field, colour and length given by the speed */
      g.lineCap = 'round';
      var n = D.lite ? 180 : narrow ? 300 : parts.length, step = D.REDUCE ? 0 : Math.min(0.05, dt || 0.016), buckets = {};
      for (i = 0; i < n; i++) {
        var p = parts[i];
        p.life -= step;
        var rx = p.x - lx;
        if (p.life < 0 || p.x < -bsx / k - 80 || p.x > (W - bsx) / k + 80 || p.y < bottom - 60 || p.y > top + 60 || Math.hypot(rx, p.y) < 45) {
          p.x = -bsx / k + ((i * 0.7548777 + Math.random() * 0.2) % 1) * W / k; p.y = bottom + ((i * 0.5698403 + Math.random() * 0.2) % 1) * mh / k; p.life = 1 + Math.random() * 3.5; rx = p.x - lx;
        }
        var w = wind(rx, p.y); p.x += w[0] * step * 2.6; p.y += w[1] * step * 2.6;
        var x1 = bsx + p.x * k, y1 = sy(p.y), len = 1.05 * k * Math.min(1.6, k * 2 + 0.4) / k, c = colour(w[2], Math.min(0.92, p.life * 1.6).toFixed(1));
        (buckets[c] || (buckets[c] = [])).push([x1 - w[0] * len * 0.55, y1 + w[1] * len * 0.55, x1, y1]);
      }
      for (var col in buckets) {
        g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath();
        buckets[col].forEach(function (s) { g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); }); g.stroke();
        g.fillStyle = col; g.beginPath(); buckets[col].forEach(function (s) { g.moveTo(s[2] + 1.6, s[3]); g.arc(s[2], s[3], 1.6, 0, 7); }); g.fill();
      }
      /* the boat, heading east, and the wind it gets */
      var here = wind(-lx, BY), from = (Math.atan2(-here[0], -here[1]) * 180 / Math.PI + 360) % 360, to = Math.atan2(-here[1], here[0]);
      var halo = g.createRadialGradient(bsx, bsy, 0, bsx, bsy, 72); halo.addColorStop(0, 'rgba(4,18,32,.85)'); halo.addColorStop(1, 'rgba(4,18,32,0)'); g.fillStyle = halo; g.beginPath(); g.arc(bsx, bsy, 72, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.2; g.beginPath(); g.arc(bsx, bsy, 56, 0, 7); g.stroke();
      var off = ((from - 90 + 540) % 360) - 180, tack = off > 0 ? -1 : 1, twa = Math.abs(off);                    /* wind off the bow */
      var cam = D.camera({ tx: 0, tz: 0, el: 1.0, az: 0, dist: 400, f: 400 * (narrow ? 6 : 8.4), cx: bsx, cy: bsy });
      Y.cached(g, sprite, { cam: cam, pos: [0, 0, 0], hdg: Math.PI / 2, lod: 1, sails: 'up', tack: tack, ease: Math.max(0.12, Math.min(1.2, (twa - 35) / 110)), heel: 0, key: Math.round(twa / 8) }, cv.k);
      /* the arrow flies with the wind and stops at the boat */
      var ax = Math.cos(to), ay = Math.sin(to), r0 = 60, r1 = 60 + 18 + Math.min(46, here[2] * 1.2);
      g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(bsx - ax * r1, bsy - ay * r1); g.lineTo(bsx - ax * (r0 + 8), bsy - ay * (r0 + 8)); g.stroke();
      g.beginPath(); g.moveTo(bsx - ax * r0, bsy - ay * r0); g.lineTo(bsx - ax * (r0 + 13) - ay * 7.5, bsy - ay * (r0 + 13) + ax * 7.5); g.lineTo(bsx - ax * (r0 + 13) + ay * 7.5, bsy - ay * (r0 + 13) - ax * 7.5); g.closePath(); g.fill();
      var compass = DIRS[lang()].split(' ')[Math.round(from / 45) % 8], label = compass + ' ' + Math.round(here[2]) + (lang() === 'fr' ? ' nds' : ' kn');
      g.font = '800 ' + (narrow ? 14 : 17) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      var tw = g.measureText(label).width + 18, ly = bsy + (ay < -0.5 ? -76 : 76); g.fillStyle = 'rgba(6,22,38,.92)'; g.fillRect(bsx - tw / 2, ly - 13, tw, 26); g.strokeStyle = colour(here[2], 1); g.lineWidth = 2; g.strokeRect(bsx - tw / 2, ly - 13, tw, 26); g.fillStyle = '#fff'; g.fillText(label, bsx, ly + 1);
      /* wind colours, in knots */
      g.font = '700 ' + (narrow ? 9 : 11) + 'px system-ui,sans-serif';
      [[0, '<11'], [11, '11'], [17, '17'], [22, '22'], [28, '28'], [34, '34+']].forEach(function (s, j) { var x = W - (narrow ? 148 : 196) + j * (narrow ? 23 : 31); g.fillStyle = colour(s[0], 1); g.fillRect(x, mh - 24, narrow ? 21 : 29, 5); g.fillStyle = '#dbeaf5'; g.fillText(s[1], x + (narrow ? 10 : 14), mh - 10); });
      g.restore();

      /* what the barometer and the anemometer write as the low goes by */
      g.fillStyle = '#071a2c'; g.fillRect(0, mh, W, graph);
      var gx0 = 12, gx1 = W - 12, gy0 = mh + 10, gy1 = H - 16, X = function (v) { return gx0 + (gx1 - gx0) * v; };
      var pts = series.p, ws = series.w, min = Math.min.apply(null, pts), max = Math.max.apply(null, pts);
      for (i = 0; i <= 90; i++) { var bh = (gy1 - gy0) * ws[i] / 45; g.fillStyle = colour(ws[i], i / 90 <= u ? 0.8 : 0.28); g.fillRect(X(i / 91), gy1 - bh, (gx1 - gx0) / 91 - 1.5, bh); }
      var PY = function (v) { return gy0 + (max - v) / (max - min || 1) * (gy1 - gy0 - 8); };
      g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.beginPath(); pts.forEach(function (v, i) { if (i) g.lineTo(X(i / 90), PY(v)); else g.moveTo(X(0), PY(v)); }); g.stroke();
      var nowP = pressure(-lx, BY); g.strokeStyle = '#f2b134'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(u), gy0 - 4); g.lineTo(X(u), gy1); g.stroke(); g.fillStyle = '#f2b134'; g.beginPath(); g.arc(X(u), PY(nowP), 5, 0, 7); g.fill();
      g.font = '600 10px system-ui,sans-serif'; g.fillStyle = '#9fc2d9'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillText('0 h', gx0, H - 4); g.textAlign = 'right'; g.fillText(HOURS + ' h', gx1, H - 4);

      /* which part of the low the boat is in */
      var relx = -lx, phase = relx > frontX(WARM, BY) ? 0 : relx > frontX(COLD, BY) ? 1 : 2;
      vPh.forEach(function (e, j) { e.hidden = j !== phase; });
      stage.setAttribute('data-phase', String(phase));
      txt(vW, label + ' · ' + Math.round(from / 10) * 10 + '°'); txt(vF, 'F' + beaufort(here[2]));
      var trend = pressure(-lx - 40, BY) - nowP; txt(vP, Math.round(nowP) + ' hPa ' + (trend < -0.4 ? '↘' : trend > 0.4 ? '↗' : '→'));
      txt(out, '+' + Math.round(u * HOURS) + ' h');
    }

    api = {
      still: 11,
      draw: function (t, dt) {
        this.t = t;
        var u = user != null ? user : D.REDUCE ? 0.46 : (t % CYCLE) / (CYCLE - 2);
        u = Math.max(0, Math.min(1, u));
        if (user == null) slider.value = Math.round(u * 100);
        if (D.REDUCE) { for (var i = 0; i < 1; i++) paint(t, u, 0); return; }
        if (t > drawn && t - drawn < 0.03) return;                                 /* thirty pictures a second */
        var step = drawn > 0 && t > drawn ? t - drawn : dt; drawn = t; paint(t, u, step);
      }
    };
    slider.addEventListener('input', function () { user = slider.value / 100; drawn = -9; api.draw(api.t || 0, 0.03); });
    window.addEventListener('resize', function () { drawn = -9; if (api.t != null) api.draw(api.t, 0); });
    document.addEventListener('norohe:lang', function () { drawn = -9; if (api.t != null) api.draw(api.t, 0); });
    return api;
  };
})();
