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
  if (activeEl) {
    try { dock.scrollLeft = Math.max(0, activeEl.offsetLeft - (dock.clientWidth - activeEl.offsetWidth) / 2); } catch (e) {}
  }

  function applyMin(min) {
    dock.classList.toggle('is-min', min);
    if (minBtn) {
      minBtn.textContent = min ? 'Switch ▴' : '×';
      minBtn.setAttribute('aria-label', min ? 'Expand review switcher' : 'Minimize review switcher');
    }
  }

  // On /prod/ (sticky full-viewport 3D scroll story), start minimized so the dock never covers chapter sheets or footer
  if (p.toLowerCase().indexOf('/artifact/lore-on-loop/prod') === 0) applyMin(true);

  if (minBtn) {
    minBtn.addEventListener('click', function () {
      applyMin(!dock.classList.contains('is-min'));
    });
  }
})();
