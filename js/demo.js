/* NOROHE demo page: the app itself, served from its own origin (demo.norohe.com), inside a drawn device. Nothing is loaded before a click.
   The two pages only talk by postMessage: {norohe:1, cmd:'go'|'lang'|'reset'} to the app, {norohe:1, evt:'ready'} back.
   Local tests only (localhost): there is no subdomain, so the app is taken from this origin with ?sitedemo=1. */
(function () {
  'use strict';
  var stage = document.querySelector('.dstage'); if (!stage) return;
  var screen = stage.querySelector('.dscreen'), frameBox = stage.querySelector('.dframe'), poster = stage.querySelector('.dposter');
  var launch = stage.querySelector('.dlaunch'), full = document.querySelector('.dfull'), confirmBox = document.querySelector('.dconfirm'), done = document.querySelector('.ddone');
  var SIZE = { phone: [390, 844, 'm_live'], tablet: [1280, 800, 'x_boards'], mac: [1440, 900, 'x_boards'] };
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), APP = LOCAL ? location.origin : 'https://demo.norohe.com';
  var wipe = 0, wiper = 0;          /* reset in progress: 1 = to be asked, 2 = asked, waiting for the app to come back */
  var dev = 'phone', frame = null, ready = false, small = window.matchMedia('(max-width:760px), (max-height:500px) and (pointer:coarse)');
  var inApp = /FBAN|FBAV|FB_IAB|Instagram|Messenger|; wv\)/.test(navigator.userAgent);
  function all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function lang() { var l = document.documentElement.lang; return /^(en|fr|nl|de|es)$/.test(l) ? l : 'en'; }
  function isFull() { return stage.classList.contains('full'); }

  function send(msg) { if (frame && ready) { msg.norohe = 1; frame.contentWindow.postMessage(msg, APP); } }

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
    /* navigateur intégré d'une autre appli (Messenger, Instagram, WebView Android) : il refuse le cadre, on ouvre la démo en pleine page */
    if (inApp) { location.href = APP + '/app/?lang=' + lang() + (LOCAL ? '&sitedemo=1' : ''); return; }
    done.hidden = true;
    frame = document.createElement('iframe');
    frame.title = screen.getAttribute('data-frametitle');
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-downloads allow-popups allow-popups-to-escape-sandbox allow-modals');
    frame.referrerPolicy = 'origin';
    frame.addEventListener('load', function () { if (frame) screen.classList.add('loaded'); });
    frame.src = APP + '/app/?lang=' + lang() + (LOCAL ? '&sitedemo=1' : '');
    screen.appendChild(frame);
    screen.classList.add('running'); full.disabled = false;
    layout();
  }
  function unload() {
    if (frame) { screen.removeChild(frame); frame = null; }
    screen.classList.remove('running', 'loaded'); enable(false); full.disabled = true;
    if (wipe) { wipe = 0; window.clearTimeout(wiper); }
    all('[data-go]').forEach(function (b) { b.removeAttribute('aria-current'); });
  }

  function device(d) {
    dev = d; stage.setAttribute('data-dev', d);
    all('.seg [data-dev]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-dev') === d ? 'true' : 'false'); });
    poster.setAttribute('data-shot', SIZE[d][2]); poster.setAttribute('src', '/img/s/' + lang() + '/' + SIZE[d][2] + '.webp');
    layout();
  }

  /* shortcuts ask the app to change tab; a tab it does not know is ignored */
  function go(v, b) {
    if (!ready) return;
    send({ cmd: 'go', tab: v });
    all('[data-go]').forEach(function (x) { if (x === b) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
  }

  /* the app says it is ready after each of its starts */
  window.addEventListener('message', function (e) {
    if (e.origin !== APP || !frame || e.source !== frame.contentWindow) return;
    var m = e.data; if (!m || m.norohe !== 1 || m.evt !== 'ready') return;
    if (wipe === 2) { window.clearTimeout(wiper); wipe = 0; unload(); done.hidden = false; return; }
    ready = true;
    if (wipe === 1) { wipe = 2; send({ cmd: 'reset' }); enable(false); return; }
    enable(true); send({ cmd: 'lang', lang: lang() });
  });

  /* full screen: a fixed layer (works everywhere), plus the browser's own full screen where it exists */
  var opener = null;
  function open(from) {
    if (inApp) { load(); return; }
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

  /* the app's data lives on its own origin: only the app can erase it, so it is started if need be */
  function reset() {
    done.hidden = true;
    window.clearTimeout(wiper);
    if (frame && ready) { wipe = 2; send({ cmd: 'reset' }); enable(false); }
    else { wipe = 1; load(); }
    wiper = window.setTimeout(function () { wipe = 0; unload(); }, 30000);    /* no answer: nothing is announced as erased */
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
      send({ cmd: 'lang', lang: lang() });
    }
    layout();
  });
  window.addEventListener('resize', layout);
  layout();
})();
