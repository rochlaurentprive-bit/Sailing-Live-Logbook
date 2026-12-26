/* Page panneaux solaires : vues de l'appli et valeurs relevées dans la démo (deux panneaux de 110 Wc, 21 juin, Bretagne sud, ciel clair théorique). */
(function () {
  'use strict';
  var D = {
    day: [[0,0],[10,2],[21,4],[26,13],[29,32],[6,49],[7,63],[7,73],[7,77],[7,76],[7,68],[7,56],[19,40],[27,23],[24,6]],
    tilt: [[5,58],[5,66],[6,71],[6,70],[6,65],[6,56],[7,42]],
    hdg: [[7,68],[7,78],[7,73],[49,55],[68,7],[78,7],[73,7],[55,49]]
  };
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lang = document.documentElement.lang === 'fr' ? 'fr' : 'en', base = '/img/solar/' + lang + '/';
  function $(s, r) { return (r || document).querySelector(s); }
  function all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  /* une scène = des images empilées, chargées quand la section approche */
  function stage(box, names) {
    var imgs = {}, cur = null, done = false, want = null;
    function load() {
      if (done) return; done = true;
      names.forEach(function (n) {
        var i = imgs[n]; if (i) return;
        i = imgs[n] = new Image(); i.alt = ''; i.decoding = 'async'; i.src = base + n + '.jpg?v=3d3'; box.appendChild(i);
      });
      if (want) show(want);
    }
    function show(n) {
      want = n; if (!done) return;
      var i = imgs[n]; if (!i || i === cur) return;
      var go = function () { if (want !== n) return; i.classList.add('on'); if (cur && cur !== i) cur.classList.remove('on'); cur = i; };
      if (i.complete) go(); else i.onload = go;
    }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e, o) { if (e[0].isIntersecting) { load(); o.disconnect(); } }, { rootMargin: '500px' }).observe(box); else load();
    var first = box.querySelector('img'); if (first) { imgs[first.getAttribute('data-n')] = first; cur = first; }
    return show;
  }
  function watts(sec, w) {
    var max = 80;
    all('[data-w]', sec).forEach(function (e) { e.textContent = w[+e.getAttribute('data-w')] + ' W'; });
    all('[data-bar]', sec).forEach(function (e) { e.style.transform = 'scaleX(' + Math.max(0.02, w[+e.getAttribute('data-bar')] / max) + ')'; });
    var t = $('[data-tot]', sec); if (t) t.textContent = w[0] + w[1];
  }
  function names(p, l) { return l.map(function (v) { return p + v; }); }

  /* 1. la journée */
  var day = $('#sol-day');
  if (day) {
    var show = stage($('.sol-stage', day), names('day', [6,7,8,9,10,11,12,13,14,15,16,17,18,19,20])), r = $('input', day), o = $('output', day), play = $('[data-play]', day), timer = 0, bars = all('.sol-curve rect', day);
    var setH = function (h) {
      r.value = h; o.textContent = h + (lang === 'fr' ? ' h 00' : ':00'); show('day' + h); watts(day, D.day[h - 6]);
      bars.forEach(function (b, k) { b.classList.toggle('on', k === h - 6); });
    };
    var stop = function () { clearInterval(timer); timer = 0; play.setAttribute('aria-pressed', 'false'); };
    var start = function () { stop(); play.setAttribute('aria-pressed', 'true'); timer = setInterval(function () { var h = +r.value + 1; setH(h > 20 ? 6 : h); }, 900); };
    r.addEventListener('input', function () { stop(); setH(+r.value); });
    bars.forEach(function (b, k) { b.addEventListener('click', function () { stop(); setH(k + 6); }); });
    play.addEventListener('click', function () { if (timer) stop(); else start(); });
    setH(13);
    if (!still && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { start(); io.disconnect(); } }, { threshold: 0.45 });
      io.observe($('.sol-stage', day));
    }
  }
  /* 2. l'angle */
  var tilt = $('#sol-tilt');
  if (tilt) {
    var show2 = stage($('.sol-stage', tilt), names('tilt', [90,75,60,45,30,15,0])), r2 = $('input', tilt), o2 = $('output', tilt);
    var setA = function () { var a = +r2.value; o2.textContent = a + '°'; show2('tilt' + a); watts(tilt, D.tilt[(90 - a) / 15]); };
    r2.addEventListener('input', setA); setA();
  }
  /* 3. le cap */
  var head = $('#sol-hdg');
  if (head) {
    var show3 = stage($('.sol-stage', head), names('hdg', [0,45,90,135,180,225,270,315])), btns = all('[data-c]', head);
    var setC = function (c) { btns.forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-c') === c)); }); show3('hdg' + c); watts(head, D.hdg[c / 45]); };
    btns.forEach(function (b) { b.addEventListener('click', function () { setC(+b.getAttribute('data-c')); }); });
    setC(180);
  }
  /* 4. les voisins */
  var nb = $('#sol-nb');
  if (nb) {
    var show4 = stage($('.sol-stage', nb), ['nb0', 'nb1']), bt = all('[data-nb]', nb);
    bt.forEach(function (b) { b.addEventListener('click', function () { bt.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); show4('nb' + b.getAttribute('data-nb')); }); });
  }
})();
