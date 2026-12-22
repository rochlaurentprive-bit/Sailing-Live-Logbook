/* Numbered steps: the strip of the nine dials (it changes the phone and the close-up), a light tilt of the
   close-ups towards the pointer, and their one-time entrance. No library; nothing runs while nothing moves. */
(function () {
  'use strict';
  var all = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function lang() { return document.documentElement.lang || 'en'; }

  all('.dials').forEach(function (box) {
    var step = box.closest('.step'), story = box.closest('.story'), i = step.getAttribute('data-step');
    var imgs = all('.inline img, .loupe img', step).concat(all('.stackp img.s' + i, story)), cap = box.querySelector('.dcap');
    var buttons = all('button', box);
    function pick(n) {
      buttons.forEach(function (b, k) { b.setAttribute('aria-pressed', k === n ? 'true' : 'false'); });
      var name = 'd_' + n;
      imgs.forEach(function (im) { im.setAttribute('data-shot', name); im.setAttribute('src', 'img/s/' + lang() + '/' + name + '.webp'); });
      var lp = step.querySelector('.loupe'); lp.className = 'loupe seen lp-dial lp-d' + n;
      step.classList.toggle('offwind', n !== 0); story.setAttribute('data-dial', n);
      all('[data-d]', cap).forEach(function (p) { p.hidden = +p.getAttribute('data-d') !== n; });
    }
    buttons.forEach(function (b, n) { b.addEventListener('click', function () { pick(n); }); });
  });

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
