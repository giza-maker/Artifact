(function () {
  'use strict';
  var dock = document.getElementById('gmReviewDock');
  var minBtn = document.getElementById('gmDockMin');
  if (!dock) return;

  var p = window.location.pathname;
  if (!p.endsWith('/')) p += '/';
  var activeEl = null;
  Array.prototype.slice.call(dock.querySelectorAll('[data-gm-route]')).forEach(function (a) {
    if (a.getAttribute('data-gm-route') === p) {
      a.setAttribute('aria-current', 'page');
      activeEl = a;
    }
  });
  if (activeEl && activeEl.scrollIntoView) {
    try { activeEl.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) {}
  }

  if (minBtn) {
    minBtn.addEventListener('click', function () {
      var min = dock.classList.toggle('is-min');
      minBtn.textContent = min ? 'Switch ▴' : '×';
      minBtn.setAttribute('aria-label', min ? 'Expand review switcher' : 'Minimize review switcher');
    });
  }
})();
