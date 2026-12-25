/* NOROHE site script: language switch, donation panel, optional film. External requests: the visit counter and, on a form, the anti-robot check. */
(function () {
  'use strict';

  /* Configuration: put the Ko-fi page address here (https://ko-fi.com/...).
     While it is empty, every donation element stays hidden. */
  var KOFI_URL = 'https://ko-fi.com/roch612753';

  /* Optional light server (Cloudflare Pages Functions). Everything below stays hidden and every
     link keeps its direct address unless api/health answers. */
  var STATS_MIN = 50;          // the download count is shown only above this total
  /* Visit counting: Cloudflare Web Analytics (no cookie). The token is public by nature. Not loaded on a local copy
     of the site, nor for a visitor whose browser asks not to be tracked. Empty token = no counting at all. */
  var CF_BEACON = 'b7dbdb105d554adb99b3e19c40e0980c';
  (function () {
    var h = location.hostname, dnt = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true;
    if (!CF_BEACON || dnt || (h !== 'norohe.com' && h !== 'www.norohe.com')) return;
    var s = document.createElement('script');
    s.type = 'module'; s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    s.setAttribute('data-cf-beacon', JSON.stringify({ token: CF_BEACON }));
    document.head.appendChild(s);
  })();

  var TURNSTILE_SITEKEY = '0x4AAAAAAG75aPWIEVAt4YSY';  // Cloudflare Turnstile site key; empty = no captcha (set TURNSTILE_SECRET on the server too)

  /* Each language has its own address (/, /fr/, /nl/, /de/, /es/) and its pages are already written in it: the script only
     remembers the choice, and offers (never imposes) another language to a visitor who arrives on an English page. */
  var LANGS = ['en', 'fr', 'nl', 'de', 'es', 'da', 'sv', 'nb', 'fi', 'it', 'el', 'pt'];
  var OFFER = { fr: ['Voir cette page en français', 'Fermer'], nl: ['Deze pagina in het Nederlands', 'Sluiten'], de: ['Diese Seite auf Deutsch', 'Schließen'], es: ['Ver esta página en español', 'Cerrar'],
    da: ['Se denne side på dansk', 'Luk'], sv: ['Visa den här sidan på svenska', 'Stäng'], nb: ['Vis denne siden på norsk', 'Lukk'], fi: ['Näytä tämä sivu suomeksi', 'Sulje'], it: ['Vedi questa pagina in italiano', 'Chiudi'], el: ['Δείτε τη σελίδα στα ελληνικά', 'Κλείσιμο'], pt: ['Ver esta página em português', 'Fechar'] };
  var KEY = 'norohe.lang';
  var D = window.I18N || {};
  var cur = document.documentElement.lang;

  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function store(l) { try { localStorage.setItem(KEY, l); } catch (e) { /* private mode: ignore */ } }

  var lb = document.querySelectorAll('.lang a');
  for (var i = 0; i < lb.length; i++) lb[i].addEventListener('click', function (e) {
    var a = e.currentTarget; store(a.getAttribute('data-l'));
    if (location.hash) a.setAttribute('href', a.getAttribute('href').split('#')[0] + location.hash);
  });
  if (cur !== 'en') store(cur);                      // a translated address opened directly is a choice
  else (function () {
    var want = stored();
    if (!want && location.pathname === '/') want = String((navigator.languages && navigator.languages[0]) || navigator.language || '').slice(0, 2).toLowerCase().replace(/^(no|nn)$/, 'nb');
    if (!OFFER[want]) return;
    var here = document.querySelector('.lang a[data-l="' + want + '"]'), main = document.getElementById('main');
    if (!here || !main) return;
    var box = document.createElement('div'); box.className = 'langoffer'; box.lang = want;
    var a = document.createElement('a'); a.href = here.getAttribute('href'); a.textContent = OFFER[want][0];
    var x = document.createElement('button'); x.type = 'button'; x.textContent = '\u00d7'; x.setAttribute('aria-label', OFFER[want][1]);
    a.addEventListener('click', function () { store(want); });
    x.addEventListener('click', function () { store('en'); box.remove(); });
    box.appendChild(a); box.appendChild(x); document.body.appendChild(box);
  })();

  /* the language menu: a <details>, so it opens with a tap, a click, Enter or Space even without this script */
  var ls = document.querySelector('.langsel');
  if (ls) {
    var sum = ls.querySelector('summary'), items = ls.querySelectorAll('ul a');
    var shut = function (back) { if (!ls.open) return; ls.open = false; if (back) sum.focus(); };
    ls.querySelector('.lx').addEventListener('click', function () { shut(true); });
    ls.addEventListener('keydown', function (e) {
      if (!ls.open) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(true); return; }
      var at = Array.prototype.indexOf.call(items, document.activeElement), to = null, n = items.length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') to = at < 0 ? 0 : (at + 1) % n;
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') to = at < 0 ? n - 1 : (at + n - 1) % n;
      else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = n - 1;
      if (to !== null) { e.preventDefault(); items[to].focus(); }
    });
    /* a tap outside the panel (on a phone: on the dimmed page), or the focus leaving it, closes it */
    document.addEventListener('click', function (e) { if (!e.target.closest('.langmenu') && !e.target.closest('.langsel summary')) { if (ls.open && e.target === ls) e.preventDefault(); shut(false); } });
    ls.addEventListener('focusout', function (e) { if (e.relatedTarget && !ls.contains(e.relatedTarget)) shut(false); });
    ls.addEventListener('toggle', function () {
      var burger = document.querySelector('.burger');
      if (ls.open && burger && burger.getAttribute('aria-expanded') === 'true') burger.click();
    });
  }

  /* the download count, once the server gives it */
  function showCount() {
    var cn = document.getElementById('dlcount'), d = D[cur] || D.en;
    if (cn && window.__dlN != null && d) cn.textContent = d['dl.count'].replace('{n}', window.__dlN);
  }

  /* donation: shown only when KOFI_URL is set */
  var kofi = /^https:\/\//.test(KOFI_URL) ? KOFI_URL : '';
  if (kofi) {
    var els = document.querySelectorAll('.needs-kofi');
    var links = document.querySelectorAll('a[data-kofi]');
    for (i = 0; i < links.length; i++) { links[i].setAttribute('href', kofi); links[i].setAttribute('rel', 'noopener'); }
    for (i = 0; i < els.length; i++) if (!els[i].hasAttribute('data-toast')) els[i].hidden = false;
    var toast = document.getElementById('donate');
    var dl = document.querySelectorAll('a[data-download]');
    /* a thank-you after a download, shown once per visitor: never blocking, closed with the cross or Escape */
    var thanked = false;
    try { thanked = localStorage.getItem('norohe.thanked') === '1'; } catch (e) { /* private mode: once per page view */ }
    for (i = 0; i < dl.length; i++) dl[i].addEventListener('click', function () {
      if (!toast || thanked) return; thanked = true; toast.hidden = false;
      try { localStorage.setItem('norohe.thanked', '1'); } catch (e) { /* private mode */ }
    });
    var x = document.getElementById('donate-x');
    if (x && toast) x.addEventListener('click', function () { toast.hidden = true; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && toast && !toast.hidden) toast.hidden = true; });
  }

  /* The anti-robot check comes from Cloudflare: it is loaded only when the visitor starts using a form, not on every page view.
     Shared by the sign-up form and the suggestion box (js/feedback.js). */
  function antiRobot(form, box) {
    var tok = '', id = null, asked = false;
    function load() {
      if (!TURNSTILE_SITEKEY || asked) return; asked = true;
      var sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true;
      sc.onload = function () { if (window.turnstile) id = window.turnstile.render(box, { sitekey: TURNSTILE_SITEKEY, theme: 'dark', language: document.documentElement.lang || 'auto', callback: function (t) { tok = t; }, 'expired-callback': function () { tok = ''; }, 'error-callback': function () { tok = ''; } }); };
      sc.onerror = function () { asked = false; sc.remove(); };
      document.head.appendChild(sc);
    }
    form.addEventListener('focusin', load); form.addEventListener('pointerdown', load);
    return {
      load: load,
      token: function () { return tok; },
      missing: function () { return !!TURNSTILE_SITEKEY && !tok; },
      reset: function () { tok = ''; try { if (window.turnstile && id !== null) window.turnstile.reset(id); } catch (e) {} }
    };
  }
  window.NHrobot = antiRobot;

  /* light server: only when api/health answers ok; no probe on github.io or file: (no console noise there) */
  function serverUp() {
    var h = location.hostname;
    if (location.protocol === 'file:' || /\.github\.io$/.test(h) || !window.fetch || !window.AbortController) return Promise.resolve(false);
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 2500);
    return fetch('/api/health', { cache: 'no-store', signal: c.signal, credentials: 'omit' }).then(function (r) {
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
    for (j = 0; j < dls.length; j++) dls[j].setAttribute('href', '/api/dl?p=' + dls[j].getAttribute('data-platform'));
    var cn = document.getElementById('dlcount');
    if (cn) { cn.hidden = true;
      fetch('/api/stats', { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (d && typeof d.total === 'number' && d.total > STATS_MIN) { window.__dlN = d.total; cn.hidden = false; showCount(); }
      }).catch(function () {});
    }
    var f = document.getElementById('nform'); if (!f) return;
    var msg = document.getElementById('nmsg'), robot = antiRobot(f, '#nts');
    function say(k, ok) { var d = D[document.documentElement.lang] || D.en; msg.textContent = d[k] || ''; msg.className = 'msg ' + (ok ? 'good' : 'bad'); msg.setAttribute('data-k', k); }
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = f.elements.email.value.trim();
      if (!f.elements.consent.checked) { say('n.noconsent', false); return; }
      if (!email || !f.elements.email.checkValidity()) { say('n.bad', false); return; }
      robot.load();
      if (robot.missing()) { say('n.wait', false); return; }   /* the anti-robot check has not answered yet */
      var btn = f.querySelector('button'); btn.disabled = true;
      var body = { email: email, lang: document.documentElement.lang, consent: true, website: f.elements.website.value, turnstile: robot.token() };
      fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit' })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); })
        .then(function (x) {
          if (x.d && x.d.ok) { say('n.ok', true); f.reset(); }
          else if (x.s === 429) say('n.rate', false);
          else if (x.d && x.d.error === 'email') say('n.bad', false);
          else if (x.d && x.d.error === 'consent') say('n.noconsent', false);
          else say('n.err', false);
        }).catch(function () { say('n.err', false); }).then(function () { btn.disabled = false; robot.reset(); });
    });
  });

  var REDUCE = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* menu (phone) and "Features" sub-menu */
  var burger = document.querySelector('.burger'), menu = document.getElementById('menu'), sub = document.querySelector('.subbtn');
  function toggle(btn, open) { btn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
  if (burger) burger.addEventListener('click', function () { var o = burger.getAttribute('aria-expanded') !== 'true'; toggle(burger, o); menu.classList.toggle('open', o); });
  if (sub) sub.addEventListener('click', function () { toggle(sub, sub.getAttribute('aria-expanded') !== 'true'); });
  document.addEventListener('click', function (e) { if (sub && !e.target.closest('.has-sub')) toggle(sub, false); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (sub && sub.getAttribute('aria-expanded') === 'true') { toggle(sub, false); sub.focus(); }
    else if (burger && burger.getAttribute('aria-expanded') === 'true') { toggle(burger, false); menu.classList.remove('open'); burger.focus(); }
  });
  if (menu) menu.addEventListener('click', function (e) { if (e.target.closest('a') && burger) { toggle(burger, false); menu.classList.remove('open'); } });

  /* reading progress and header state */
  var bar = document.querySelector('.progress'), head = document.querySelector('.nav');
  function onScroll() {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    if (bar) bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, window.scrollY / max) : 0) + ')';
    if (head) head.classList.toggle('scrolled', window.scrollY > 24);
    story();
  }
  /* screenshots that follow the text (wide screens) */
  var stories = all('.story');
  stories.forEach(function (s) { s.classList.add('js-story'); });
  function story() {
    stories.forEach(function (s) {
      var steps = all('.step', s), mid = window.innerHeight * 0.55, on = 0;
      steps.forEach(function (st, i) { if (st.getBoundingClientRect().top < mid) on = i; });
      steps.forEach(function (st, i) { st.classList.toggle('on', i === on); });
      all('.stackp img', s).forEach(function (im, i) { im.classList.toggle('on', i === on); });
      all('.zone', s).forEach(function (z) { z.classList.toggle('on', z.classList.contains('s' + on)); });
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  /* once on screen: counters run up, wide screenshots straighten */
  if (!REDUCE && 'IntersectionObserver' in window) {
    document.documentElement.classList.add('motion');
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target); e.target.classList.add('in');
        var b = e.target.querySelector('[data-count]'); if (!b) return;
        var raw = b.getAttribute('data-count'), m = /^([\d.]+)(.*)$/.exec(raw); if (!m || !+m[1]) return;
        var end = +m[1], dec = (m[1].split('.')[1] || '').length, t0 = null;
        requestAnimationFrame(function step(ts) {
          if (t0 === null) t0 = ts;
          var p = Math.min(1, (ts - t0) / 1100), v = (end * (1 - Math.pow(1 - p, 3))).toFixed(dec);
          if (document.documentElement.lang !== 'en') v = v.replace('.', ',');
          b.textContent = v + m[2];
          if (p < 1) requestAnimationFrame(step);
        });
      });
    }, { threshold: 0.25 });
    all('.rise, .stat').forEach(function (x) { io.observe(x); });
  }

  /* integration diagram: light up one brand */
  var diag = document.querySelector('.diagram');
  if (diag) {
    var fb = all('[data-f]', diag);
    var filter = function (f) {
      fb.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-f') === f ? 'true' : 'false'); });
      all('[data-b]', diag).forEach(function (g) { g.classList.toggle('dim', f !== 'all' && g.getAttribute('data-b').split(' ').indexOf(f) < 0 && g.getAttribute('data-b') !== 'app'); });
    };
    fb.forEach(function (b) { b.addEventListener('click', function () { filter(b.getAttribute('data-f')); }); });
  }

  /* videos: listed in media/videos.json once they exist. Nothing shows, and nothing loads, before that.
     Names: <slot>-<lang>.mp4 (preferred) or <slot>.mp4, with an optional poster of the same name in .webp */
  var slots = all('[data-video]');
  if (slots.length && window.fetch) {
    fetch('/media/videos.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (list) {
      if (!list || !list.videos || !list.videos.length) return;
      var have = list.videos;
      function place() {
        var l = document.documentElement.lang;
        slots.forEach(function (sec) {
          var n = sec.getAttribute('data-video');
          var file = have.indexOf(n + '-' + l + '.mp4') >= 0 ? n + '-' + l + '.mp4' : have.indexOf(n + '.mp4') >= 0 ? n + '.mp4' : null;
          var box = sec.querySelector('.slot');
          if (!file) { sec.hidden = true; box.textContent = ''; return; }
          if (box.getAttribute('data-file') === file) { sec.hidden = false; return; }
          box.textContent = ''; box.setAttribute('data-file', file);
          var v = document.createElement('video');
          v.controls = true; v.preload = 'none'; v.playsInline = true;
          var poster = file.replace(/mp4$/, 'webp');
          v.poster = '/media/' + ((list.posters || []).indexOf(poster) >= 0 ? poster : (sec.getAttribute('data-poster') || 'media/poster.webp').replace(/^\/?media\//, '')) + '?v=20261225';
          v.setAttribute('aria-label', 'NOROHE');
          var src = document.createElement('source'); src.src = '/media/' + file; src.type = 'video/mp4'; v.appendChild(src);
          box.appendChild(v); sec.hidden = false;
        });
      }
      place();
      document.addEventListener('norohe:lang', place);
    }).catch(function () { /* no list: the video places stay hidden */ });
  }
})();
