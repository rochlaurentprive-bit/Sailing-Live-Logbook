/* Numbered steps: the strip of the nine dials (it drives the close-up), a light tilt of the
   close-ups towards the pointer, and their one-time entrance. No library; nothing runs while nothing moves. */
(function () {
  'use strict';
  var all = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function lang() { var l = document.documentElement.lang; return /^(en|fr|nl|de|es)$/.test(l) ? l : 'en'; }   /* app pictures exist in these languages */

  all('.dials').forEach(function (box) {
    var step = box.closest('.step'), im = step.querySelector('.loupe img'), cap = box.querySelector('.dcap');
    var buttons = all('button', box);
    function pick(n) {
      buttons.forEach(function (b, k) { b.setAttribute('aria-pressed', k === n ? 'true' : 'false'); });
      var name = 'z_d' + n;
      im.removeAttribute('width'); im.removeAttribute('height');
      im.setAttribute('data-shot', name); im.setAttribute('src', '/img/s/' + lang() + '/' + name + '.webp');
      var lp = step.querySelector('.loupe'); lp.className = 'loupe seen lp-dial lp-d' + n;
      step.classList.toggle('offwind', n !== 0);
      all('[data-d]', cap).forEach(function (p) { p.hidden = +p.getAttribute('data-d') !== n; });
    }
    buttons.forEach(function (b, n) { b.addEventListener('click', function () { pick(n); }); });
  });

  // "Good to know" is folded on a phone, open where the text sits next to its picture
  if (window.matchMedia && window.matchMedia('(min-width: 861px)').matches) all('.step .gtk').forEach(function (d) { d.open = true; });

  var loupes = all('.loupe');
  if (still || !window.IntersectionObserver) { loupes.forEach(function (l) { l.classList.add('seen'); }); return; }
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); } }); }, { threshold: 0.35 });
  loupes.forEach(function (l) {
    io.observe(l);
    var card = l.querySelector('.lcard'), raf = 0, x = 0, y = 0;
    function paint() { raf = 0; card.style.transform = 'rotateY(' + (x * 9).toFixed(2) + 'deg) rotateX(' + (-y * 7).toFixed(2) + 'deg)'; }
    l.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = l.getBoundingClientRect(); x = (e.clientX - r.left) / r.width - 0.5; y = (e.clientY - r.top) / r.height - 0.5;
      if (!raf) raf = requestAnimationFrame(paint);
    });
    l.addEventListener('pointerleave', function () { if (raf) cancelAnimationFrame(raf); raf = 0; card.style.transform = ''; });
  });
})();
