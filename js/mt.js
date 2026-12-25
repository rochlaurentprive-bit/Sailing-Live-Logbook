/* The notice "machine translation, not yet proofread": once closed, it stays closed (per language, in this browser only).
   Runs where it stands, right after the notice, so that a closed one is never painted. */
(function () {
  'use strict';
  var bar = document.querySelector('.mtbar'); if (!bar) return;
  var key = 'norohe.mt.' + document.documentElement.lang;
  function gone() { try { return localStorage.getItem(key) === 'off'; } catch (e) { return false; } }
  if (gone()) { bar.remove(); return; }
  bar.querySelector('button').addEventListener('click', function () { bar.remove(); try { localStorage.setItem(key, 'off'); } catch (e) { /* private mode */ } });
})();
