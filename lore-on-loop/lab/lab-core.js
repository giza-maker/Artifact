/* Lore on Loop — Art Lab Core Runtime v2:
   - Inertial Smooth Scroll (Lenis-style lerp synced to GSAP Ticker & ScrollTrigger on pointer:fine)
   - GSAP SplitText Masked Editorial Reveals & Magnetic Button Physics
   - Floating 5-Prototype Switcher Dock (Keys 1-5)
   - Smart Viewport Video Autoplay & 35mm Optical Lens Wipe */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;

  /* 1. Inertial Smooth Scroll (Lenis-grade lerp on desktop mouse wheel, native touch on phone) */
  if (!reduceMotion && finePointer && typeof gsap !== 'undefined') {
    if (typeof ScrollTrigger !== 'undefined') gsap.registerPlugin(ScrollTrigger);
    var targetY = window.scrollY;
    var currentY = window.scrollY;
    var gliding = false;
    var maxScroll = function () {
      return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    };

    window.addEventListener('wheel', function (e) {
      if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (e.target && e.target.closest && e.target.closest('[data-no-wheel-hijack]')) return;
      e.preventDefault();
      var delta = e.deltaMode === 1 ? e.deltaY * 34 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
      if (!gliding) targetY = currentY = window.scrollY;
      targetY = Math.max(0, Math.min(maxScroll(), targetY + delta));
      gliding = true;
    }, { passive: false });

    window.addEventListener('scroll', function () {
      if (!gliding || Math.abs(window.scrollY - currentY) > 6) {
        targetY = currentY = window.scrollY;
      }
    }, { passive: true });

    window.addEventListener('keydown', function () { gliding = false; });

    gsap.ticker.add(function (time, dt) {
      if (!gliding) return;
      var lerp = 1 - Math.pow(0.0012, (dt || 16.6) / 1000);
      currentY += (targetY - currentY) * lerp;
      if (Math.abs(targetY - currentY) < 0.45) {
        currentY = targetY;
        gliding = false;
      }
      window.scrollTo(0, currentY);
      if (typeof ScrollTrigger !== 'undefined') ScrollTrigger.update();
    });
  }

  /* 2. GSAP SplitText Masked Reveals & Magnetic CTA Physics */
  if (!reduceMotion && typeof gsap !== 'undefined') {
    if (typeof ScrollTrigger !== 'undefined') gsap.registerPlugin(ScrollTrigger);
    if (typeof SplitText !== 'undefined') {
      gsap.registerPlugin(SplitText);
      Array.prototype.slice.call(document.querySelectorAll('.editorial-h2, .dissolve-manifesto h2, .lab-finale h2')).forEach(function (el) {
        SplitText.create(el, {
          type: 'lines',
          mask: 'lines',
          linesClass: 'split-line-mask',
          autoSplit: true,
          onSplit: function (self) {
            if (!self.lines.length) return;
            return gsap.from(self.lines, {
              yPercent: 105,
              opacity: 0,
              duration: 1.05,
              stagger: 0.08,
              ease: 'power3.out',
              scrollTrigger: typeof ScrollTrigger !== 'undefined' ? { trigger: el, start: 'top 88%', once: true } : undefined
            });
          }
        });
      });
    }

    if (finePointer) {
      Array.prototype.slice.call(document.querySelectorAll('.gold-pill, .ghost-pill')).forEach(function (btn) {
        var mx = gsap.quickTo(btn, 'x', { duration: 0.42, ease: 'power3.out' });
        var my = gsap.quickTo(btn, 'y', { duration: 0.42, ease: 'power3.out' });
        btn.addEventListener('pointermove', function (e) {
          var r = btn.getBoundingClientRect();
          mx((e.clientX - (r.left + r.width / 2)) * 0.22);
          my((e.clientY - (r.top + r.height / 2)) * 0.28);
        });
        btn.addEventListener('pointerleave', function () { mx(0); my(0); });
      });
    }
  }

  /* 3. Header scroll glass + mobile drawer */
  var hdr = document.querySelector('.lab-header');
  if (hdr) {
    var syncHdr = function () { hdr.classList.toggle('is-scrolled', window.scrollY > 24); };
    window.addEventListener('scroll', syncHdr, { passive: true });
    syncHdr();
  }

  var burger = document.getElementById('labBurger');
  var drawer = document.getElementById('labDrawer');
  if (burger && drawer) {
    var setOpen = function (open) {
      burger.setAttribute('aria-expanded', String(open));
      drawer.hidden = !open;
    };
    burger.addEventListener('click', function () { setOpen(drawer.hidden); });
    drawer.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !drawer.hidden) { setOpen(false); burger.focus(); }
    });
  }

  /* 4. Floating 6-Prototype Switcher Dock (Keys 1-6) */
  var dock = document.getElementById('labDock');
  var minBtn = document.getElementById('labDockMin');
  if (dock && minBtn) {
    minBtn.addEventListener('click', function () {
      var min = dock.classList.toggle('is-minimized');
      minBtn.textContent = min ? 'Lab ▴' : '×';
      minBtn.setAttribute('aria-label', min ? 'Expand prototype switcher' : 'Minimize prototype switcher');
    });
  }
  var ROUTES = {
    '1': '/Artifact/lore-on-loop/lab/',
    '2': '/Artifact/lore-on-loop/lab/spatial/',
    '3': '/Artifact/lore-on-loop/lab/fracture/',
    '4': '/Artifact/lore-on-loop/lab/showreel/',
    '5': '/Artifact/lore-on-loop/lab/webgl/',
    '6': '/Artifact/lore-on-loop/lab/loop/'
  };
  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (ROUTES[e.key] && window.location.pathname !== ROUTES[e.key]) {
      window.location.href = ROUTES[e.key];
    }
  });

  /* 5. Smart Viewport Video Autoplay */
  var clips = Array.prototype.slice.call(document.querySelectorAll('video[data-autoplay-clip]'));
  if (clips.length && !reduceMotion && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var v = entry.target;
        if (entry.isIntersecting) {
          var p = v.play();
          if (p && p.catch) p.catch(function () {});
        } else {
          v.pause();
        }
      });
    }, { threshold: 0.12, rootMargin: '200px 0px' });
    clips.forEach(function (v) { io.observe(v); });
  }

  /* 6. Borderless 35mm Optical Lens Wipe */
  var wipe = document.getElementById('apertureWipe');
  var handle = document.getElementById('apertureHandle');
  var statusEl = document.getElementById('apertureStatus');
  if (wipe && handle) {
    var pct = 50;
    var timer = null;
    var setWipe = function (val, glide) {
      pct = Math.max(3, Math.min(97, Math.round(val)));
      if (timer) { clearTimeout(timer); timer = null; }
      if (glide) {
        wipe.classList.add('is-gliding');
        timer = setTimeout(function () { wipe.classList.remove('is-gliding'); }, 580);
      } else {
        wipe.classList.remove('is-gliding');
      }
      wipe.style.setProperty('--wipe', pct + '%');
      handle.setAttribute('aria-valuenow', String(pct));
    };
    var fromX = function (clientX) {
      var r = wipe.getBoundingClientRect();
      if (r.width > 0) setWipe(((clientX - r.left) / r.width) * 100, false);
    };
    var dragging = false;
    wipe.addEventListener('pointerdown', function (e) {
      dragging = true;
      if (wipe.setPointerCapture) { try { wipe.setPointerCapture(e.pointerId); } catch (err) {} }
      fromX(e.clientX);
    });
    wipe.addEventListener('pointermove', function (e) { if (dragging) fromX(e.clientX); });
    wipe.addEventListener('pointerup', function () { dragging = false; });
    wipe.addEventListener('pointercancel', function () { dragging = false; });
    handle.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); setWipe(pct - 8, false); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); setWipe(pct + 8, false); }
    });

    Array.prototype.slice.call(document.querySelectorAll('[data-lens-action]')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var act = btn.getAttribute('data-lens-action');
        if (act === 'reject') {
          setWipe(3, true);
          if (statusEl) {
            statusEl.innerHTML = '<strong>Take 04 rejected &amp; logged in history.</strong> Locked Master 03 holds the cut untouched.';
          }
        } else if (act === 'split') {
          setWipe(50, true);
          if (statusEl) {
            statusEl.innerHTML = 'Drag the golden optical hairline across the 35mm frame — <strong>agents propose, you hold final cut.</strong>';
          }
        } else if (act === 'promote') {
          setWipe(97, true);
          if (statusEl) {
            statusEl.innerHTML = '<strong>Take 04 promoted.</strong> Previous Master 03 stays safe in version history for instant undo.';
          }
        }
      });
    });
    setWipe(50, false);
  }
})();
