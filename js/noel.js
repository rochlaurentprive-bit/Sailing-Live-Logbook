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
    es: ['Feliz Navidad', 'Felices fiestas', 'Buen viento para el año que empieza.', 'Cerrar'],
    da: ['Glædelig jul', 'God højtid', 'God vind i det nye år.', 'Luk'],
    sv: ['God jul', 'God helg', 'God vind under det nya året.', 'Stäng'],
    nb: ['God jul', 'God høytid', 'God vind i det nye året.', 'Lukk'],
    fi: ['Hyvää joulua', 'Hyviä pyhiä', 'Myötätuulta tulevalle vuodelle.', 'Sulje'],
    it: ['Buon Natale', 'Buone feste', 'Buon vento per l’anno che viene.', 'Chiudi'],
    el: ['Καλά Χριστούγεννα', 'Καλές γιορτές', 'Καλούς ανέμους για τη νέα χρονιά.', 'Κλείσιμο'],
    pt: ['Feliz Natal', 'Boas festas', 'Bons ventos para o ano que vem.', 'Fechar']
  };
  var t = T[document.documentElement.lang] || T.en;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  var band = el('aside', 'noel'), card = el('div', 'noel-card'), p = el('p'), close = el('button', 'noel-x', '×');
  var hello = el('strong', '', t[now >= new Date(2026, 11, 26) ? 1 : 0]);
  band.setAttribute('aria-label', hello.textContent);
  p.appendChild(hello); p.appendChild(document.createTextNode(' ')); p.appendChild(el('span', '', t[2])); p.appendChild(document.createTextNode(' ')); p.appendChild(el('em', '', 'NOROHE'));
  close.type = 'button'; close.setAttribute('aria-label', t[3]);
  close.addEventListener('click', function () { band.remove(); try { sessionStorage.setItem('norohe.noel', 'off'); } catch (e) {} });
  /* the string of lamps along the top edge, as on the boat: swags of a fixed width, the band cuts off the last ones */
  function svg(tag, a) { var e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (var k in a) e.setAttribute(k, a[k]); return e; }
  var deco = el('span', 'noel-string'); deco.setAttribute('aria-hidden', 'true');
  for (var i = 0; i < 11; i++) {
    var s = svg('svg', { width: 90, height: 30, viewBox: '0 0 90 30', focusable: 'false' });
    s.appendChild(svg('path', { d: 'M0 4Q45 22 90 4', fill: 'none', stroke: '#7d93a6', 'stroke-width': 1.2 }));
    [[0, 4], [30, 11.8], [60, 11.8]].forEach(function (b, n) {
      var lamp = svg('g', { 'class': 'l' + ((i * 3 + n) % 4) }), x = b[0], y = b[1] + 4;
      lamp.appendChild(svg('circle', { cx: x, cy: y, r: 9, fill: '#ffb446', opacity: .16 }));
      lamp.appendChild(svg('circle', { cx: x, cy: y, r: 5.6, fill: '#ffbe55', opacity: .34 }));
      lamp.appendChild(svg('circle', { cx: x, cy: y, r: 3.1, fill: '#ffdc8c' }));
      s.appendChild(lamp);
    });
    deco.appendChild(s);
  }
  card.appendChild(deco); card.appendChild(p); card.appendChild(close); band.appendChild(card);
  /* written where the script tag stands, before the page is painted below it: nothing moves afterwards */
  me.parentNode.insertBefore(band, me);
})();
