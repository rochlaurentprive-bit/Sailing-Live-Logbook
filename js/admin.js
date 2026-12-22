/* NOROHE suggestion box, the author's page. The page never stores the token (no storage, no cookie, no address bar):
   it stays in memory while the tab is open, until "Se déconnecter" or 30 minutes without any action.
   Remembering it is left to the visitor's password manager, which sees an ordinary sign-in form.
   Everything that comes from visitors goes through textContent: it can only ever be shown, never run. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var IDLE = 30 * 60 * 1000;
  var token = '', items = [], cursor = null, total = 0, last = 0, session = 0;
  var KIND = { bug: 'Problème', idea: 'Idée', question: 'Question' };

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function status(t) { $('status').textContent = t || ''; }
  function api(method, body, query) {
    var mine = session;
    var o = { method: method, headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', credentials: 'omit' };
    if (body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch('api/feedback-admin' + (query || ''), o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (mine !== session) throw new Error('');          /* signed out meanwhile: the answer is dropped */
        if (r.ok && d.ok) return d;
        throw new Error(r.status === 401 ? 'Jeton refusé.' : r.status === 429 ? 'Trop d’essais : réessayez dans une heure.' : r.status === 404 && d.error !== 'not_found' ? 'Le site ne voit pas le secret ADMIN_TOKEN. Dans Cloudflare : Workers & Pages → sail360 → Settings → Variables and Secrets (pas la section Build), type Secret, puis Deploy.' : d.error === 'not_found' ? 'Ce message n’existe plus.' : 'Erreur ' + r.status + '.');
      });
    });
  }
  function failed(x) { if (x.message) status(x.message); }

  function shown() {
    var st = $('state').value, k = $('kind').value;
    return items.filter(function (m) { return (st === 'all' || !m.done) && (!k || m.kind === k); });
  }
  function plain(m) { return [m.at, KIND[m.kind] || m.kind, m.lang, m.ctx, m.email].filter(Boolean).concat('', m.message).join('\n'); }
  function mail(m) {
    if (!/^[^\s@]+@[A-Za-z0-9.-]+$/.test(m.email || '')) return null;
    return 'mailto:' + encodeURIComponent(m.email).replace('%40', '@') + '?subject=' + encodeURIComponent('NOROHE : votre message');
  }

  function card(m) {
    var a = el('article', m.done ? 'done' : ''), meta = el('div', 'meta');
    meta.append(el('b', '', KIND[m.kind] || String(m.kind)), el('span', '', new Date(m.at).toLocaleString('fr-BE')), el('span', '', String(m.lang || '').toUpperCase()), el('span', '', m.done ? 'Traité' : 'Non traité'));
    a.append(meta, el('p', 'text', m.message));
    if (m.ctx) a.append(el('p', 'ctx', 'Contexte : ' + m.ctx));
    if (m.email) a.append(el('p', 'from', 'Adresse : ' + m.email));
    var acts = el('div', 'acts');
    function button(label, cls, fn) { var b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', fn); acts.append(b); return b; }
    var mark = button(m.done ? 'Remettre à traiter' : 'Traité', 'done-btn', function () {
      mark.disabled = true;
      api('POST', { id: m.id, done: !m.done }).then(function () { m.done = !m.done; status(''); render(); }).catch(function (x) { failed(x); mark.disabled = false; });
    });
    var del = button('Supprimer', 'danger del-btn', function () { del.hidden = true; yes.hidden = no.hidden = false; no.focus(); });
    var yes = button('Confirmer la suppression', 'danger yes-btn', function () {
      yes.disabled = true;
      api('DELETE', { id: m.id }).then(function () { items.splice(items.indexOf(m), 1); total--; status('Message supprimé.'); render(); }).catch(function (x) { failed(x); yes.disabled = false; });
    });
    var no = button('Annuler', 'no-btn', function () { yes.hidden = no.hidden = true; del.hidden = false; del.focus(); });
    yes.hidden = no.hidden = true;
    button('Copier', 'copy-btn', function () {
      navigator.clipboard.writeText(plain(m)).then(function () { status('Message copié.'); }, function () { status('Copie impossible dans ce navigateur.'); });
    });
    var to = mail(m);
    if (to) { var r = el('a', 'act', 'Répondre'); r.href = to; acts.append(r); }
    a.append(acts);
    return a;
  }

  function render() {
    var list = $('list'), s = shown();
    list.textContent = '';
    s.forEach(function (m) { list.append(card(m)); });
    if (!s.length) list.append(el('p', '', 'Aucun message à afficher.'));
    list.append(el('p', 'ctx', items.length + ' message(s) chargé(s) sur ' + total + '.'));
    $('more').hidden = !cursor;
  }

  /* counters of the site (numbers only, set as text) */
  function stats() {
    var mine = session;
    return fetch('api/feedback-admin?stats=1', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (mine !== session || !d || !d.ok) return;
        var f = $('figs'), n = d.downloads || {}; f.textContent = '';
        [['Téléchargements', n.total], ['Aujourd’hui', n.today], ['Android', n.android], ['Mac à puce Apple', n.mac_arm64], ['Mac Intel', n.mac_intel], ['Windows', n.windows], ['Inscrits aux nouvelles', d.subscribers], ['Messages reçus', d.messages]]
          .forEach(function (p) { var w = el('div'); w.append(el('dt', '', p[0]), el('dd', '', String(+p[1] || 0))); f.append(w); });
      }).catch(function () { /* the figures are a bonus: the messages still show */ });
  }

  function load(reset) {
    status('Chargement…');
    return api('GET', null, !reset && cursor ? '?cursor=' + encodeURIComponent(cursor) : '').then(function (d) {
      items = reset ? d.items : items.concat(d.items); cursor = d.cursor; total = d.total;
      status(''); render();
      if (reset) stats();
    });
  }

  function cell(s) { s = String(s == null ? '' : s); if (/^[=+\-@\t\r\n]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }
  function exportCsv() {
    var b = $('csv'); b.disabled = true;
    (function all() { return cursor ? load(false).then(all) : Promise.resolve(); })().then(function () {
      var rows = ['date,type,langue,traite,contexte,adresse,message'].concat(items.map(function (m) {
        return [m.at, m.kind, m.lang, m.done ? 'oui' : 'non', m.ctx, m.email, m.message].map(cell).join(',');
      }));
      var url = URL.createObjectURL(new Blob(['\ufeff' + rows.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' })), a = el('a');
      a.href = url; a.download = 'norohe-messages.csv'; document.body.append(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    }).catch(failed).then(function () { b.disabled = false; });
  }

  function login(e) {
    e.preventDefault();
    var form = $('login'), v = $('token').value.trim(); if (!v) return;
    token = v; last = Date.now(); $('connect').disabled = true;
    load(true).then(function () {
      /* the form goes away after a successful answer: that is when password managers offer to save */
      form.hidden = true; $('box').hidden = false;
      try { if (window.PasswordCredential) navigator.credentials.store(new window.PasswordCredential({ id: $('user').value, password: v })).catch(function () {}); } catch (x) { /* the manager's own detection remains */ }
      setTimeout(function () { if (form.hidden) form.reset(); }, 1500);
    }).catch(function (x) { token = ''; failed(x); $('token').select(); }).then(function () { $('connect').disabled = false; });
  }
  function logout(why) {
    session++; token = ''; items = []; cursor = null; total = 0;
    $('list').textContent = ''; $('figs').textContent = ''; $('login').reset(); $('box').hidden = true; $('login').hidden = false;
    status(typeof why === 'string' ? why : '');
  }
  function idle() { if (token && Date.now() - last > IDLE) { logout('Déconnecté après 30 minutes sans action.'); return true; } return false; }

  $('login').addEventListener('submit', login);
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (t) {
    /* checked first: after a long sleep, the first gesture signs out instead of prolonging */
    document.addEventListener(t, function (e) { if (idle()) { e.preventDefault(); e.stopPropagation(); } else last = Date.now(); }, { capture: true, passive: false });
  });
  setInterval(idle, 15000);
  document.addEventListener('visibilitychange', idle);
  window.addEventListener('pagehide', function () { if (token) logout(); });
  $('state').addEventListener('change', render); $('kind').addEventListener('change', render);
  $('reload').addEventListener('click', function () { load(true).catch(failed); });
  $('more').addEventListener('click', function () { load(false).catch(failed); });
  $('csv').addEventListener('click', exportCsv);
  $('logout').addEventListener('click', function () { logout('Déconnecté.'); });
})();
