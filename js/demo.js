/* NOROHE demo page: the app itself (same origin, in app/) inside a drawn device. Nothing is loaded before a click. */
(function () {
  'use strict';
  var stage = document.querySelector('.dstage'); if (!stage) return;
  var screen = stage.querySelector('.dscreen'), frameBox = stage.querySelector('.dframe'), poster = stage.querySelector('.dposter');
  var launch = stage.querySelector('.dlaunch'), full = document.querySelector('.dfull'), confirmBox = document.querySelector('.dconfirm'), done = document.querySelector('.ddone');
  var SIZE = { phone: [390, 844, 'm_live'], tablet: [1280, 800, 'x_boards'], mac: [1440, 900, 'x_boards'] };
  var dev = 'phone', frame = null, ready = false, small = window.matchMedia('(max-width:760px), (max-height:500px) and (pointer:coarse)');
  function all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function lang() { var l = document.documentElement.lang; return /^(en|fr|nl|de)$/.test(l) ? l : 'en'; }
  function isFull() { return stage.classList.contains('full'); }

  /* the app reads its settings from this origin's storage: ask for the simulated boat and for the site's language */
  function prepare() {
    try {
      var c = JSON.parse(localStorage.getItem('cfg') || '{}') || {};
      c.src = 'demo'; c.lang = lang();
      localStorage.setItem('cfg', JSON.stringify(c));
    } catch (e) { /* private mode: the app starts in demo by default in a browser */ }
  }

  function layout() {
    var s = SIZE[dev], w = s[0], h = s[1], fill = isFull() && small.matches;
    stage.classList.toggle('native', fill);
    if (fill) { screen.style.width = screen.style.height = ''; if (frame) frame.style.cssText = ''; return; }
    var cs = window.getComputedStyle(frameBox), bx = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), by = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    var bar = stage.querySelector('.dbar').offsetHeight, top = stage.querySelector('.dtop').offsetHeight;
    var availW = stage.clientWidth - bx - (isFull() ? 24 : 0), availH = isFull() ? window.innerHeight - top - by - bar - 24 : Math.max(480, window.innerHeight - 150) - by - bar;
    var k = Math.min(1, availW / w, availH / h);
    if (!(k > 0)) return;
    screen.style.width = Math.floor(w * k) + 'px'; screen.style.height = Math.floor(h * k) + 'px';
    if (frame) { frame.style.width = w + 'px'; frame.style.height = h + 'px'; frame.style.transform = 'scale(' + k + ')'; }
  }

  function enable(on) { ready = on; all('[data-go]').forEach(function (b) { b.disabled = !on; }); }

  function load() {
    if (frame) return;
    prepare(); done.hidden = true;
    frame = document.createElement('iframe');
    frame.title = screen.getAttribute('data-frametitle');
    frame.addEventListener('load', function () { if (!frame) return; screen.classList.add('loaded'); enable(true); });
    frame.src = 'app/';
    screen.appendChild(frame);
    screen.classList.add('running'); full.disabled = false;
    layout();
  }
  function unload() {
    if (frame) { screen.removeChild(frame); frame = null; }
    screen.classList.remove('running', 'loaded'); enable(false); full.disabled = true;
    all('[data-go]').forEach(function (b) { b.removeAttribute('aria-current'); });
  }

  function device(d) {
    dev = d; stage.setAttribute('data-dev', d);
    all('.seg [data-dev]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-dev') === d ? 'true' : 'false'); });
    poster.setAttribute('data-shot', SIZE[d][2]); poster.setAttribute('src', 'img/s/' + lang() + '/' + SIZE[d][2] + '.webp');
    layout();
  }

  /* shortcuts call the app's own navigation; if the app changes, they simply do nothing */
  function go(v, b) {
    if (!ready) return;
    var w = frame.contentWindow;
    try {
      if (v === 'anchor') { w.go('map'); w.ANCHOR.openUI(); }
      else w.go(v);
    } catch (e) { return; }
    all('[data-go]').forEach(function (x) { if (x === b) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
  }

  /* full screen: a fixed layer (works everywhere), plus the browser's own full screen where it exists */
  var opener = null;
  function open(from) {
    opener = from;
    stage.classList.add('full'); document.documentElement.classList.add('demo-full');
    load(); layout();
    if (!small.matches && stage.requestFullscreen) stage.requestFullscreen().catch(function () {});
    if (window.history.pushState) window.history.pushState({ demo: 1 }, '');
    stage.querySelector('.dclose').focus();
  }
  function close(fromHistory) {
    if (!isFull()) return;
    stage.classList.remove('full', 'native'); document.documentElement.classList.remove('demo-full');
    if (document.fullscreenElement) document.exitFullscreen();
    if (!fromHistory && window.history.state && window.history.state.demo) window.history.back();
    if (small.matches) unload();
    layout();
    if (opener) opener.focus();
  }

  function reset() {
    unload();
    try {
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf('norohe') !== 0) localStorage.removeItem(k); });
      sessionStorage.clear();
    } catch (e) { /* nothing was stored */ }
    if (window.indexedDB) ['carnet', 'carnet-climat', 'myboat-docs'].forEach(function (n) { window.indexedDB.deleteDatabase(n); });
    if (window.caches) window.caches.keys().then(function (ks) { ks.forEach(function (k) { window.caches.delete(k); }); });
    done.hidden = false;
  }

  launch.addEventListener('click', load);
  all('.seg [data-dev]').forEach(function (b) { b.addEventListener('click', function () { device(b.getAttribute('data-dev')); }); });
  all('[data-go]').forEach(function (b) { b.addEventListener('click', function () { go(b.getAttribute('data-go'), b); }); });
  full.addEventListener('click', function () { open(full); });
  var mob = document.querySelector('.dopen'); mob.addEventListener('click', function () { open(mob); });
  stage.querySelector('.dclose').addEventListener('click', function () { close(false); });
  window.addEventListener('popstate', function () { close(true); });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && isFull() && !small.matches) close(false); else layout(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (!confirmBox.hidden) confirmBox.hidden = true; else close(false); } });
  document.querySelector('.dreset').addEventListener('click', function () { done.hidden = true; confirmBox.hidden = false; confirmBox.querySelector('.dno').focus(); });
  confirmBox.querySelector('.dno').addEventListener('click', function () { confirmBox.hidden = true; document.querySelector('.dreset').focus(); });
  confirmBox.querySelector('.dyes').addEventListener('click', function () { confirmBox.hidden = true; reset(); });
  /* the site's language buttons also switch the running app */
  document.addEventListener('norohe:lang', function () {
    if (frame) {
      frame.title = screen.getAttribute('data-frametitle');
      var s = ready && frame.contentDocument.getElementById('sLang');
      if (s && s.value !== lang()) { s.value = lang(); s.dispatchEvent(new frame.contentWindow.Event('change')); }
    }
    layout();
  });
  window.addEventListener('resize', layout);
  layout();
})();
