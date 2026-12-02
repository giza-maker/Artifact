/* Prototype D: Cursor Projector Spotlight + Live 24fps Timecode + Full-Bleed Reel Switcher */
(function () {
  'use strict';

  var hero = document.getElementById('reelHero');
  var tcEl = document.getElementById('tcLive');
  if (!hero) return;

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var layers = Array.prototype.slice.call(hero.querySelectorAll('.reel-layer'));
  var btns = Array.prototype.slice.call(hero.querySelectorAll('[data-reel]'));

  function selectReel(idx) {
    btns.forEach(function (b, i) { b.setAttribute('aria-pressed', String(i === idx)); });
    layers.forEach(function (layer, i) {
      var on = i === idx;
      layer.classList.toggle('is-on', on);
      Array.prototype.slice.call(layer.querySelectorAll('video')).forEach(function (v) {
        if (on && !reduceMotion) {
          var p = v.play();
          if (p && p.catch) p.catch(function () {});
        } else {
          v.pause();
        }
      });
    });
  }

  btns.forEach(function (btn, idx) {
    btn.addEventListener('click', function () { selectReel(idx); });
  });

  /* Cursor-tracking projector spotlight + 3D Volume soundstage tilt */
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch' || reduceMotion) return;
    var r = hero.getBoundingClientRect();
    if (r.bottom < 0) return;
    var nx = (e.clientX - r.left) / r.width;
    var ny = (e.clientY - r.top) / r.height;
    hero.style.setProperty('--spot-x', (nx * 100).toFixed(1) + '%');
    hero.style.setProperty('--spot-y', (ny * 100).toFixed(1) + '%');
    hero.style.setProperty('--stage-ry', ((nx - 0.5) * -5.5).toFixed(2) + 'deg');
    hero.style.setProperty('--stage-rx', ((ny - 0.5) * 3.5).toFixed(2) + 'deg');
  }, { passive: true });

  /* Kinetic SplitText Hero Entrance */
  if (!reduceMotion && typeof gsap !== 'undefined' && typeof SplitText !== 'undefined') {
    var title = document.getElementById('reelTitle');
    if (title) {
      var st = SplitText.create(title, { type: 'lines,words', mask: 'lines', linesClass: 'split-line-mask' });
      gsap.from(st.words, { yPercent: 110, opacity: 0, duration: 1.15, stagger: 0.09, ease: 'power4.out' });
    }
  }

  /* Authentic 24fps Studio Timecode */
  if (tcEl && !reduceMotion) {
    var frames = 0;
    setInterval(function () {
      frames = (frames + 1) % (24 * 60);
      var sec = Math.floor(frames / 24);
      var ff = frames % 24;
      var pad = function (n) { return n < 10 ? '0' + n : String(n); };
      tcEl.textContent = 'TC 01:00:' + pad(sec) + ':' + pad(ff) + ' · 24FPS';
    }, 1000 / 12);
  }

  selectReel(0);
})();
