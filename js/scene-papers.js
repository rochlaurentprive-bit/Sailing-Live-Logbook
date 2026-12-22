/* NOROHE logbook page: documents as cards: they are dealt, scanned, get their expiry colour, then the lock closes. */
(function () {
  'use strict';
  var D = window.NHdepth; if (!D) return;
  (window.NH3d = window.NH3d || {}).papers = function (el) {
    var stage = el.querySelector('.stage3d'), last = '';
    return {
      still: 9,
      draw: function (t) {
        var T = D.REDUCE ? 9 : t % 12, step = T < 0.2 ? 0 : T < 2.4 ? 1 : T < 4.6 ? 2 : T < 6.6 ? 3 : 4, c = 's' + step;
        if (c === last) return;
        if (last) stage.classList.remove(last);
        stage.classList.add(c); last = c;
      }
    };
  };
})();
