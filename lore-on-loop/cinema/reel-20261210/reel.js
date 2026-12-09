/* Lore on Loop by BLOCKS — hero feature reel controller (Dec 2026).
   Crossfades five slides, plays only the active slide's clip, and reports progress on the tab rail. */
(function () {
  'use strict';

  var root = document.querySelector('[data-reel]');
  if (!root) return;
  var slides = Array.prototype.slice.call(root.querySelectorAll('[data-slide]'));
  var tabs = Array.prototype.slice.call(root.querySelectorAll('[data-tab]'));
  var pauseBtn = root.querySelector('[data-reel-pause]');
  var stage = root.querySelector('.reel-stage');
  var N = slides.length;
  if (N < 2) return;

  var SLIDE_MS = 6200;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cur = 0;
  var startedAt = 0;
  var elapsedBefore = 0;
  var userPaused = reduce;
  var hovering = false;
  var visible = true;
  var raf = 0;

  function playing() { return !userPaused && !hovering && visible; }

  function clipOf(i) { return slides[i].querySelector('video[data-src]'); }

  function loadClip(i) {
    var v = clipOf(i);
    if (!v || reduce) return null;
    if (!v.getAttribute('src')) v.src = v.getAttribute('data-src');
    return v;
  }

  function show(i, fromUser) {
    cur = (i + N) % N;
    slides.forEach(function (s, k) {
      var on = k === cur;
      s.classList.toggle('is-on', on);
      s.setAttribute('aria-hidden', on ? 'false' : 'true');
      var v = clipOf(k);
      if (!v) return;
      if (on) {
        loadClip(k);
        v.currentTime = 0;
        var p = v.play();
        if (p && p.then) p.then(function () { v.classList.add('is-playing'); }).catch(function () {});
      } else {
        v.pause();
        v.classList.remove('is-playing');
      }
    });
    tabs.forEach(function (t, k) {
      t.setAttribute('aria-selected', String(k === cur));
      t.tabIndex = k === cur ? 0 : -1;
      t.style.setProperty('--prog', '0');
    });
    elapsedBefore = 0;
    startedAt = performance.now();
    if (fromUser) loadClip((cur + 1) % N);
  }

  function frame(now) {
    if (playing()) {
      var t = now - startedAt;
      tabs[cur].style.setProperty('--prog', Math.min(t / SLIDE_MS, 1).toFixed(4));
      if (t >= SLIDE_MS) { show(cur + 1, false); }
    } else {
      startedAt = now - elapsedBefore;
    }
    raf = requestAnimationFrame(frame);
  }

  // keep the clock honest while paused: freeze the elapsed time at the moment of pausing
  function freeze() { elapsedBefore = Math.max(0, performance.now() - startedAt); }
  function thaw() { startedAt = performance.now() - elapsedBefore; }

  function setPaused(p) {
    if (p === userPaused) return;
    if (p) freeze(); else thaw();
    userPaused = p;
    if (pauseBtn) {
      pauseBtn.setAttribute('aria-pressed', String(p));
      pauseBtn.textContent = p ? 'Play motion' : 'Pause motion';
    }
    slides.forEach(function (s, k) {
      var v = clipOf(k);
      if (!v || k !== cur) return;
      if (p) v.pause(); else { var pl = v.play(); if (pl && pl.catch) pl.catch(function () {}); }
    });
  }

  tabs.forEach(function (t, k) {
    t.addEventListener('click', function () { show(k, true); });
    t.addEventListener('keydown', function (e) {
      var n = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (k + 1) % N;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (k - 1 + N) % N;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = N - 1;
      if (n === null) return;
      e.preventDefault();
      show(n, true);
      tabs[n].focus();
    });
  });

  if (pauseBtn) {
    pauseBtn.setAttribute('aria-pressed', String(userPaused));
    pauseBtn.textContent = userPaused ? 'Play motion' : 'Pause motion';
    pauseBtn.addEventListener('click', function () { setPaused(!userPaused); });
  }

  if (stage) {
    stage.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { freeze(); hovering = true; } });
    stage.addEventListener('pointerleave', function () { if (hovering) { hovering = false; thaw(); } });
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      var now = entries[0].isIntersecting;
      if (now === visible) return;
      if (!now) freeze(); else thaw();
      visible = now;
      var v = clipOf(cur);
      if (v) { if (now && !userPaused) { var pl = v.play(); if (pl && pl.catch) pl.catch(function () {}); } else v.pause(); }
    }, { threshold: 0.25 }).observe(root);
  }

  // swipe on touch
  var sx = 0;
  var sy = 0;
  if (stage) {
    stage.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    stage.addEventListener('touchend', function (e) {
      var dx = e.changedTouches[0].clientX - sx;
      var dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) show(cur + (dx < 0 ? 1 : -1), true);
    }, { passive: true });
  }

  show(0, false);
  raf = requestAnimationFrame(frame);
})();
