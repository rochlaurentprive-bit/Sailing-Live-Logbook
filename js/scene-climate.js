/* NOROHE energy page: the climate on board. The deck plan is the app's own (img/climat/plan.svg, made by
   sitetools/v2/climate-plan-build.js); the sensors stand up from it in relief. Values are invented. */
(function () {
  'use strict';
  var D = window.NHdepth; if (!D) return;
  function ramp(t, a, b) { var p = Math.max(0, Math.min(1, (t - a) / (b - a))); return p * p * (3 - 2 * p); }
  (window.NH3d = window.NH3d || {}).climate = function (el) {
    var deck = el.querySelector('.deck'), pins = Array.prototype.slice.call(el.querySelectorAll('.cpin'));
    var curve = el.querySelector('.pcurve'), dot = el.querySelector('.pdot'), hpa = el.querySelector('.v-hpa'), width = 0;
    function lang() { return document.documentElement.lang || 'en'; }
    function num(v) { var s = v.toFixed(1); return lang() === 'en' ? s : s.replace('.', ','); }
    function txt(e, s) { if (e.textContent !== s) e.textContent = s; }
    /* each card leaves the hull on its side: the length of its arm follows the size of the plan */
    function arms() {
      var w = deck.clientWidth; if (!w || w === width) return; width = w;
      pins.forEach(function (p) {
        var x = parseFloat(p.getAttribute('data-x')) / 100, left = p.classList.contains('left');
        p.style.left = p.getAttribute('data-x') + '%'; p.style.top = p.getAttribute('data-y') + '%';
        p.style.setProperty('--arm', Math.round((left ? x : 1 - x) * w * 0.74) + 'px');
      });
    }
    var api = {
      still: 9,
      draw: function (t) {
        this.t = t; arms();
        pins.forEach(function (p, i) {
          p.style.setProperty('--up', ramp(t, 0.3 + i * 0.3, 1 + i * 0.3).toFixed(3));
          txt(p.querySelector('.v-t'), num(+p.getAttribute('data-t') + Math.sin(t * 0.4 + i * 2) * 0.2) + ' °C');
          txt(p.querySelector('.v-h'), Math.round(+p.getAttribute('data-h') + Math.sin(t * 0.3 + i)) + ' %');
        });
        var p = D.REDUCE ? 1 : ramp(t % 11, 0.4, 7);
        curve.style.strokeDashoffset = String(1 - p);
        var q = curve.getPointAtLength(curve.getTotalLength() * p); dot.setAttribute('cx', q.x.toFixed(1)); dot.setAttribute('cy', q.y.toFixed(1));
        txt(hpa, Math.round(1018 - 4 * p) + ' hPa');
      }
    };
    window.addEventListener('resize', arms);
    return api;
  };
})();
