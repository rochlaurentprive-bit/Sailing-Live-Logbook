/* NOROHE energy page: a day and a night at anchor, on the app's own flow diagram (js/enflow.js, generated from the
   app). The values are invented but hold together: the battery fills with what comes in and empties with what is
   used (100 % = 4 kWh, about 300 Ah at 12 V); the current is the balance divided by the voltage. */
(function () {
  'use strict';
  var D = window.NHdepth; if (!D) return;
  function power(h) {
    var sol = h > 6.5 && h < 19.5 ? Math.round(Math.sin((h - 6.5) / 13 * Math.PI) * 150) : 0;
    var fridge = (h % 2) < 1.2 ? 48 : 0, nav = 24, light = (h >= 19.5 || h < 1) ? 30 : (h < 7 ? 8 : 0);
    return { solar: sol, alt: h >= 9 && h < 10 ? 220 : 0, cons: fridge + nav + light };
  }
  /* the battery over the day, in quarter hours; the day starts where it ended */
  var SOC = [], c = 68, i, k;
  for (k = 0; k < 2; k++) for (SOC = [], i = 0; i <= 96; i++) { var p = power(i / 4); SOC.push(c); c = Math.max(30, Math.min(100, c + (p.solar + p.alt - p.cons) * 0.25 / 40)); }
  function state(h) {
    var p = power(h), soc = SOC[Math.round(h * 4)], net = p.solar + p.alt - p.cons, v = 12.3 + soc * 0.008 + (net > 20 ? 0.45 : 0);
    return { solW: p.solar, shore: 0, alt: p.alt, cons: p.cons, ac: 0, b: { soc: soc, v: v, i: net / v, tr: null } };
  }

  (window.NH3d = window.NH3d || {}).energy = function (el) {
    var F = window.NHflow, host = el.querySelector('.appflow'), hourI = el.querySelector('[data-in=hour]'), out = el.querySelector('.o-hour');
    var sky = el.querySelector('.sky'), sun = el.querySelector('.sun3d'), moon = el.querySelector('.moon3d'), mark = el.querySelector('.day-mark'), dot = el.querySelector('.day-dot');
    var update = null, made = '', key = '', user = false;
    /* the day chart: solar production as an area, battery charge as a line */
    var sa = 'M0 90', ss = '';
    for (i = 0; i <= 96; i++) { var x = (i * 6).toFixed(0); sa += 'L' + x + ' ' + (90 - power(i / 4).solar / 150 * 52).toFixed(1); ss += (i ? 'L' : 'M') + x + ' ' + (90 - SOC[i] * 0.8).toFixed(1); }
    el.querySelector('.day-sun').setAttribute('d', sa + 'L576 90Z'); el.querySelector('.day-soc').setAttribute('d', ss);
    function make() {
      var L = document.documentElement.lang || 'en';
      if (made === L || !F) return;
      made = L; key = ''; update = F.create(host);
    }
    var api = {
      still: 7,
      draw: function (t) {
        this.t = t;
        if (!user) hourI.value = ((7 + t * 0.9) % 24).toFixed(2);
        var h = Math.round(+hourI.value * 4) / 4 % 24;
        var day = Math.max(0, Math.min(1, Math.sin((h - 6) / 14 * Math.PI) * 1.8)), u = (h - 6.5) / 13;
        sky.style.opacity = day.toFixed(2);
        sun.style.left = (8 + 84 * Math.max(0, Math.min(1, u))).toFixed(1) + '%'; sun.style.top = (62 - 58 * Math.sin(Math.max(0, Math.min(1, u)) * Math.PI)).toFixed(1) + 'px';
        sun.style.opacity = day.toFixed(2); moon.style.opacity = (1 - day).toFixed(2);
        mark.setAttribute('transform', 'translate(' + (+hourI.value * 24).toFixed(1) + ' 0)');
        dot.setAttribute('d', 'M0 ' + (90 - SOC[Math.round(h * 4)] * 0.8).toFixed(1) + 'h0');
        var hh = Math.floor(h), mm = Math.round((h - hh) * 60), s = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
        if (out.textContent !== s) out.textContent = s;
        /* built on first sight, so that the app's own entrance plays */
        if (!update) { if (!el.classList.contains('run') && !D.REDUCE && !t) return; make(); }
        if (!update || key === s) return;
        key = s; update(state(h));
      }
    };
    hourI.addEventListener('input', function () { user = true; api.draw(api.t || 0); });
    document.addEventListener('norohe:lang', function () { if (!update) return; made = ''; make(); api.draw(api.t || api.still); });
    return api;
  };
})();
