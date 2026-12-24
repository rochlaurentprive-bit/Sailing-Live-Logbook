/* Season's greetings: a thin band under the menu and, on the home scene (hero.js), a string of warm lights and some snow.
   Switches itself off on 2 January 2027 (visitor's own date): nothing to remove afterwards. */
(function () {
  'use strict';
  var now = new Date();
  if (now >= new Date(2027, 0, 2)) return;
  window.NHnoel = true;
  var me = document.currentScript;
  try { if (sessionStorage.getItem('norohe.noel') === 'off') return; } catch (e) {}
  var T = {
    en: ['Merry Christmas', 'Happy holidays', 'Fair winds for the year ahead.', 'Close'],
    fr: ['Joyeux Noël', 'Joyeuses fêtes', 'Bon vent pour l’année qui vient.', 'Fermer'],
    nl: ['Vrolijk kerstfeest', 'Fijne feestdagen', 'Behouden vaart in het nieuwe jaar.', 'Sluiten'],
    de: ['Frohe Weihnachten', 'Frohe Festtage', 'Gute Fahrt und guten Wind im neuen Jahr.', 'Schließen'],
    es: ['Feliz Navidad', 'Felices fiestas', 'Buen viento para el año que empieza.', 'Cerrar']
  };
  var t = T[document.documentElement.lang] || T.en;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  var band = el('aside', 'noel'), card = el('div', 'noel-card'), p = el('p'), close = el('button', 'noel-x', '×');
  var hello = el('strong', '', t[now >= new Date(2026, 11, 26) ? 1 : 0]);
  band.setAttribute('aria-label', hello.textContent);
  p.appendChild(hello); p.appendChild(document.createTextNode(' ')); p.appendChild(el('span', '', t[2])); p.appendChild(document.createTextNode(' ')); p.appendChild(el('em', '', 'NOROHE'));
  close.type = 'button'; close.setAttribute('aria-label', t[3]);
  close.addEventListener('click', function () { band.remove(); try { sessionStorage.setItem('norohe.noel', 'off'); } catch (e) {} });
  var deco = el('span', 'noel-lamps'); deco.setAttribute('aria-hidden', 'true');
  for (var i = 0; i < 3; i++) deco.appendChild(el('i'));
  card.appendChild(deco); card.appendChild(p); card.appendChild(close); band.appendChild(card);
  /* written where the script tag stands, before the page is painted below it: nothing moves afterwards */
  me.parentNode.insertBefore(band, me);
})();
