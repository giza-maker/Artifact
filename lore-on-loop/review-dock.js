
(function () {
  var dock = document.getElementById('gmReviewDock');
  var btn = document.getElementById('gmDockMin');
  if (!dock || !btn) return;
  var path = location.pathname.replace(/index\.html$/, '');
  dock.querySelectorAll('a[data-gm-route]').forEach(function (a) {
    if (path === a.getAttribute('data-gm-route')) a.classList.add('is-active');
  });
  function sync() {
    var min = dock.classList.contains('is-min');
    btn.textContent = min ? 'Switch ▴' : '×';
  }
  btn.addEventListener('click', function () {
    dock.classList.toggle('is-min');
    sync();
  });
  sync();
})();
