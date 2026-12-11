/* BLOCKS home: "How a show gets made". One pinned stage that builds itself (desktop),
   the same story stacked (phone, reduced motion, no JavaScript). */
(function () {
  'use strict';
  if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined' || typeof SplitText === 'undefined') { document.documentElement.classList.add('nojs-fallback'); return; }
  document.documentElement.classList.add('js');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  gsap.registerPlugin(ScrollTrigger, SplitText);
  ScrollTrigger.config({ ignoreMobileResize: true });

  var stageMode = matchMedia('(min-width:900px) and (prefers-reduced-motion:no-preference) and (scripting:enabled)').matches;
  var reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  var motionPaused = false;
  var resumeId = null;
  try { resumeId = sessionStorage.getItem('blocks-resume'); if (resumeId) sessionStorage.removeItem('blocks-resume'); } catch (e) {}
  var frame = $('#frame');
  var U = function () { return frame && frame.clientWidth ? frame.clientWidth / 100 : 12; };      // pixels in 1u
  var u = function (n) { return function () { return n * U(); }; };                                // function-based value

  /* ------------------------------------------------------------------ chapters and rail */
  var NAMES = ['', 'Idea', 'Characters', 'Worlds', 'Together', 'Episode'];
  var COUNTS = ['Scroll to begin', 'Example · <b>two sketches</b>', 'Example · <b>six characters</b>', 'Example · <b>three worlds</b>', 'Example · <b>three places with the cast</b>', 'Example · <b>six shots</b>', 'Example · <b>one episode so far</b>'];
  // The story's retired Beyond chapter leaves the protected header markup intact.
  $$('#stepSeg .s6, #track .tb6').forEach(function (el) { el.hidden = true; });
  var steps = $$('#stepSeg button').filter(function (el) { return !el.hidden; });
  var countEl = $('#count');
  var pip = $('#pip');
  var track = $('#track');
  var currentChapter = -1, lastChap = 1;

  function blockX(i) {                                   // centre of chapter block i (1..6) inside the track
    var b = $('.tb' + i, track); if (!b || !track) return 0;
    var tb = track.getBoundingClientRect(), bb = b.getBoundingClientRect();
    return bb.left - tb.left + bb.width / 2;
  }
  function placePip(i, animate) {
    if (!pip || !track || !track.offsetParent) return;
    var x = blockX(Math.max(1, i)) - pip.offsetWidth / 2;
    var from = gsap.getProperty(pip, 'x');
    if (!animate || reduce) { gsap.killTweensOf(pip); gsap.set(pip, { x: x, y: 0 }); return; }
    var dir = x >= from ? 1 : -1;
    gsap.killTweensOf(pip);
    gsap.set(pip, { scaleX: dir });
    gsap.to(pip, { x: x, duration: 0.85, ease: 'power2.inOut' });
    gsap.timeline().to(pip, { y: -16, duration: 0.42, ease: 'power2.out' }).to(pip, { y: 0, duration: 0.43, ease: 'bounce.out' });
  }
  function setChapter(i) {
    if (i === currentChapter) return;
    var prev = currentChapter; currentChapter = i;
    steps.forEach(function (b, k) { b.setAttribute('aria-pressed', String(k + 1 === i)); });
    if (countEl) countEl.innerHTML = COUNTS[i] || '';
    $$('.tint').forEach(function (t, k) { gsap.to(t, { opacity: k === i ? 1 : 0, duration: 1.1, ease: 'power2.out', overwrite: 'auto' }); });
    if (i >= 1) { lastChap = i; placePip(i, prev >= 0); }
    else if (pip) placePip(1, false);
  }

  /* ------------------------------------------------------------------ progressive image loading */
  var loadingEl = $('#loading'), loadingText = $('#loadingText');
  var GROUPS = {
    characters: { sel: '#lineup img', label: 'the characters' },
    worlds: { sel: '#w1 img, #w2 img, #w3 img, #props img', label: 'the worlds' },
    together: { sel: '#t1 img, #t2 img, #t3 img, .fly img', label: 'the scenes' },
    episode: { sel: '#b1 img, #b2 img, #b3 img, #b4 .pencil, #b5 img, #b6 img', label: 'the storyboard' },
    shot: { sel: '#b4 .key', label: 'the shot', video: true }
  };
  function prime(name) {
    var g = GROUPS[name]; if (!g || g.done) return;
    g.done = true;
    $$(g.sel).forEach(function (img) { if (img.dataset.src) { img.addEventListener('load', pillSoon); img.addEventListener('error', pillSoon); img.src = img.dataset.src; } });
    if (g.video) {
      var v = $('#shotVideo'), s = $('source', v);
      if (s && s.dataset.src) { s.src = s.dataset.src; v.preload = 'auto'; v.load(); }
    }
  }
  var pillTimer;
  function pillSoon() { clearTimeout(pillTimer); pillTimer = setTimeout(function () { if (tl) onTimeNow(); }, 120); }
  function onTimeNow() { if (window.__onTime) window.__onTime(tl.time()); }
  function pendingLabel(name) {
    var g = GROUPS[name]; if (!g || !g.done) return null;
    var waiting = $$(g.sel).some(function (img) { return img.src && !img.complete; });
    return waiting ? g.label : null;
  }

  /* ------------------------------------------------------------------ header and footer links (both modes) */
  function goTo(id) {
    var t = $(id === '#workspace-demo' ? '#story' : id); if (!t) return;
    smoothStop();
    if (id === '#production-proof') t.scrollIntoView({ block: 'start', behavior: 'instant' });
    else window.scrollTo({ top: t.getBoundingClientRect().top + scrollY, behavior: reduce ? 'auto' : 'smooth' });
    if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1');
    try { t.focus({ preventScroll: true }); history.replaceState(null, '', id); } catch (e) {}
  }
  var workspaceLink = $('#workspaceJump');
  if (workspaceLink) workspaceLink.setAttribute('href', '#story');
  $$('.nav a, #workspaceJump, .studio-more a[href="#production-proof"], .foot a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) { var h = a.getAttribute('href'); if (!h || h.charAt(0) !== '#' || !$(h === '#workspace-demo' ? '#story' : h)) return; e.preventDefault(); goTo(h); });
  });
  var reelLink = $('#production-proof .proof-play'), reelTemplate = $('#production-proof-player');
  if (reelLink && reelTemplate) reelLink.addEventListener('click', function (event) {
    if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    var player = reelTemplate.content.firstElementChild.cloneNode(true);
    if (!player.canPlayType('video/mp4')) return;
    event.preventDefault();
    reelLink.replaceWith(player);
    player.focus({ preventScroll: true });
    var playback = player.play();
    if (playback) playback.catch(function () { /* Native controls remain available. */ });
  });

  /* ------------------------------------------------------------------ the pinned stage */
  var tl, st, total = 70.6;
  var LABELS = { idea: 0, chars: 10, worlds: 20, together: 34, episode: 44 };
  var JUMP = [0, 6.8, 18.8, 33.2, 43.8, 53.6];
  function chapterAt(t) {
    if (t < LABELS.idea) return 0;
    if (t < LABELS.chars) return 1;
    if (t < LABELS.worlds) return 2;
    if (t < LABELS.together) return 3;
    if (t < LABELS.episode) return 4;
    return 5;
  }

  function setU() {                                      // exact stage unit: no scrollbar, real header height
    var st0 = $('#stage'), ch = $('#chrome'); if (!st0 || !ch) return;
    var w = document.documentElement.clientWidth, hdr = ch.offsetHeight;
    var uu = Math.min(w / 100, (document.documentElement.clientHeight - hdr) / 56.25);
    st0.style.setProperty('--hdr', hdr + 'px');
    st0.style.setProperty('--u', uu + 'px');
    st0.style.setProperty('--ftop', (hdr + Math.max(0, (document.documentElement.clientHeight - hdr - uu * 56.25) / 2)) + 'px');
  }
  var smoothStop = function () {};
  function smoothWheel() {
    var target = scrollY, cur = scrollY, active = false;
    smoothStop = function () { active = false; target = cur = scrollY; };
    addEventListener('keydown', function () { smoothStop(); });
    var maxY = function () { return document.documentElement.scrollHeight - document.documentElement.clientHeight; };
    if (!matchMedia('(pointer:fine)').matches) return;
    addEventListener('wheel', function (e) {
      if (e.ctrlKey || e.defaultPrevented || (e.target.closest && e.target.closest('.strip')) || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      var d = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
      if (!active) { target = cur = scrollY; }
      target = Math.max(0, Math.min(maxY(), target + d)); active = true;
    }, { passive: false });
    addEventListener('scroll', function () { if (!active || Math.abs(scrollY - cur) > 3) { target = cur = scrollY; active = false; } });
    gsap.ticker.add(function (time, dt) {
      if (!active) return;
      var k = 1 - Math.pow(0.002, dt / 1000);
      cur += (target - cur) * k;
      if (Math.abs(target - cur) < 0.5) { cur = target; active = false; }
      window.scrollTo(0, cur);
    });
  }
  function buildStage() {
    smoothWheel();
    var sketchesDone = false;
    function loadSketches() { if (sketchesDone) return; sketchesDone = true; $$('#cardCast img, #cardCourt img').forEach(function (im) { im.src = im.dataset.src; }); }
    ScrollTrigger.create({ trigger: '#story', start: 'top bottom-=60', once: true, onEnter: loadSketches });
    setU(); ScrollTrigger.addEventListener('refreshInit', setU);
    var v = $('#shotVideo');
    var typeSplit = SplitText.create('#typeLine', { type: 'words,chars' });
    gsap.set(typeSplit.chars, { opacity: 0.12 });

    /* --- draw the idea sketches as the story enters --- */
    var intro = gsap.timeline({ paused: true });
    [['#cardCast', 0.7], ['#cardCourt', 1.5]].forEach(function (c) {
      var card = $(c[0]), pencil = $('.pencil', card);
      gsap.set(card, { opacity: 1, clipPath: 'inset(0 100% 0 0)' });
      intro.to(card, { clipPath: 'inset(0 0% 0 0)', duration: 1.7, ease: 'power2.inOut' }, c[1]);
      intro.fromTo(pencil, { x: 0, y: u(0.2), rotation: -34, opacity: 1 }, { x: function () { return card.clientWidth - pencil.clientWidth * 0.1; }, duration: 1.7, ease: 'power2.inOut' }, c[1])
        .to(pencil, { y: u(1.2), duration: 0.24, repeat: 6, yoyo: true, ease: 'sine.inOut' }, c[1])
        .to(pencil, { opacity: 0, duration: 0.3 }, c[1] + 1.7);
    });

    ScrollTrigger.create({ trigger: '#story', start: 'top 78%', once: true, onEnter: function () { intro.play(); } });

    /* --- the master timeline, scrubbed by the scroll --- */
    tl = gsap.timeline({ defaults: { ease: 'none' } });
    var all = ['#ch1', '#ch2', '#ch3', '#ch4', '#ch5', '#lineup', '#tags', '#w1', '#w2', '#w3', '#t1', '#t2', '#t3', '#props', '#fly1', '#fly2', '#fly3', '#shelf', '#clap', '#b1', '#b2', '#b3', '#b4', '#b5', '#b6', '#shotHint', '#endcard'];
    tl.set(all, { autoAlpha: 0 }, 0);

    /* ===== 1 IDEA: the sketches move to the right, the idea types itself ===== */
    tl.addLabel('idea', LABELS.idea)
      .to('#cardCast', { x: u(45.5), y: u(-22.9), scale: 1.29, rotation: -2, duration: 5, ease: 'sine.inOut' }, 'idea')
      .to('#cardCourt', { x: u(7), y: u(-0.8), scale: 0.84, rotation: 3, duration: 5, ease: 'sine.inOut' }, 'idea')
      .fromTo('#ch1', { autoAlpha: 0, y: u(2) }, { autoAlpha: 1, y: 0, duration: 2, ease: 'power3.out' }, 'idea')
      .to(typeSplit.chars, { opacity: 1, duration: 0.1, stagger: 0.058, ease: 'none' }, 'idea+=0.5');

    /* ===== 2 CHARACTERS: the sketch turns over and the cast is painted in ===== */
    tl.addLabel('chars', LABELS.chars)
      .to('#ch1', { autoAlpha: 0, y: u(-2), duration: 1.4 }, 'chars')
      .fromTo('#ch2', { autoAlpha: 0, y: u(2) }, { autoAlpha: 1, y: 0, duration: 1.8, ease: 'power3.out' }, 'chars+=1')
      .to('#cardCast', { rotationY: 90, transformPerspective: 1400, autoAlpha: 0, duration: 2, ease: 'power2.in' }, 'chars')
      .to('#cardCourt', { x: u(-61), y: u(2.6), scale: 0.5, rotation: -3, duration: 3, ease: 'sine.inOut' }, 'chars')
      .fromTo('#lineup img', { autoAlpha: 0, y: u(5), scale: 0.86, transformOrigin: '50% 100%' }, { autoAlpha: 1, y: 0, scale: 1, duration: 1.5, ease: 'back.out(1.3)', stagger: 1.05 }, 'chars+=2')
      .set('#lineup', { autoAlpha: 1 }, 'chars+=2')
      .fromTo('#tags span', { autoAlpha: 0, y: u(1.2) }, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 1.05 }, 'chars+=3')
      .set('#tags', { autoAlpha: 1 }, 'chars+=3');

    /* ===== 3 WORLDS: the courtyard sketch is painted in, then two more worlds join ===== */
    tl.addLabel('worlds', LABELS.worlds)
      .to('#ch2', { autoAlpha: 0, y: u(-2), duration: 1.2 }, 'worlds')
      .fromTo('#ch3', { autoAlpha: 0, y: u(2) }, { autoAlpha: 1, y: 0, duration: 1.8, ease: 'power3.out' }, 'worlds+=0.8')
      .to('#tags', { autoAlpha: 0, duration: 0.8 }, 'worlds')
      .to('#lineup', { x: u(-54.9), y: u(21.6), scale: 0.36, duration: 3.2, ease: 'sine.inOut' }, 'worlds')
      .to('#shelf', { autoAlpha: 1, duration: 1 }, 'worlds+=2.6')
      .to('#cardCourt', { x: u(-19), y: u(-6.9), scale: 1.62, rotation: 0, duration: 3, ease: 'sine.inOut' }, 'worlds+=0.4')
      .set('#w1', { x: u(36.5), y: u(7.3), scale: 2.1, clipPath: 'inset(0 100% 0 0)' }, 0)
      .set('#w1', { autoAlpha: 1 }, 'worlds+=3.2')
      .to('#w1', { clipPath: 'inset(0 0% 0 0)', duration: 3, ease: 'power2.inOut' }, 'worlds+=3.2')
      .to('#cardCourt', { autoAlpha: 0, duration: 1 }, 'worlds+=6.4')
      .to('#w1', { x: 0, y: 0, scale: 1, duration: 3, ease: 'sine.inOut' }, 'worlds+=7.6')
      .set(['#w2', '#w3'], { x: u(60), rotationY: -38, transformPerspective: 1500, transformOrigin: '0% 50%' }, 0)
      .to('#w2', { autoAlpha: 1, x: 0, rotationY: 0, duration: 2.6, ease: 'power3.out' }, 'worlds+=8.4')
      .to('#w3', { autoAlpha: 1, x: 0, rotationY: 0, duration: 2.6, ease: 'power3.out' }, 'worlds+=9.2')
      .fromTo('#props', { autoAlpha: 0, y: u(3), rotation: -9, scale: 0.8 }, { autoAlpha: 1, y: 0, rotation: 3, scale: 1, duration: 1.6, ease: 'back.out(1.3)' }, 'worlds+=11.2');

    /* ===== 4 TOGETHER: the cast flies from its shelf into each world ===== */
    tl.addLabel('together', LABELS.together)
      .to('#ch3', { autoAlpha: 0, y: u(-2), duration: 1.2 }, 'together')
      .fromTo('#ch4', { autoAlpha: 0, y: u(2) }, { autoAlpha: 1, y: 0, duration: 1.8, ease: 'power3.out' }, 'together+=0.8');
    [1, 2, 3].forEach(function (k, n) {
      var cx = [19.5, 51, 82.5][n], cy = 30.2, base = 1.6 + n * 2.6, T = function (o) { return 'together+=' + (base + o); };
      var fly = '#fly' + k;
      tl.set(fly, { x: u(13.1 - 28), y: u(49.4 - 14.8), scale: 0.36, autoAlpha: 0 }, 0)
        .set(fly, { autoAlpha: 1 }, T(0))
        .to(fly, { x: u(cx - 28), duration: 1.7, ease: 'power1.inOut' }, T(0))
        .to(fly, { y: u(Math.min(cy, 49.4) - 14.8 - 9), duration: 0.85, ease: 'power2.out' }, T(0))
        .to(fly, { y: u(cy - 14.8), duration: 0.85, ease: 'power2.in' }, T(0.85))
        .to(fly, { scale: 0.3, duration: 1.7, ease: 'none' }, T(0))
        .to('#t' + k, { autoAlpha: 1, clipPath: 'circle(82% at 50% 50%)', duration: 1.5, ease: 'power3.out' }, T(1.55))
        .to(fly, { autoAlpha: 0, scale: 0.5, duration: 0.6 }, T(1.7));
    });

    /* ===== 5 EPISODE: clapper, storyboard, zoom into one frame, the shot ===== */
    tl.addLabel('episode', LABELS.episode)
      .to(['#w1', '#w2', '#w3', '#t1', '#t2', '#t3', '#props'], { autoAlpha: 0, y: u(-6), scale: 0.92, duration: 2.4, ease: 'power2.in', stagger: 0.12 }, 'episode')
      .to('#ch4', { autoAlpha: 0, y: u(-2), duration: 1.2 }, 'episode')
      .to('#lineup, #shelf', { opacity: 0.35, duration: 1.5 }, 'episode')
      .fromTo('#ch5', { autoAlpha: 0, y: u(2) }, { autoAlpha: 1, y: 0, duration: 1.8, ease: 'power3.out' }, 'episode+=1.4')
      .set('#clap .top', { rotation: -30, transformOrigin: '0% 100%' }, 0)
      .fromTo('#clap', { autoAlpha: 0, y: u(6), scale: 0.8, rotation: -5 }, { autoAlpha: 1, y: 0, scale: 1, rotation: 0, duration: 1.2, ease: 'power3.out' }, 'episode+=2.4')
      .to('#clap .top', { rotation: 0, duration: 0.22, ease: 'power4.in' }, 'episode+=3.7')
      .to('#clap', { scale: 1.06, duration: 0.1, yoyo: true, repeat: 1, ease: 'power1.out' }, 'episode+=3.9')
      .to('#clap', { autoAlpha: 0, y: u(-1), duration: 0.8 }, 'episode+=8');
    var cxs = [19.5, 51, 82.5, 19.5, 51, 82.5], cys = [28.15, 28.15, 28.15, 46.65, 46.65, 46.65], rot = [-9, 7, -6, 8, -7, 10];
    ['#b1', '#b2', '#b3', '#b4', '#b5', '#b6'].forEach(function (id, i) {
      tl.set(id, { x: u(50 - cxs[i]), y: u(27.5 - cys[i]), scale: 0.22, rotation: rot[i], autoAlpha: 0 }, 0)
        .to(id, { autoAlpha: 1, x: 0, y: 0, scale: 1, rotation: 0, duration: 1.9, ease: 'power3.out' }, 'episode+=' + (4.6 + i * 0.55));
    });
    /* the zoom: panel 4 takes the whole stage and the pencil turns into the finished frame */
    tl.addLabel('zoom', 'episode+=10.2')
      .to('#ch5', { autoAlpha: 0, y: u(-2), duration: 1.2 }, 'zoom')
      .to('#lineup, #shelf', { autoAlpha: 0, duration: 1 }, 'zoom')
      .to(['#b1', '#b2', '#b3', '#b5', '#b6'], { autoAlpha: 0, scale: 0.88, duration: 1.8, ease: 'power2.in', stagger: 0.1 }, 'zoom')
      .to('#b4 .cap', { autoAlpha: 0, duration: 0.5 }, 'zoom')
      .to('#b4', { x: u(30.5), y: u(-18.525), scale: 3.448, duration: 5, ease: 'sine.inOut', zIndex: 20 }, 'zoom+=0.5')
      .to('#b4 .key', { opacity: 1, duration: 2.6, ease: 'power1.inOut' }, 'zoom+=3')
      .to('.bars i', { scaleY: 1, duration: 1.5, ease: 'sine.inOut' }, 'zoom+=4.6')
      .fromTo('#shotHint', { autoAlpha: 0, y: u(1.5) }, { autoAlpha: 1, y: 0, duration: 1.2, ease: 'power2.out' }, 'zoom+=6')
      .set('#b4 video', { opacity: 1 }, 'zoom+=7')
      .addLabel('shot', 'zoom+=7')
      .to('#shotHint', { autoAlpha: 0, duration: 0.8 }, 'shot+=2.6')
      .fromTo('#endcard', { autoAlpha: 0, y: u(1.5) }, { autoAlpha: 1, y: 0, duration: 1.4, ease: 'power2.out' }, 'shot+=3.4')
      .to({}, { duration: 5.2 }, 'shot+=4.2');

    total = tl.duration();

    /* The browser holds the stage (position: sticky inside #stageWrap, whose height is the pin length), so it never lags or shifts the page. Browsers without overflow: clip, or an older cached story.css that does not make the stage sticky, keep the ScrollTrigger pin. */
    var sticky = !!(window.CSS && CSS.supports && CSS.supports('overflow', 'clip')) && getComputedStyle(document.getElementById('stage')).position === 'sticky', wrap = document.getElementById('stageWrap');
    st = ScrollTrigger.create({
      animation: tl, trigger: sticky ? wrap : '#stage', start: 'top top',
      end: function () { var len = Math.round(total * 0.11 * innerHeight); if (sticky) wrap.style.height = (innerHeight + len) + 'px'; return '+=' + len; },
      pin: !sticky, scrub: 0.9, anticipatePin: 1, invalidateOnRefresh: true,
      onRefresh: function () { onTime(tl.time()); }
    });
    tl.eventCallback('onUpdate', function () { onTime(tl.time()); });
    var bar = $('#progressBar');
    window.__onTime = onTime;
    function onTime(t) {
      var ci = chapterAt(t);
      if (currentChapter >= -1) setChapter(ci);
      if (bar) gsap.set(bar, { scaleX: Math.min(1, t / total) });
      // load what is coming
      if (t > LABELS.chars - 5) prime('characters');
      if (t > LABELS.worlds - 5) prime('worlds');
      if (t > LABELS.together - 5) prime('together');
      if (t > LABELS.episode - 5) prime('episode');
      if (t > LABELS.episode + 6) prime('shot');
      // the shot starts when its beat begins, plays to the end whatever the scroll speed, and goes on living in the Episode 1 card
      if (v) {
        v.loop = true;
        if (motionPaused || scrollY < st.start || scrollY > st.end) {
          if (!v.paused) v.pause();
        } else if (t > tl.labels.shot + 0.2) {
          if (!v.dataset.started) { v.dataset.started = '1'; try { v.currentTime = 0; } catch (e) {} var p = v.play(); if (p && p.catch) p.catch(function () {}); }
          else if (v.paused && !v.ended) { var q = v.play(); if (q && q.catch) q.catch(function () {}); }
        } else if (t <= tl.labels.shot && v.dataset.started) {
          v.dataset.started = ''; v.pause(); try { v.currentTime = 0; } catch (e) {}
        }
      }
      // loader pill: name what is still arriving
      var names = ['characters', 'worlds', 'together', 'episode', 'shot'], pend = null;
      for (var i = 0; i < names.length; i++) { var l = pendingLabel(names[i]); if (l && t > (LABELS[['chars', 'worlds', 'together', 'episode', 'episode'][i]] || 0) - 1) { pend = l; break; } }
      loadingEl.classList.toggle('on', !!pend);
      if (pend) loadingText.textContent = 'Loading ' + pend;
    }

    // rail buttons jump to the finished view of each state
    steps.forEach(function (b) {
      b.addEventListener('click', function () {
        var t = JUMP[+b.dataset.i];
        var top = st.start + (t / total) * (st.end - st.start);
        smoothStop(); window.scrollTo({ top: top, behavior: 'smooth' });
      });
    });
    $('.brand').addEventListener('click', function (e) { e.preventDefault(); smoothStop(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    ScrollTrigger.refresh();
  }

  /* ------------------------------------------------------------------ phone / reduced motion / no JS */
  function buildStacked() {
    var secs = $$('.fb');
    secs.forEach(function (sec, idx) {
      if (!reduce) {
        gsap.from(sec.children, { y: 26, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.08, scrollTrigger: { trigger: sec, start: 'top 82%', once: true } });
      }
      ScrollTrigger.create({ trigger: sec, start: 'top 55%', end: 'bottom 55%', onToggle: function (s) { if (s.isActive) setChapter(+sec.id.replace('fb', '')); } });
    });
    steps.forEach(function (b) {
      b.addEventListener('click', function () {
        var t = $('#fb' + b.dataset.i); if (!t) return;
        window.scrollTo({ top: t.getBoundingClientRect().top + scrollY - 120, behavior: reduce ? 'auto' : 'smooth' });
      });
    });
    var v = $('#fbVideo');
    if (v) v.poster = '/story/art/key-frame-480.webp';
    if (v && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.intersectionRatio >= 0.5 && !reduce && !motionPaused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); }); }, { threshold: 0.5 }).observe(v);
    }
    $('.brand').addEventListener('click', function (e) { e.preventDefault(); window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });
  }

  /* ------------------------------------------------------------------ after the story (both modes) */
  /* ---- small helpers for the sections after the story ---- */
  var canHover = matchMedia('(hover:hover)').matches;
  function tilt(el) {
    if (!canHover || reduce) return;
    var rx = gsap.quickTo(el, 'rotationX', { duration: 0.45, ease: 'power3' }), ry = gsap.quickTo(el, 'rotationY', { duration: 0.45, ease: 'power3' });
    gsap.set(el, { transformPerspective: 900 });
    el.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(); ry(((e.clientX - r.left) / r.width - 0.5) * 12); rx(-((e.clientY - r.top) / r.height - 0.5) * 12); });
    el.addEventListener('pointerleave', function () { rx(0); ry(0); });
  }
  function magnet(el) {
    if (!canHover || reduce) return;
    var mx = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' }), my = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' });
    el.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(); mx((e.clientX - (r.left + r.width / 2)) * 0.25); my((e.clientY - (r.top + r.height / 2)) * 0.35); });
    el.addEventListener('pointerleave', function () { mx(0); my(0); });
  }
  function splitHeads(sel, trigFn) {
    $$(sel).forEach(function (h) {
      SplitText.create(h, { type: 'lines', mask: 'lines', autoSplit: true, onSplit: function (self) {
        if (!self.lines.length) return;
        return gsap.from(self.lines, { yPercent: 108, duration: 1.1, ease: 'power3.out', stagger: 0.09, scrollTrigger: trigFn(h) });
      } });
    });
  }

  /* ---- retained review and story controls ---- */
  // The retained story control is independent of the deleted mission animation.
  function bindAmbientPause() {
    var pauseBtn = $('#mPause');
    if (!pauseBtn) return;
    pauseBtn.addEventListener('click', function () {
      motionPaused = !motionPaused;
      pauseBtn.setAttribute('aria-pressed', String(motionPaused));
      document.documentElement.classList.toggle('motion-paused', motionPaused);
      pauseBtn.textContent = motionPaused ? 'Play ambient motion' : 'Pause ambient motion';
      if (motionPaused) $$('#story video').forEach(function (video) { video.pause(); });
    });
    // Pause an active clip when leaving the retained story, even at a settled timeline.
    ScrollTrigger.create({ trigger: '#story', start: 'top bottom', end: 'bottom top', onLeave: function () { $$('#story video').forEach(function (video) { video.pause(); }); }, onLeaveBack: function () { $$('#story video').forEach(function (video) { video.pause(); }); } });
  }

  function buildAfter() {

    if (!reduce) {
      splitHeads('.review-block h2, .series-proof h2, .finale h2', function (h) { return { trigger: h, start: 'top 86%', once: true }; });
      $$('.btn').forEach(magnet);
    }
    // An illustrated selection example: every choice remains the person's judgment.
    var picks = $$('.pick'), verdict = $('#verdict');
    picks.forEach(function (p, index) {
      p.disabled = false;
      tilt(p);
      p.addEventListener('click', function () {
        picks.forEach(function (other) { other.setAttribute('aria-pressed', String(other === p)); });
        verdict.textContent = 'Attempt ' + (index + 1) + ' selected for this example. In Lore on Loop, you decide what fits your direction.';
      });
    });
    // curtain call and a light that follows the cursor
    var fin = $('#finale');
    if (fin && !reduce) {
      $$('.curtain').forEach(function (c) { c.style.display = 'block'; });
      gsap.to('#curtainL', { xPercent: -102, ease: 'power2.inOut', scrollTrigger: { trigger: fin, start: 'top 75%', end: 'top 15%', scrub: 0.8 } });
      gsap.to('#curtainR', { xPercent: 102, ease: 'power2.inOut', scrollTrigger: { trigger: fin, start: 'top 75%', end: 'top 15%', scrub: 0.8 } });
      if (canHover) fin.addEventListener('pointermove', function (e) { var r = fin.getBoundingClientRect(); fin.style.setProperty('--mx', (e.clientX - r.left) + 'px'); fin.style.setProperty('--my', (e.clientY - r.top) + 'px'); });
    }
    // the header: slim at the top, a progress rail while the story and Lore on Loop run
    var chromeEl = $('#chrome');
    if (chromeEl) {
      ScrollTrigger.create({ start: 24, end: 'max', onToggle: function (self) { chromeEl.classList.toggle('bg', self.isActive); } });
      ScrollTrigger.create({ trigger: '#story', start: 'top 85%', end: 'bottom top', onToggle: function (self) { chromeEl.classList.toggle('rail-on', self.isActive); } });
    }
  }

  var mqStage = matchMedia('(min-width:900px) and (prefers-reduced-motion:no-preference) and (scripting:enabled)');
  var SECS = ['lore', 'story', 'workflow', 'betababy', 'finale'];
  function currentSection() {
    var id = SECS[0], mid = innerHeight * 0.4;
    SECS.forEach(function (k) { var e = document.getElementById(k); if (e && e.getBoundingClientRect().top <= mid) id = k; });
    return id;
  }
  if (mqStage.addEventListener) mqStage.addEventListener('change', function () {
    try { sessionStorage.setItem('blocks-resume', currentSection()); } catch (e) {}
    try { ScrollTrigger.clearScrollMemory(); } catch (e) {}     // ScrollTrigger would otherwise restore the old pixel position
    location.reload();
  });
  try {
    bindAmbientPause();
    if (stageMode) buildStage(); else buildStacked();
    buildAfter();
  } catch (err) {
    if (window.console) console.error(err);
    try { ScrollTrigger.getAll().forEach(function (t) { t.kill(true); }); gsap.globalTimeline.getChildren(true, true, true).forEach(function (a) { try { a.revert(); } catch (e2) {} }); } catch (e3) {}
    document.documentElement.classList.add('nojs-fallback');
    return;
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ScrollTrigger.refresh(); placePip(lastChap, false); });
  window.addEventListener('resize', function () { placePip(lastChap, false); });
  window.addEventListener('load', function () {
    ScrollTrigger.refresh();
    var t = resumeId && document.getElementById(resumeId);
    if (t) window.scrollTo(0, t.getBoundingClientRect().top + scrollY);
  });
  setChapter(0);
  placePip(1, false);
})();
