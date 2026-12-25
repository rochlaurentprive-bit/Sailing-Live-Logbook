/* Brand page: tap a colour to copy its code. */
(function () {
  var list = document.querySelector('.bsw'), said = document.querySelector('.bsaid');
  if (!list) return;
  list.addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-copy]');
    if (!b) return;
    var code = b.getAttribute('data-copy'), done = function () { said.textContent = list.getAttribute('data-copied') + ' : ' + code; };
    var fallback = function () { var r = document.createRange(); r.selectNodeContents(b.querySelector('code')); var s = getSelection(); s.removeAllRanges(); s.addRange(r); if (document.execCommand('copy')) done(); };
    if (navigator.clipboard) navigator.clipboard.writeText(code).then(done, fallback); else fallback();
  });
})();
