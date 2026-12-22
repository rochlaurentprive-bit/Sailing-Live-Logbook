/* NOROHE suggestion box: plain text sent to api/feedback. The address bar may only prefill kind, ctx, lang and, in the fragment, the message. */
(function () {
  'use strict';
  var f = document.getElementById('fform'); if (!f) return;
  var msg = document.getElementById('fmsg'), text = f.elements.message, count = document.getElementById('fcount');
  var robot = window.NHrobot(f, '#fts'), D = window.I18N || {};
  function say(k, ok) { var d = D[document.documentElement.lang] || D.en; msg.textContent = k ? d[k] || '' : ''; msg.className = 'msg ' + (ok ? 'good' : 'bad'); msg.setAttribute('data-k', k || ''); }
  document.addEventListener('norohe:lang', function () { var k = msg.getAttribute('data-k'); if (k) { var d = D[document.documentElement.lang] || D.en; msg.textContent = d[k] || ''; } });
  function counter() { count.textContent = text.value.length + ' / 2000'; }
  text.addEventListener('input', counter);

  var q = new URLSearchParams(location.search), kind = q.get('kind');
  if (!/^(bug|idea|question)$/.test(kind || '')) kind = null;
  if (kind) f.elements.kind.value = kind;
  var ctx = (q.get('ctx') || '').replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g, ' ').trim().slice(0, 160);
  if (ctx) { document.getElementById('fctxv').textContent = ctx; document.getElementById('fctx').hidden = false; }
  /* a draft written in the app arrives in the fragment (#m=…), which is never sent to a server: put it in the text box
     as plain text, then take it out of the address bar and the history */
  function draft() {
    var m = new URLSearchParams(location.hash.slice(1)).get('m');
    if (m === null) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    if (!m) return;
    text.value = m.slice(0, 2000).replace(/[\uD800-\uDBFF]$/, ''); counter();
  }
  window.addEventListener('hashchange', draft);
  draft();
  counter();

  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var message = text.value.trim(), email = f.elements.email.value.trim();
    if (message.length < 10) { say('fb.short', false); text.focus(); return; }
    if (email && !f.elements.email.checkValidity()) { say('fb.email', false); f.elements.email.focus(); return; }
    if (!f.elements.consent.checked) { say('fb.noconsent', false); f.elements.consent.focus(); return; }
    robot.load();
    if (robot.missing()) { say('fb.wait', false); return; }
    var body = { kind: f.elements.kind.value, message: message, email: email, lang: document.documentElement.lang, consent: true, website: f.elements.website.value, turnstile: robot.token() };
    if (ctx && f.elements.withctx.checked) body.ctx = ctx;
    var json = JSON.stringify(body);
    if (new TextEncoder().encode(json).length > 4096) { say('fb.long', false); return; }
    var btn = f.querySelector('button[type=submit]'); btn.disabled = true; say('', true);
    fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json, credentials: 'omit' })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (d) {
        if (d.ok) { say('fb.ok', true); f.reset(); if (kind) f.elements.kind.value = kind; counter(); return; }
        var k = { rate: 'fb.rate', day: 'fb.day', short: 'fb.short', long: 'fb.long', size: 'fb.long', email: 'fb.email', consent: 'fb.noconsent', captcha: 'fb.captcha' }[d.error];
        say(k || 'fb.err', false);
      }).catch(function () { say('fb.err', false); }).then(function () { btn.disabled = false; robot.reset(); });
  });
})();
