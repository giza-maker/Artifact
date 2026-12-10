/* Lore on Loop by BLOCKS — synced hero world caption & lazy playback for #workflow clips (Dec 2026). */
(function () {
  'use strict';

  /* 1. Keep the 1-line feature note under the hero synced to whichever genre world is active. */
  var note = document.getElementById('studioWorldNote');
  var worldButtons = Array.prototype.slice.call(document.querySelectorAll('#lore .studio-worlds button[data-world]'));
  var WORLD_NOTES = {
    microdrama: ['Keep the world', 'Come back to the cast, places and props you locked in Canon.'],
    'beta-baby': ['Direct the Shot', 'Start with storyboard panels, pick the frame, make the clip in your own video tool.'],
    anime: ['Hear it before you render', 'Give your script voices and hear how the lines land in a table read.'],
    sitcom: ['Choose what stays', 'Compare new Takes with “In use now” and keep the cut that lands.']
  };

  function syncWorldNote() {
    if (!note || !worldButtons.length) return;
    var active = worldButtons.find(function (b) { return b.getAttribute('aria-pressed') === 'true'; }) || worldButtons[0];
    var id = active && active.getAttribute('data-world');
    var pair = WORLD_NOTES[id];
    if (!pair) return;
    note.innerHTML = '<b>' + pair[0] + '.</b> ' + pair[1];
  }

  if (note && worldButtons.length) {
    syncWorldNote();
    if ('MutationObserver' in window) {
      var mo = new MutationObserver(syncWorldNote);
      worldButtons.forEach(function (b) { mo.observe(b, { attributes: true, attributeFilter: ['aria-pressed'] }); });
    }
    worldButtons.forEach(function (b) {
      b.addEventListener('click', function () { setTimeout(syncWorldNote, 0); });
    });
  }

  /* 2. Lazy poster + viewport playback for every .as-clip inside #workflow (4 cinema loops + Rain City). */
  var clips = Array.prototype.slice.call(document.querySelectorAll('#workflow .as-clip'));
  if (!clips.length) return;

  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var save = !!(navigator.connection && navigator.connection.saveData);
  var still = reduce || save;
  var mPause = document.getElementById('mPause');

  clips.forEach(function (v) {
    var frame = v.closest('.as-frame');
    var btn = frame ? frame.querySelector('.as-clip-toggle') : null;
    var user = false;
    var seen = false;

    function loadPoster() {
      if (v.dataset.poster && !v.poster) v.poster = v.dataset.poster;
    }

    function wanted() {
      return seen && !user && !still && !(mPause && mPause.getAttribute('aria-pressed') === 'true');
    }

    function sync() {
      if (wanted()) {
        loadPoster();
        if (v.preload !== 'auto') v.preload = 'auto';
        var p = v.play();
        if (p && p.catch) p.catch(function () {});
      } else {
        v.pause();
      }
    }

    if (!('IntersectionObserver' in window)) {
      loadPoster();
      return;
    }

    new IntersectionObserver(function (es, obs) {
      if (es.some(function (e) { return e.isIntersecting; })) {
        loadPoster();
        obs.disconnect();
      }
    }, { rootMargin: '700px 0px' }).observe(v);

    if (btn) {
      btn.hidden = still;
      btn.addEventListener('click', function () {
        user = !user;
        btn.setAttribute('aria-pressed', String(user));
        btn.textContent = user ? 'Play' : 'Pause';
        sync();
      });
    }

    if (mPause) {
      mPause.addEventListener('click', function () { setTimeout(sync, 0); });
    }

    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        seen = e.isIntersecting;
        sync();
      });
    }, { threshold: 0.35 }).observe(v);
  });
})();
