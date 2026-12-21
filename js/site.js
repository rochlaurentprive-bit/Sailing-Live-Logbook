/* NOROHE site script: language switch, donation panel, optional film. No external request. */
(function () {
  'use strict';

  /* Configuration: put the Ko-fi page address here (https://ko-fi.com/...).
     While it is empty, every donation element stays hidden. */
  var KOFI_URL = 'https://ko-fi.com/roch612753';

  /* Optional light server (Cloudflare Pages Functions). Everything below stays hidden and every
     link keeps its direct address unless api/health answers. */
  var STATS_MIN = 50;          // the download count is shown only above this total
  var TURNSTILE_SITEKEY = '';  // Cloudflare Turnstile site key; empty = no captcha (set TURNSTILE_SECRET on the server too)

  var LANGS = ['en', 'fr', 'nl', 'de'];
  var KEY = 'norohe.lang';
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
    if (document.body.getAttribute('data-page') === 'legal' && d['m.title']) document.title = d['m.title'] + ' | NOROHE';
    var cn = document.getElementById('dlcount');
    if (cn && window.__dlN != null) cn.innerHTML = cn.innerHTML.replace('{n}', window.__dlN);
    var dls = document.querySelectorAll('a[data-doc]'), dl = D[l] ? l : 'en';
    for (i = 0; i < dls.length; i++) { dls[i].setAttribute('href', 'docs/' + dl + '/' + dls[i].getAttribute('data-doc') + '.pdf'); dls[i].setAttribute('hreflang', dl); }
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

  /* light server: only when api/health answers ok; no probe on github.io or file: (no console noise there) */
  function serverUp() {
    var h = location.hostname;
    if (location.protocol === 'file:' || /\.github\.io$/.test(h) || !window.fetch || !window.AbortController) return Promise.resolve(false);
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 2500);
    return fetch('api/health', { cache: 'no-store', signal: c.signal, credentials: 'omit' }).then(function (r) {
      clearTimeout(t); if (!r.ok) return false;
      var ct = r.headers.get('content-type') || ''; if (ct.indexOf('json') < 0) return false;
      return r.json().then(function (j) { return !!(j && j.ok === true); });
    }).catch(function () { clearTimeout(t); return false; });
  }
  serverUp().then(function (up) {
    if (!up) return;
    document.documentElement.classList.add('has-server');
    var els = document.querySelectorAll('.needs-server'), j;
    for (j = 0; j < els.length; j++) els[j].hidden = false;
    var dls = document.querySelectorAll('a[data-platform]');
    for (j = 0; j < dls.length; j++) dls[j].setAttribute('href', 'api/dl?p=' + dls[j].getAttribute('data-platform'));
    var cn = document.getElementById('dlcount');
    if (cn) { cn.hidden = true;
      fetch('api/stats', { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (d && typeof d.total === 'number' && d.total > STATS_MIN) { window.__dlN = d.total; cn.hidden = false; apply(document.documentElement.lang); }
      }).catch(function () {});
    }
    var f = document.getElementById('nform'); if (!f) return;
    var msg = document.getElementById('nmsg'), tsTok = '';
    function say(k, ok) { var d = D[document.documentElement.lang] || D.en; msg.textContent = d[k] || ''; msg.className = 'msg ' + (ok ? 'good' : 'bad'); msg.setAttribute('data-k', k); }
    if (TURNSTILE_SITEKEY) {
      var sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true;
      sc.onload = function () { if (window.turnstile) window.turnstile.render('#nts', { sitekey: TURNSTILE_SITEKEY, callback: function (t) { tsTok = t; } }); };
      document.head.appendChild(sc);
    }
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = f.elements.email.value.trim();
      if (!f.elements.consent.checked) { say('n.noconsent', false); return; }
      if (!email || !f.elements.email.checkValidity()) { say('n.bad', false); return; }
      var btn = f.querySelector('button'); btn.disabled = true;
      var body = { email: email, lang: document.documentElement.lang, consent: true, website: f.elements.website.value, turnstile: tsTok };
      fetch('api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit' })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); })
        .then(function (x) {
          if (x.d && x.d.ok) { say('n.ok', true); f.reset(); }
          else if (x.s === 429) say('n.rate', false);
          else if (x.d && x.d.error === 'email') say('n.bad', false);
          else if (x.d && x.d.error === 'consent') say('n.noconsent', false);
          else say('n.err', false);
        }).catch(function () { say('n.err', false); }).then(function () { btn.disabled = false; });
    });
    var lbs = document.querySelectorAll('.lang button');   // keep the status line in the chosen language
    for (j = 0; j < lbs.length; j++) lbs[j].addEventListener('click', function () { var k = msg.getAttribute('data-k'); if (k) { var d = D[document.documentElement.lang] || D.en; msg.textContent = d[k] || ''; } });
  });

  /* film: appears only if media/norohe.mp4 exists */
  var film = document.getElementById('film');
  if (film && window.fetch) {
    fetch('media/norohe.mp4', { method: 'HEAD' }).then(function (r) {
      var t = r.headers.get('content-type') || '';
      if (!r.ok || t.indexOf('video') < 0) return;
      var v = document.createElement('video');
      v.controls = true; v.preload = 'none'; v.playsInline = true;
      v.poster = 'media/poster.webp'; v.setAttribute('width', '1280'); v.setAttribute('height', '720');
      var s = document.createElement('source'); s.src = 'media/norohe.mp4'; s.type = 'video/mp4'; v.appendChild(s);
      v.setAttribute('data-i18n-aria-label', 'v.label');
      v.setAttribute('aria-label', (D[document.documentElement.lang] || D.en || {})['v.label'] || 'NOROHE film');
      film.querySelector('.slot').appendChild(v);
      film.hidden = false;
    }).catch(function () { /* no film: section stays hidden */ });
  }
})();
