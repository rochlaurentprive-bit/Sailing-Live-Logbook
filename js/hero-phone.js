/* NOROHE home: the phone beside the boat goes through the app, one step per label (wind, speed, depth, AIS, battery, cabin).
   The figure of the label is the figure on the screen: these are real captures of the app in demo mode (hero-boxes.js says
   where the value is). Pointing at a label or its sensor shows its step and holds the loop. Reduced motion: on demand only. */
(function () {
  'use strict';
  var fig = document.querySelector('.herofig'); if (!fig) return;
  var stage = fig.querySelector('.hstage'), canvas = stage.querySelectorAll('canvas'), slides = stage.querySelectorAll('.hs');
  var REDUCE = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var STEPS = ['wind', 'speed', 'depth', 'ais', 'batt', 'cabin'], ZOOM = { wind: 1, speed: 1, depth: 1, ais: 1, batt: 1, cabin: 1 }   /* the whole screen, never cropped */;
  var STEP = 3800, INTRO = 6200, HOLD = 9000;       /* the boat takes about six seconds to wake up */
  var chips = {}, dots = {}, step = -1, front = 0, timer = 0, held = false, visible = false, started = false, ticket = 0;
  STEPS.forEach(function (k) { chips[k] = stage.querySelector('[data-chip="' + k + '"]'); dots[k] = stage.querySelector('[data-step="' + k + '"]'); });

  function lang() { var l = document.documentElement.lang; return /^(en|fr|nl|de|es)$/.test(l) ? l : 'en'; }
  function src(k) { return '/img/s/' + lang() + '/h_' + k + '.webp'; }
  function dress(slide, k) {
    var z = slide.firstChild, img = z.querySelector('img'), boxes = ((window.NHboxes || {})[lang()] || {})[k] || [];
    img.setAttribute('data-shot', 'h_' + k); img.setAttribute('data-i18n-alt', 'h.s.' + k);
    img.setAttribute('alt', (((window.I18N || {})[document.documentElement.lang]) || {})['h.s.' + k] || '');
    Array.prototype.forEach.call(z.querySelectorAll('.hring'), function (r) { z.removeChild(r); });
    boxes.forEach(function (b) { var r = document.createElement('span'); r.className = 'hring'; r.setAttribute('aria-hidden', 'true'); r.style.left = b[0] * 100 + '%'; r.style.top = b[1] * 100 + '%'; r.style.width = b[2] * 100 + '%'; r.style.height = b[3] * 100 + '%'; z.appendChild(r); });
    /* gentle zoom towards the value (the chart: towards the boat) */
    var one = boxes.length === 1 ? boxes[0] : null;
    z.style.transformOrigin = one ? (one[0] + one[2] / 2) * 100 + '% ' + (one[1] + one[3] / 2) * 100 + '%' : '50% 47%';
    slide.style.setProperty('--z', ZOOM[k]);
    return img;
  }

  function show(n, focus) {
    var k = STEPS[n], mine = ++ticket;
    if (focus !== false) {
      STEPS.forEach(function (s) { var on = s === k; chips[s].classList.toggle('on', on); chips[s].setAttribute('aria-pressed', on); dots[s].setAttribute('aria-pressed', on); });
      stage.setAttribute('data-focus', k); stage.dispatchEvent(new Event('nh:focus'));
    }
    if (n === step) return;
    step = n;
    var next = slides[1 - front];
    next.className = 'hs';
    var img = dress(next, k); img.setAttribute('src', src(k));
    var swap = function () {
      if (mine !== ticket && STEPS[step] !== k) return;          /* another step was asked meanwhile */
      if (next === slides[front]) return;
      void next.offsetWidth;
      slides[front].className = 'hs out'; next.className = 'hs in'; front = 1 - front;
    };
    if (img.decode) img.decode().then(swap, swap); else img.onload = swap;
  }

  function stop() { clearTimeout(timer); timer = 0; }
  function plan(ms) {
    stop();
    if (REDUCE || !visible || document.hidden) return;
    timer = setTimeout(function () { held = false; started = true; show((stage.getAttribute('data-focus') ? step + 1 : 0) % STEPS.length); plan(STEP); }, ms);
  }
  /* point at a step: show it at once and hold the loop (until the pointer leaves, or for a while after a tap) */
  function pick(k, ms) { held = true; started = true; show(STEPS.indexOf(k)); stop(); if (ms) plan(ms); }
  function release() { if (held) { held = false; plan(STEP); } }

  STEPS.forEach(function (k) {
    var c = chips[k];
    c.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') pick(k); });
    c.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && document.activeElement !== c) release(); });
    c.addEventListener('focus', function () { if (c.matches(':focus-visible')) pick(k); });
    c.addEventListener('blur', release);
    c.addEventListener('click', function () { pick(k, HOLD); });
    dots[k].addEventListener('click', function () { pick(k, HOLD); });
  });
  /* the sensors drawn on the boat (positions given by hero.js) */
  function near(e) {
    var r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = null, d = 26;
    for (var k in stage.nhPoints || {}) { var p = stage.nhPoints[k], q = Math.hypot(p[0] - x, p[1] - y); if (q < d) { d = q; best = k; } }
    return best;
  }
  var over = null, top = canvas[canvas.length - 1];
  stage.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' || e.target !== top) return;
    var k = near(e); if (k === over) return; over = k;
    top.classList.toggle('hit', !!k);
    if (k) pick(k); else release();
  });
  stage.addEventListener('pointerleave', function () { if (over) { over = null; release(); } });
  stage.addEventListener('click', function (e) { if (e.target === top) { var k = near(e); if (k) pick(k, HOLD); } });

  function preload() { STEPS.forEach(function (k) { new Image().src = src(k); }); }
  if (document.readyState === 'complete') preload(); else window.addEventListener('load', preload);
  document.addEventListener('norohe:lang', function () {
    var k = STEPS[step < 0 ? 0 : step], img = dress(slides[front], k); img.setAttribute('src', src(k)); slides[1 - front].className = 'hs';
    preload();
  });
  Array.prototype.forEach.call(fig.querySelectorAll('[data-replay]'), function (b) {
    b.addEventListener('click', function () {
      held = false; started = false; show(0, false);
      STEPS.forEach(function (s) { chips[s].classList.remove('on'); chips[s].setAttribute('aria-pressed', 'false'); dots[s].setAttribute('aria-pressed', 'false'); });
      stage.removeAttribute('data-focus'); plan(INTRO);
    });
  });
  step = 0; dress(slides[0], 'wind');
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else if (!held) plan(started ? STEP : INTRO); });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) {
    var v = es[es.length - 1].isIntersecting; if (v === visible) return; visible = v;
    if (!v) stop(); else if (!held) plan(started ? STEP : INTRO);
  }, { threshold: .2 }).observe(stage);
  else { visible = true; plan(INTRO); }
})();
