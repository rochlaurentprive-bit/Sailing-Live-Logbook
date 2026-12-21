/* Sail360 site script: language switch, donation panel, optional film. No external request. */
(function () {
  'use strict';

  /* Configuration: put the Ko-fi page address here (https://ko-fi.com/...).
     While it is empty, every donation element stays hidden. */
  var KOFI_URL = '';

  var LANGS = ['en', 'fr', 'nl', 'de'];
  var KEY = 'sail360.lang';
  var D = window.I18N || {};

  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function store(l) { try { localStorage.setItem(KEY, l); } catch (e) { /* private mode: ignore */ } }
  function pick() {
    var s = stored();
    if (s && LANGS.indexOf(s) >= 0) return s;
    var n = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
    n = String(n).slice(0, 2).toLowerCase();
    return LANGS.indexOf(n) >= 0 ? n : 'en';
  }

  var ATTRS = ['alt', 'aria-label', 'title', 'content'];
  function apply(l) {
    var d = D[l] || D.en; if (!d) return;
    document.documentElement.lang = l;
    var nodes = document.querySelectorAll('[data-i18n]'), i, k;
    for (i = 0; i < nodes.length; i++) { k = nodes[i].getAttribute('data-i18n'); if (d[k] != null) nodes[i].innerHTML = d[k]; }
    ATTRS.forEach(function (a) {
      var els = document.querySelectorAll('[data-i18n-' + a + ']');
      for (var j = 0; j < els.length; j++) { var kk = els[j].getAttribute('data-i18n-' + a); if (d[kk] != null) els[j].setAttribute(a, d[kk]); }
    });
    if (d['meta.title'] && document.body.getAttribute('data-page') !== 'legal') document.title = d['meta.title'];
    if (document.body.getAttribute('data-page') === 'legal' && d['m.title']) document.title = d['m.title'] + ' | Sail360';
    var btns = document.querySelectorAll('.lang button');
    for (i = 0; i < btns.length; i++) btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-l') === l ? 'true' : 'false');
  }

  function setLang(l) { store(l); apply(l); }

  var lb = document.querySelectorAll('.lang button');
  for (var i = 0; i < lb.length; i++) lb[i].addEventListener('click', function (e) { setLang(e.currentTarget.getAttribute('data-l')); });
  var cur = pick();
  if (cur !== 'en') apply(cur); else apply('en');

  /* donation: shown only when KOFI_URL is set */
  var kofi = /^https:\/\//.test(KOFI_URL) ? KOFI_URL : '';
  if (kofi) {
    var els = document.querySelectorAll('.needs-kofi');
    var links = document.querySelectorAll('a[data-kofi]');
    for (i = 0; i < links.length; i++) { links[i].setAttribute('href', kofi); links[i].setAttribute('rel', 'noopener'); }
    for (i = 0; i < els.length; i++) if (!els[i].hasAttribute('data-toast')) els[i].hidden = false;
    var toast = document.getElementById('donate');
    var dl = document.querySelectorAll('a[data-download]');
    for (i = 0; i < dl.length; i++) dl[i].addEventListener('click', function () { if (toast) toast.hidden = false; });
    var x = document.getElementById('donate-x');
    if (x && toast) x.addEventListener('click', function () { toast.hidden = true; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && toast && !toast.hidden) toast.hidden = true; });
  }

  /* film: appears only if media/sail360.mp4 exists */
  var film = document.getElementById('film');
  if (film && window.fetch) {
    fetch('media/sail360.mp4', { method: 'HEAD' }).then(function (r) {
      var t = r.headers.get('content-type') || '';
      if (!r.ok || t.indexOf('video') < 0) return;
      var v = document.createElement('video');
      v.controls = true; v.preload = 'none'; v.playsInline = true;
      v.poster = 'media/poster.webp'; v.setAttribute('width', '1280'); v.setAttribute('height', '720');
      var s = document.createElement('source'); s.src = 'media/sail360.mp4'; s.type = 'video/mp4'; v.appendChild(s);
      v.setAttribute('data-i18n-aria-label', 'v.label');
      v.setAttribute('aria-label', (D[document.documentElement.lang] || D.en || {})['v.label'] || 'Sail360 film');
      film.querySelector('.slot').appendChild(v);
      film.hidden = false;
    }).catch(function () { /* no film: section stays hidden */ });
  }
})();
