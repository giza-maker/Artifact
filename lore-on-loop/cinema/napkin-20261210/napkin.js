/* Lore on Loop by BLOCKS — scroll controller for the "napkin to Episode" ring (Dec 2026).
   Scroll position drives one number, --p (0..1). Everything else is CSS. */
(function () {
  'use strict';

  var root = document.querySelector('[data-napkin]');
  if (!root) return;
  var track = root.querySelector('[data-track]');
  var orbit = root.querySelector('[data-orbit]');
  var cards = Array.prototype.slice.call(root.querySelectorAll('.napkin-card'));
  var dots = Array.prototype.slice.call(root.querySelectorAll('[data-go]'));
  var video = root.querySelector('video[data-src]');
  var strip = Array.prototype.slice.call(root.querySelectorAll('[data-board]'));
  var N = cards.length;
  var STEP_DEG = 360 / N;
  var HOLD = 0.86; /* the last 14% of the scroll holds on the final step before the section releases */
  if (!track || !orbit || N < 2) return;

  root.classList.add('is-live');

  var target = 0;
  var shown = 0;
  var raf = 0;
  var lastStep = -1;
  var videoOn = false;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function measure() {
    var rect = track.getBoundingClientRect();
    var span = track.offsetHeight - window.innerHeight;
    target = span > 0 ? clamp(-rect.top / (span * HOLD), 0, 1) : 0;
  }

  function wake() {
    if (video && !video.getAttribute('src')) video.src = video.getAttribute('data-src');
    return video;
  }

  function paint() {
    root.style.setProperty('--p', shown.toFixed(4));
    var pos = shown * (N - 1);
    var step = clamp(Math.round(pos), 0, N - 1);
    orbit.style.setProperty('--spin', (pos * STEP_DEG).toFixed(2));
    cards.forEach(function (card, i) {
      var d = Math.abs(i - pos);
      var front = clamp(1 - d, 0, 1);
      card.style.setProperty('--front', front.toFixed(3));
      card.style.setProperty('--vis', (0.16 + 0.84 * clamp(1.5 - d * 0.55, 0, 1)).toFixed(3));
      card.style.setProperty('--lit', (0.42 + 0.58 * front).toFixed(3));
      card.classList.toggle('is-front', i === step);
    });
    if (step !== lastStep) {
      lastStep = step;
      root.setAttribute('data-step', String(step));
      dots.forEach(function (b, i) {
        if (i === step) b.setAttribute('aria-current', 'step');
        else b.removeAttribute('aria-current');
      });
      var onVideo = step === N - 1;
      if (video && onVideo !== videoOn) {
        videoOn = onVideo;
        if (onVideo) {
          wake();
          var play = video.play();
          if (play && play.catch) play.catch(function () {});
        } else {
          video.pause();
        }
      }
    }
    if (strip.length) {
      var board = clamp(Math.floor((pos - (N - 1) + 1) * strip.length), 0, strip.length - 1);
      strip.forEach(function (img, i) { img.classList.toggle('on', i === board); });
    }
  }

  function tick() {
    shown += (target - shown) * 0.14;
    if (Math.abs(target - shown) < 0.0004) shown = target;
    paint();
    raf = shown === target ? 0 : requestAnimationFrame(tick);
  }

  function onScroll() {
    measure();
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function goTo(i) {
    var top = track.getBoundingClientRect().top + window.scrollY;
    var span = track.offsetHeight - window.innerHeight;
    var y = top + span * HOLD * (i / (N - 1));
    window.scrollTo({ top: y, behavior: 'smooth' });
  }

  dots.forEach(function (b, i) {
    b.addEventListener('click', function () { goTo(i); });
  });

  root.addEventListener('keydown', function (e) {
    if (!e.target.closest('[data-go]')) return;
    var cur = clamp(lastStep, 0, N - 1);
    var next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = Math.min(N - 1, cur + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = Math.max(0, cur - 1);
    if (next === null) return;
    e.preventDefault();
    dots[next].focus();
    goTo(next);
  });

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  measure();
  shown = target;
  paint();
})();
