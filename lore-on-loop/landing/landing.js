/* Lore on Loop by BLOCKS: master landing page behaviour.
   Depends only on ring-gl.js (window.LoopRing). Works without it: the hero falls back to a poster rail. */
(function () {
  'use strict';

  var d = document, h = d.documentElement;
  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); }
  function mq(q) { return !!(window.matchMedia && window.matchMedia(q).matches); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function io(cb, opts) { return 'IntersectionObserver' in window ? new IntersectionObserver(cb, opts) : null; }

  var params = new URLSearchParams(location.search);
  if (params.has('rm')) h.classList.add('rm');
  var RM = h.classList.contains('rm');
  var COARSE = mq('(pointer: coarse)');
  var conn = navigator.connection || {};
  var SAVE = !!conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '') || params.has('savedata');

  /* ------------------------------------------------------------ one motion state for the whole page */
  var motion = {
    paused: RM || h.classList.contains('motion-paused'),
    subs: [],
    on: function (fn) { motion.subs.push(fn); },
    set: function (v, persist) {
      motion.paused = !!v;
      h.classList.toggle('motion-paused', motion.paused);
      if (persist) {
        try {
          if (motion.paused) localStorage.setItem('lol-motion', 'paused');
          else localStorage.removeItem('lol-motion');
        } catch (e) { /* private mode */ }
      }
      $$('[data-motion-toggle]').forEach(function (b) {
        var l = $('.mt-label', b);
        if (l) l.textContent = motion.paused ? 'Play' : 'Pause';
      });
      motion.subs.forEach(function (fn) { fn(motion.paused); });
    }
  };
  $$('[data-motion-toggle]').forEach(function (b) {
    b.addEventListener('click', function () { motion.set(!motion.paused, true); });
  });

  /* ------------------------------------------------------------ the seven shows on the loop */
  var ITEMS = [
    {
      show: 'Glass Heir · Ep 01', tab: 'Glass Heir, Episode 1', tag: 'Demo · 9:16', slate: 'EP 01 · Cold open',
      speaker: 'You → Claude',
      prompt: 'Keep Sora in the ivory silk blazer and gold lapel pin all season.',
      chips: ['Sora · Cast v01', 'Gold lapel pin · Prop v01', 'Seoul rooftop · Place v01'],
      landed: 'Kept by you · locked for every episode',
      desc: 'Glass Heir is a demonstration series. A vertical microdrama clip: Sora, in an ivory silk blazer, faces Julian on a rainy rooftop at night.',
      aspect: 9 / 16, video: 'media/rooftop-hook.mp4', videoSm: 'media/rooftop-hook-sm.mp4', poster: 'media/ring/rooftop-hook.webp'
    },
    {
      show: 'Meridian 09 · Scene 01', tab: 'Meridian 09, Scene 1', tag: 'Demo · 16:9', slate: 'SC 01 · 3 shots',
      speaker: 'You → Director + Camera',
      prompt: 'Break the station walk into three 35mm angles. Redo Shot 02 only.',
      chips: ['Scene 01 · 3 Shots', 'Nadia · Cast v01', 'Meridian Station · Place v01'],
      landed: 'Shot 02 redone · Shots 01 and 03 untouched',
      desc: 'Meridian 09 is a demonstration series. A widescreen clip: Nadia in a burnt-ochre wool coat walks a wet twilight station platform.',
      aspect: 16 / 9, video: 'media/meridian-walk.mp4', videoSm: 'media/meridian-walk-sm.mp4', poster: 'media/ring/meridian-walk.webp'
    },
    {
      show: 'Beta Baby', tab: 'Beta Baby, a BLOCKS original', tag: 'BLOCKS original · 9:16', slate: 'Next episode',
      speaker: 'You → Writer',
      prompt: 'Teta, Beta, the kitchen set. Same family, next week’s episode.',
      chips: ['Teta · Cast', 'Beta · Cast', 'Family kitchen · Place'],
      landed: 'New episode on the board · same Canon',
      desc: 'Beta Baby is BLOCKS’s own AI-animated series: Teta, Beta and the family at the dinner table, in a kitchen standoff and in a living-room hug.',
      aspect: 540 / 957, poster: 'media/ring/beta-family-table.webp', dwell: 7.8,
      stills: ['media/ring/beta-family-table.webp', 'media/ring/beta-standoff.webp', 'media/ring/beta-family-hug.webp']
    },
    {
      show: 'Solaré · Drop 01 → 08', tab: 'Solaré, Drop 1 to Drop 8', tag: 'Demo · Brand', slate: 'Drop 01 → 08',
      speaker: 'You → Producer',
      prompt: 'Same Marcus, same brass carafe. Relight the loft from morning to evening.',
      chips: ['Marcus · Cast v01', 'Brass carafe · Prop v01', 'Loft · Place v01'],
      landed: 'Drop 08 brief drafted · to decide',
      desc: 'Solaré is a demonstration brand campaign. Marcus stands at a travertine counter with a brass carafe while the light in the loft moves from morning to evening.',
      aspect: 16 / 9, video: 'media/solare-shift.mp4', videoSm: 'media/solare-shift-sm.mp4', poster: 'media/ring/solare-shift.webp', warm: true
    },
    {
      show: 'Glass Heir · Ep 38', tab: 'Glass Heir, Episode 38', tag: 'Demo · 9:16', slate: 'EP 38 · Cliffhanger',
      speaker: 'You → Lorekeeper',
      prompt: 'Episode 38, elevator cliffhanger. Pull Sora and Julian from Canon.',
      chips: ['Sora · Cast', 'Julian · Cast', 'Brass elevator · Place'],
      landed: 'Half a turn later: 37 episodes, same blazer.',
      desc: 'Glass Heir, Episode 38: Julian catches the closing brass elevator door while Sora, in the same ivory blazer, watches.',
      aspect: 9 / 16, video: 'media/elevator-cliff.mp4', videoSm: 'media/elevator-cliff-sm.mp4', poster: 'media/ring/elevator-cliff.webp'
    },
    {
      show: 'Rain City · New Take', tab: 'Rain City, a new Take', tag: 'From Veo · 16:9', slate: 'New Take · To decide',
      speaker: 'You → Codex',
      prompt: 'Attach the new Veo clip as a Take beside the one in use. Don’t replace it.',
      chips: ['Detective · Cast v01', 'Black cat · Cast v01', { take: 'New Take · waiting for your call' }],
      landed: 'Nothing changes until you press Use',
      desc: 'Rain City: a detective in a red scarf and a black cat on a rain-soaked street under a stone viaduct. The clip was made in Veo and attached as a new Take.',
      aspect: 16 / 9, video: 'media/rain-city-take.mp4', videoSm: 'media/rain-city-take-sm.mp4', poster: 'media/ring/rain-city-take.webp'
    },
    {
      show: 'Cluckmere · Ep 01', tab: 'Cluckmere, Episode 1', tag: 'Example show · 16:9', slate: 'EP 01 · From sketch',
      speaker: 'You → Crew',
      prompt: 'A tiny knight. A huge chicken. Keep them exactly this way from the napkin sketch on.',
      chips: ['Pip · Cast', 'The huge chicken · Cast', 'Cluckmere castle · Place'],
      landed: 'From napkin sketch to Episode 1',
      desc: 'Cluckmere is an example show: a tiny knight rides a huge chicken through a storybook market town.',
      aspect: 16 / 9, video: 'media/cluckmere-960.mp4', videoSm: 'media/cluckmere-960-sm.mp4', poster: 'media/ring/cluckmere.webp', warm: true
    }
  ];
  var N = ITEMS.length;

  /* ------------------------------------------------------------ header + drawer */
  var header = $('#siteHeader'), burger = $('#burger'), drawer = $('#drawer');
  function setDrawer(open) {
    drawer.hidden = !open;
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    header.classList.toggle('is-open', open);
  }
  burger.addEventListener('click', function () { setDrawer(drawer.hidden); });
  drawer.addEventListener('click', function (e) { if (e.target.closest('a')) setDrawer(false); });
  d.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !drawer.hidden) { setDrawer(false); burger.focus(); }
  });
  if (window.matchMedia) {
    var wide = window.matchMedia('(min-width: 1024px)');
    var onWide = function (e) { if (e.matches) setDrawer(false); };
    if (wide.addEventListener) wide.addEventListener('change', onWide); else if (wide.addListener) wide.addListener(onWide);
  }

  /* ------------------------------------------------------------ hero: HUD, tabs, live region */
  var heroTrack = $('#heroTrack'), heroStage = $('#heroStage'), canvas = $('#heroGl'), band = $('#heroBand');
  var loopHud = $('#loopHud'), craneLine = $('#craneLine'), panelTag = $('#panelTag'), panelTagText = $('#panelTagText');
  var tether = $('#tether'), tetherLine = $('#tetherLine'), tetherNode = $('#tetherNode');
  var playClips = $('#playClips'), live = $('#ringLive'), hint = $('#hudHint');
  var hud = {
    panel: $('#hudPanel'), body: $('#hudBody'), show: $('#hudShow'), tag: $('#hudTag'), count: $('#hudCount'),
    speaker: $('#hudSpeaker'), prompt: $('#hudPrompt'), chips: $('#hudChips'), landed: $('#hudLanded'), desc: $('#hudDesc')
  };
  var ring = null, railItems = [], currentIdx = 0, userAct = false, inspect = false, heroP = 0;

  function fillHud(i) {
    var it = ITEMS[i];
    hud.show.textContent = it.show;
    hud.tag.textContent = it.tag;
    hud.count.textContent = pad2(i + 1) + ' / ' + pad2(N);
    hud.speaker.textContent = it.speaker;
    hud.prompt.textContent = '“' + it.prompt + '”';
    hud.chips.textContent = '';
    it.chips.forEach(function (c) {
      var li = d.createElement('li');
      if (typeof c === 'string') {
        li.className = 'chip is-locked';
        var lock = d.createElement('span');
        lock.className = 'chip-lock';
        lock.setAttribute('aria-hidden', 'true');
        li.appendChild(lock);
        li.appendChild(d.createTextNode(c));
      } else {
        li.className = 'chip is-take';
        li.textContent = c.take;
      }
      hud.chips.appendChild(li);
    });
    hud.landed.textContent = it.landed;
    hud.desc.textContent = it.desc;
    panelTagText.textContent = it.slate;
  }

  // keep the band height constant across shows, so the camera framing never jumps
  function reserveHud() {
    hud.body.style.minHeight = '';
    var max = 0;
    for (var i = 0; i < N; i++) { fillHud(i); max = Math.max(max, hud.body.offsetHeight); }
    fillHud(currentIdx);
    hud.body.style.minHeight = max + 'px';
  }

  var tabsEl = $('#ringTabs'), tabs = [];
  ITEMS.forEach(function (it, i) {
    var b = d.createElement('button');
    b.type = 'button';
    b.className = 'ring-tab';
    b.id = 'ringTab' + i;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', 'hudPanel');
    b.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
    b.setAttribute('aria-label', it.tab);
    b.tabIndex = i === 0 ? 0 : -1;
    b.dataset.aspect = it.aspect < 1 ? 'p' : 'l';
    b.innerHTML = '<span class="tab-shape" aria-hidden="true"></span>';
    tabsEl.appendChild(b);
    tabs.push(b);
  });

  function selectTab(i) {
    tabs.forEach(function (b, k) {
      var on = k === i;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    hud.panel.setAttribute('aria-labelledby', 'ringTab' + i);
  }

  function announce(text) {
    live.setAttribute('aria-live', 'polite');
    live.textContent = '';
    setTimeout(function () { live.textContent = text; }, 40);
  }

  function onFocusChange(i) {
    if (i === currentIdx && hud.show.textContent === ITEMS[i].show) return;
    currentIdx = i;
    fillHud(i);
    selectTab(i);
    hud.landed.classList.remove('is-on');
    if (!RM && hud.body.animate) hud.body.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
    railItems.forEach(function (el, k) { el.classList.toggle('is-current', k === i); });
    if (inspect) setInspectMode(false);
  }
  function onSettle(i) {
    hud.landed.classList.add('is-on');
    if (userAct) {
      userAct = false;
      var it = ITEMS[i];
      announce(it.show + ', ' + (i + 1) + ' of ' + N + '. ' + it.speaker + ': ' + it.prompt + ' ' + it.landed + '.');
    }
  }

  function go(i) {
    i = ((i % N) + N) % N;
    userAct = true;
    if (ring) ring.focus(i);
    else if (railItems.length) railGo(i);
  }

  $('#ringPrev').addEventListener('click', function () { go(currentIdx - 1); });
  $('#ringNext').addEventListener('click', function () { go(currentIdx + 1); });
  tabsEl.addEventListener('click', function (e) {
    var b = e.target.closest('.ring-tab');
    if (b) go(tabs.indexOf(b));
  });
  tabsEl.addEventListener('keydown', function (e) {
    var i = tabs.indexOf(d.activeElement), n = null;
    if (i < 0) return;
    if (e.key === 'ArrowRight') n = (i + 1) % N;
    else if (e.key === 'ArrowLeft') n = (i - 1 + N) % N;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = N - 1;
    if (n === null) return;
    e.preventDefault();
    tabs[n].focus();
    go(n);
  });

  // arrow keys spin the loop while the hero is on screen and nothing else wants them
  d.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape' && inspect) { setInspectMode(false); return; }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var a = d.activeElement;
    var free = !a || a === d.body || a === h;
    var inHero = a && heroStage.contains(a) && !tabsEl.contains(a);
    if (!free && !inHero) return;
    if (heroTrack.getBoundingClientRect().bottom < innerHeight * 0.55 || heroP > 0.4) return;
    e.preventDefault();
    go(currentIdx + (e.key === 'ArrowRight' ? 1 : -1));
  });

  // pause the hero's autoplay while someone reads or works the HUD
  loopHud.addEventListener('pointerenter', function (e) { if (ring && e.pointerType === 'mouse') ring.hold(3600); });
  loopHud.addEventListener('pointerleave', function (e) {
    if (ring && e.pointerType === 'mouse' && !loopHud.contains(d.activeElement)) ring.release(6);
  });
  loopHud.addEventListener('focusin', function () { if (ring) ring.hold(3600); });
  loopHud.addEventListener('focusout', function (e) {
    if (ring && !loopHud.contains(e.relatedTarget) && !loopHud.matches(':hover')) ring.release(6);
  });

  function setInspectMode(v) {
    if (!ring || v === inspect) return;
    inspect = v;
    ring.setInspect(v);
    heroStage.classList.toggle('is-inspect', v);
    if (v) announce('Looking closer at ' + ITEMS[currentIdx].show + '. Press Escape to step back.');
  }
  d.addEventListener('pointerdown', function (e) { if (inspect && e.target !== canvas) setInspectMode(false); });

  /* ------------------------------------------------------------ hero: WebGL ring */
  var bandTop = 0;
  function measureBand() { bandTop = band.offsetTop; }
  function frameFor(w, hh) {
    var top = bandTop || hh * 0.62;
    if (w < 760) {
      var floorM = Math.min(hh * 0.62, top - 14);
      return { cx: w / 2, floor: floorM, maxW: w * 0.86, maxH: Math.max(150, floorM - 56 - 24) };
    }
    var floorD = Math.min(hh * 0.63, top - 26);
    return { cx: w / 2, floor: floorD, maxW: w < 1024 ? w * 0.7 : Math.min(w * 0.42, 780), maxH: Math.max(170, floorD - 56 - 40) };
  }
  function overUi(x, y) {
    var el = d.elementFromPoint(x, y);
    return !!el && el !== canvas;
  }

  var glShown = false;
  function glReady() {
    if (glShown || !ring) return;
    glShown = true;
    h.classList.add('gl-ready');
  }

  var tag = { x: -9, y: -9, o: -1 }, teth = { x1: 0, y1: 0, x2: 0, y2: 0, o: -1 }, capRect = null, stageRect = null;
  function cacheRects() {
    stageRect = heroStage.getBoundingClientRect();
    var c = hud.panel.getBoundingClientRect();
    capRect = { left: c.left - stageRect.left, top: c.top - stageRect.top };
  }
  function onFrame(rect, s) {
    var calm = s.crane < 0.04 && s.energy < 0.3 && heroP < 0.02;
    var o = calm ? 1 : 0;
    var tx = rect.left, ty = rect.top - 38;
    if (ty < 62) { tx = rect.left + 12; ty = rect.top + 12; }
    if (Math.abs(tx - tag.x) > 0.5 || Math.abs(ty - tag.y) > 0.5) {
      tag.x = tx; tag.y = ty;
      panelTag.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0)';
    }
    if (o !== tag.o) { tag.o = o; panelTag.style.opacity = o; }

    var showTether = o && innerWidth >= 1024 && capRect;
    var to = showTether ? 1 : 0;
    if (showTether) {
      var x2 = capRect.left + 30, y2 = capRect.top;
      var x1 = clamp(x2, rect.left + 14, rect.right - 14), y1 = rect.bottom;
      if (Math.abs(x1 - teth.x1) + Math.abs(y1 - teth.y1) + Math.abs(x2 - teth.x2) + Math.abs(y2 - teth.y2) > 1) {
        teth.x1 = x1; teth.y1 = y1; teth.x2 = x2; teth.y2 = y2;
        tetherLine.setAttribute('x1', x1.toFixed(1)); tetherLine.setAttribute('y1', y1.toFixed(1));
        tetherLine.setAttribute('x2', x2.toFixed(1)); tetherLine.setAttribute('y2', y2.toFixed(1));
        tetherNode.setAttribute('cx', x1.toFixed(1)); tetherNode.setAttribute('cy', y1.toFixed(1));
      }
      if (y2 - y1 < 16) to = 0;
    }
    if (to !== teth.o) { teth.o = to; tether.style.opacity = to; }
  }

  function initRing() {
    if (!window.LoopRing || params.has('nogl')) return false;
    var lite = COARSE || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
    measureBand();
    ring = window.LoopRing.create(canvas, ITEMS, {
      reduceMotion: RM,
      coarse: COARSE,
      lite: lite,
      parallax: !COARSE && !RM,
      frame: frameFor,
      strict: !params.has('forcegl'),
      smallVideo: COARSE || lite || innerWidth < 760,
      videoHost: $('#videoHost'),
      postersOnly: SAVE,
      startPaused: motion.paused,
      idleDelay: 4,
      blockHover: overUi
    });
    if (!ring) return false;
    ring.on('focus', onFocusChange);
    ring.on('settle', onSettle);
    ring.on('frame', onFrame);
    ring.on('ready', glReady);
    ring.on('lost', function () { h.classList.remove('gl-ready'); glShown = false; });
    ring.on('restored', function () { glReady(); });
    ring.on('autoplay-refused', function () { playClips.hidden = false; });
    ring.on('activate', function () { setInspectMode(!inspect); });
    ring.on('drag', function (on) {
      if (on) { userAct = true; h.classList.add('has-dragged'); }
    });
    setTimeout(glReady, 2600);
    if (SAVE) playClips.hidden = false;
    playClips.addEventListener('click', function () {
      ring.setMedia(true);
      playClips.hidden = true;
      if (motion.paused) motion.set(false, true);
    });
    motion.on(function (p) { ring.setPaused(p); });
    return true;
  }

  function railGo(i) {
    var rail = $('#loopRail'), el = railItems[i];
    if (!el) return;
    rail.scrollTo({ left: el.offsetLeft - (rail.clientWidth - el.offsetWidth) / 2, behavior: RM ? 'auto' : 'smooth' });
    onFocusChange(i);
    onSettle(i);
  }
  function initRail() {
    h.classList.add('gl-off');
    var rail = $('#loopRail');
    railItems = $$('.rail-item', rail);
    railItems[0].classList.add('is-current');
    var t = 0;
    rail.addEventListener('scroll', function () {
      clearTimeout(t);
      t = setTimeout(function () {
        var mid = rail.scrollLeft + rail.clientWidth / 2, best = 0, bd = 1e9;
        railItems.forEach(function (el, k) {
          var dd = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid);
          if (dd < bd) { bd = dd; best = k; }
        });
        if (best !== currentIdx) { onFocusChange(best); onSettle(best); }
      }, 90);
    }, { passive: true });
  }

  /* ------------------------------------------------------------ hero: scroll crane */
  var craneOn = false, scrollRaf = 0;
  function applyScroll() {
    scrollRaf = 0;
    header.classList.toggle('is-scrolled', (window.scrollY || 0) > 24);
    if (!craneOn) return;
    var r = heroTrack.getBoundingClientRect();
    var span = Math.max(1, r.height - innerHeight);
    var p = clamp(-r.top / span, 0, 1);
    heroP = p;
    ring.setScroll(p);
    var k = 1 - smooth(0, 0.22, p);
    band.style.opacity = k < 1 ? k.toFixed(3) : '';
    band.style.transform = k < 1 ? 'translate3d(0,' + ((1 - k) * 36).toFixed(1) + 'px,0)' : '';
    band.style.visibility = k <= 0.002 ? 'hidden' : '';
    var c = smooth(0.42, 0.62, p);
    craneLine.style.opacity = c.toFixed(3);
    craneLine.style.transform = 'translate(-50%, calc(-50% + ' + ((1 - c) * 26).toFixed(1) + 'px))';
    if (p > 0.03 && inspect) setInspectMode(false);
  }
  function onScroll() { if (!scrollRaf) scrollRaf = requestAnimationFrame(applyScroll); }

  /* ------------------------------------------------------------ act I: out of the thread */
  function initThread() {
    var stage = $('#threadStage');
    if (!stage) return;
    var marks = $$('mark[data-chip]', stage);
    var slots = {};
    $$('.canon-chip', stage).forEach(function (c) { slots[c.dataset.slot] = c; });
    var eps = $$('.episode-strip figure', stage);
    var replay = $('#threadReplay');
    var vid = $('.ep-video', stage), vidFig = vid && vid.parentNode;
    var timers = [], inView = false;

    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
    function syncEp() {
      if (!vid || SAVE) return;
      if (inView && !motion.paused && stage.classList.contains('is-played')) {
        if (!vid.getAttribute('src')) vid.src = vid.dataset.src;
        var pr = vid.play();
        if (pr && pr.catch) pr.catch(function () {});
      } else if (!vid.paused) vid.pause();
    }
    if (vid) vid.addEventListener('playing', function () { vidFig.classList.add('is-playing'); });
    function reset() {
      timers.forEach(clearTimeout);
      timers = [];
      stage.classList.remove('is-played');
      marks.forEach(function (m) { m.classList.remove('is-lit'); });
      Object.keys(slots).forEach(function (k) { slots[k].classList.remove('is-locked'); });
      eps.forEach(function (f) { f.classList.remove('is-lit'); });
      $$('.fly-chip').forEach(function (c) { c.remove(); });
    }
    function finish() {
      reset();
      marks.forEach(function (m) { m.classList.add('is-lit'); });
      Object.keys(slots).forEach(function (k) { slots[k].classList.add('is-locked'); });
      eps.forEach(function (f) { f.classList.add('is-lit'); });
      stage.classList.add('is-played');
      replay.hidden = false;
      syncEp();
    }
    function fly(from, to, done) {
      var a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), vh = innerHeight;
      var onScreen = a.bottom > 0 && a.top < vh && b.bottom > 0 && b.top < vh;
      if (!onScreen || !from.animate) { done(); return; }
      var chip = d.createElement('span');
      chip.className = 'fly-chip';
      chip.setAttribute('aria-hidden', 'true');
      chip.textContent = from.textContent;
      d.body.appendChild(chip);
      var cw = chip.offsetWidth, ch = chip.offsetHeight;
      var x0 = a.left + a.width / 2 - cw / 2, y0 = a.top + a.height / 2 - ch / 2;
      var x1 = b.left + b.width / 2 - cw / 2, y1 = b.top + b.height / 2 - ch / 2;
      var mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 56;
      function tr(x, y, s) { return 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + s + ')'; }
      var an = chip.animate([
        { transform: tr(x0, y0, 0.9), opacity: 0 },
        { transform: tr(x0, y0, 1), opacity: 1, offset: 0.14 },
        { transform: tr(mx, my, 1.04), opacity: 1, offset: 0.55 },
        { transform: tr(x1, y1, 0.92), opacity: 0.95, offset: 0.9 },
        { transform: tr(x1, y1, 0.84), opacity: 0 }
      ], { duration: 950, easing: 'cubic-bezier(.45,.05,.25,1)' });
      an.onfinish = function () { chip.remove(); done(); };
    }
    function play() {
      if (RM || motion.paused) { finish(); return; }
      reset();
      replay.hidden = true;
      marks.forEach(function (m, k) {
        later(function () {
          m.classList.add('is-lit');
          var slot = slots[m.dataset.chip];
          fly(m, slot, function () { slot.classList.add('is-locked'); });
        }, 250 + k * 380);
      });
      var tEnd = 250 + marks.length * 380 + 950;
      eps.forEach(function (f, k) { later(function () { f.classList.add('is-lit'); }, tEnd + k * 220); });
      later(function () {
        stage.classList.add('is-played');
        replay.hidden = false;
        syncEp();
      }, tEnd + eps.length * 220 + 150);
    }
    replay.addEventListener('click', play);
    var played = false;
    var ob = io(function (entries) {
      entries.forEach(function (en) {
        inView = en.isIntersecting;
        if (inView && !played && en.intersectionRatio >= 0.3) { played = true; play(); }
        syncEp();
      });
    }, { threshold: [0, 0.3] });
    if (ob) ob.observe(stage); else finish();
    motion.on(syncEp);
  }

  /* ------------------------------------------------------------ act II: formats */
  function initFormats() {
    var sec = $('#formats'), index = $('#formatTabs');
    if (!sec || !index) return;
    var tabs = $$('[role="tab"]', index);
    var panels = tabs.map(function (t) { return d.getElementById(t.getAttribute('aria-controls')); });
    var cur = 0, inView = false, small = COARSE || innerWidth < 760;
    if (!RM) sec.classList.add('is-auto');

    function syncVideos() {
      panels.forEach(function (p, k) {
        $$('video', p).forEach(function (v) {
          var want = k === cur && inView && !motion.paused && !SAVE;
          if (want) {
            if (!v.getAttribute('src')) v.src = (small && v.dataset.srcSm) || v.dataset.src;
            if (v.paused) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
          } else if (!v.paused) v.pause();
        });
      });
    }
    $$('video', sec).forEach(function (v) {
      v.addEventListener('playing', function () { v.parentNode.classList.add('is-playing'); });
    });
    function select(i, user) {
      i = ((i % tabs.length) + tabs.length) % tabs.length;
      cur = i;
      tabs.forEach(function (t, k) {
        var on = k === i;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        panels[k].hidden = !on;
        panels[k].classList.toggle('is-active', on);
      });
      if (!RM) {
        panels[i].classList.remove('is-entering');
        void panels[i].offsetWidth;
        panels[i].classList.add('is-entering');
      }
      if (user) sec.classList.remove('is-auto');
      var bar = $('.fi-bar i', tabs[i]);
      if (bar) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; }
      if (index.scrollWidth > index.clientWidth + 2) {
        index.scrollTo({ left: Math.max(0, tabs[i].offsetLeft - 16), behavior: RM ? 'auto' : 'smooth' });
      }
      syncVideos();
    }
    tabs.forEach(function (t, k) {
      t.addEventListener('click', function () { select(k, true); });
      var bar = $('.fi-bar i', t);
      if (bar) bar.addEventListener('animationend', function () {
        if (sec.classList.contains('is-auto') && k === cur) select(cur + 1, false);
      });
    });
    index.addEventListener('keydown', function (e) {
      var i = tabs.indexOf(d.activeElement), n = null;
      if (i < 0) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = i + 1;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = i - 1;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = tabs.length - 1;
      if (n === null) return;
      e.preventDefault();
      n = ((n % tabs.length) + tabs.length) % tabs.length;
      tabs[n].focus();
      select(n, true);
    });
    var ob = io(function (entries) {
      entries.forEach(function (en) {
        inView = en.isIntersecting;
        sec.classList.toggle('in-view', inView);
      });
      syncVideos();
    }, { threshold: 0.2 });
    if (ob) ob.observe(sec);
    motion.on(syncVideos);
    window.__lolFormats = select;
  }

  /* ------------------------------------------------------------ act III: final cut */
  function initCut() {
    var ap = $('#aperture'), line = $('#apLine');
    if (!ap || !line) return;
    var status = $('#cutStatus'), refs = $$('.ref[data-missing]');
    var capL = $('.ap-cap.left', ap), capR = $('.ap-cap.right', ap);
    var confirmBox = $('#apConfirm'), yes = $('#apConfirmYes'), no = $('#apConfirmNo');
    var resetBtn = $('#verdictReset'), verdicts = $$('[data-verdict]'), useBtn = $('[data-verdict="use"]');
    var IDLE = status.innerHTML, CAP_L = capL.textContent, CAP_R = capR.innerHTML;
    var wipe = 50, anim = 0;

    function setWipe(v) {
      wipe = clamp(v, 0, 100);
      ap.style.setProperty('--wipe', wipe.toFixed(2) + '%');
      var r = Math.round(wipe);
      line.setAttribute('aria-valuenow', r);
      line.setAttribute('aria-valuetext', 'Take 04 covers ' + r + '% of the frame');
      var drift = wipe > 55;
      refs.forEach(function (el) { el.classList.toggle('is-drifting', drift); });
      capL.style.opacity = wipe < 9 ? 0 : '';
      capR.style.opacity = wipe > 91 ? 0 : '';
    }
    function tweenTo(v, ms) {
      cancelAnimationFrame(anim);
      if (RM || !ms) { setWipe(v); return; }
      var from = wipe, t0 = performance.now();
      var step = function (now) {
        var k = clamp((now - t0) / ms, 0, 1);
        k = 1 - Math.pow(1 - k, 3);
        setWipe(from + (v - from) * k);
        if (k < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
    }

    var dragId = null, sx = 0, sy = 0, axis = '';
    function fromPointer(e) {
      var r = ap.getBoundingClientRect();
      setWipe(((e.clientX - r.left) / r.width) * 100);
    }
    function begin(e) {
      ap.classList.add('is-dragging');
      try { ap.setPointerCapture(e.pointerId); } catch (er) { /* noop */ }
      cancelAnimationFrame(anim);
      fromPointer(e);
    }
    ap.addEventListener('pointerdown', function (e) {
      if (e.button || confirmBox.contains(e.target)) return;
      dragId = e.pointerId; sx = e.clientX; sy = e.clientY;
      axis = e.pointerType === 'mouse' ? 'x' : '';
      if (axis) { e.preventDefault(); begin(e); line.focus({ preventScroll: true }); }
    });
    ap.addEventListener('pointermove', function (e) {
      if (e.pointerId !== dragId) return;
      if (!axis) {
        var dx = Math.abs(e.clientX - sx), dy = Math.abs(e.clientY - sy);
        if (dx < 6 && dy < 6) return;
        axis = dx > dy ? 'x' : 'y';
        if (axis === 'y') { dragId = null; return; }
        begin(e);
      }
      fromPointer(e);
    });
    function end(e) {
      if (e.pointerId !== dragId) return;
      if (!axis && e.type === 'pointerup') {
        var r = ap.getBoundingClientRect();
        tweenTo(((e.clientX - r.left) / r.width) * 100, 420);
      }
      dragId = null;
      ap.classList.remove('is-dragging');
    }
    ap.addEventListener('pointerup', end);
    ap.addEventListener('pointercancel', end);

    line.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 10 : 2, v = null;
      switch (e.key) {
        case 'ArrowLeft': case 'ArrowDown': v = wipe - step; break;
        case 'ArrowRight': case 'ArrowUp': v = wipe + step; break;
        case 'PageDown': v = wipe - 10; break;
        case 'PageUp': v = wipe + 10; break;
        case 'Home': v = 0; break;
        case 'End': v = 100; break;
      }
      if (v === null) return;
      e.preventDefault();
      cancelAnimationFrame(anim);
      setWipe(v);
    });

    function choose(kind) {
      verdicts.forEach(function (b) { b.classList.toggle('is-chosen', b.dataset.verdict === kind); });
      resetBtn.hidden = false;
      capR.innerHTML = CAP_R;
      if (kind === 'reject') {
        tweenTo(0, 700);
        capL.textContent = 'Rejected · Take 04';
        status.textContent = 'Take 04 rejected. Master 03 stays in use.';
      } else if (kind === 'later') {
        tweenTo(0, 700);
        capL.textContent = 'Parked · Take 04';
        status.textContent = 'Take 04 parked. Master 03 stays in use until you decide.';
      } else {
        tweenTo(100, 800);
        capL.textContent = 'In use · Take 04 · your call';
        status.textContent = 'Take 04 is in use, by your call, with its prompt and references on record.';
      }
    }
    function closeConfirm() { confirmBox.hidden = true; useBtn.focus(); }
    verdicts.forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.verdict === 'use') { confirmBox.hidden = false; yes.focus(); return; }
        confirmBox.hidden = true;
        choose(b.dataset.verdict);
      });
    });
    yes.addEventListener('click', function () { confirmBox.hidden = true; choose('use'); useBtn.focus(); });
    no.addEventListener('click', closeConfirm);
    confirmBox.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); closeConfirm(); }
    });
    resetBtn.addEventListener('click', function () {
      verdicts.forEach(function (b) { b.classList.remove('is-chosen'); });
      resetBtn.hidden = true;
      confirmBox.hidden = true;
      capL.textContent = CAP_L;
      capR.innerHTML = CAP_R;
      status.innerHTML = IDLE;
      tweenTo(50, 600);
      verdicts[0].focus();
    });
    setWipe(50);

    var nudged = false;
    var ob = io(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        ap.classList.add('is-in');
        if (!nudged && !RM && !motion.paused) {
          nudged = true;
          setTimeout(function () {
            if (dragId !== null || wipe !== 50) return;
            tweenTo(63, 520);
            setTimeout(function () { if (dragId === null && Math.abs(wipe - 63) < 0.5) tweenTo(50, 700); }, 620);
          }, 1100);
        }
      });
    }, { threshold: 0.45 });
    if (ob) ob.observe(ap); else ap.classList.add('is-in');
  }

  /* ------------------------------------------------------------ act IV: orbit */
  function initOrbit() {
    var orbit = $('#orbit'), packet = $('#orbitPacket');
    if (!orbit || !packet) return;
    var stations = $$('.station', orbit);
    var types = stations.map(function (s) { return $('.st-type', s); });
    var at = stations.map(function (s) { return parseFloat(s.dataset.at); });
    var t = 0.71, raf = 0, last = 0, inView = false, hot = -1, typing = null;
    var W = 1, H = 1, centers = [];
    var vertical = function () { return mq('(max-width: 980px)'); };

    function paint(el, txt, k) {
      el.innerHTML = '';
      var a = d.createElement('span'), c = d.createElement('span'), b = d.createElement('span');
      a.className = 'typed'; c.className = 'caret'; b.className = 'rest';
      c.setAttribute('aria-hidden', 'true'); c.textContent = '\u258D';
      a.textContent = txt.slice(0, k); b.textContent = txt.slice(k);
      el.appendChild(a); el.appendChild(c); el.appendChild(b);
    }
    function full() { types.forEach(function (el) { paint(el, el.dataset.type, el.dataset.type.length); }); }
    function measure() {
      W = orbit.clientWidth; H = orbit.clientHeight;
      var list = $('.stations', orbit), base = list.offsetTop;
      centers = stations.map(function (s) { return base + s.offsetTop + Math.min(36, s.offsetHeight / 2); });
    }
    function place() {
      var x, y, op = 1;
      if (vertical()) {
        var u = ((t - 0.75) % 1 + 1) % 1, seg = Math.min(3, Math.floor(u * 4)), f = u * 4 - seg;
        x = 0;
        if (seg < 3) y = centers[seg] + (centers[seg + 1] - centers[seg]) * f;
        else { y = centers[3] + 40 * f; op = 1 - f; }
        packet.style.transform = 'translate3d(0,' + y.toFixed(1) + 'px,0)';
      } else {
        var a = t * Math.PI * 2;
        x = W * (0.5 + 0.3636 * Math.cos(a));
        y = H * (0.5 + 0.3571 * Math.sin(a));
        packet.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      }
      packet.style.opacity = op;
    }
    function circ(a, b) { var dd = Math.abs(a - b) % 1; return Math.min(dd, 1 - dd); }
    function setHot(i) {
      if (i === hot) return;
      if (hot >= 0) stations[hot].classList.remove('is-hot');
      hot = i;
      if (i < 0) return;
      stations[i].classList.add('is-hot');
      var el = types[i], txt = el.dataset.type;
      stations[i].classList.add('is-typing');
      typing = { el: el, txt: txt, i: i, t0: performance.now(), n: 0 };
      paint(el, txt, 0);
    }
    function tick(now) {
      raf = 0;
      if (!inView || motion.paused || RM) return;
      var dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      t = (t + dt / 16) % 1;
      place();
      var hi = -1;
      at.forEach(function (a, k) { if (circ(t, a) < 0.05) hi = k; });
      setHot(hi);
      if (typing) {
        var n = Math.min(typing.txt.length, Math.floor((now - typing.t0) / 26));
        if (n !== typing.n) { typing.n = n; typing.el.firstChild.textContent = typing.txt.slice(0, n); typing.el.lastChild.textContent = typing.txt.slice(n); }
        if (n >= typing.txt.length) { stations[typing.i].classList.remove('is-typing'); typing = null; }
      }
      raf = requestAnimationFrame(tick);
    }
    function kick() { if (!raf && inView && !motion.paused && !RM) { last = 0; raf = requestAnimationFrame(tick); } }
    function onPause(p) {
      if (p || RM) {
        if (typing) { stations[typing.i].classList.remove('is-typing'); typing = null; }
        full();
      } else kick();
    }
    full();
    if (RM || motion.paused) t = 0.75;
    measure();
    place();
    window.addEventListener('resize', function () { measure(); place(); });
    var ob = io(function (entries) {
      entries.forEach(function (en) { inView = en.isIntersecting; });
      if (inView) { measure(); kick(); }
    }, { threshold: 0.1 });
    if (ob) ob.observe(orbit); else full();
    motion.on(onPause);
  }

  /* ------------------------------------------------------------ finale: the loop keeps turning */
  function initHalo() {
    var sec = $('#access'), ringEl = $('#haloRing'), inner = $('.finale-inner');
    if (!sec || !ringEl || !inner) return;
    var cards = $$('span', ringEl), n = cards.length;
    var a0 = -Math.PI / 2 + 0.3, rx = 0, ry = 0, raf = 0, last = 0, inView = false;
    function measure() {
      var w = sec.clientWidth, phone = w < 640;
      rx = Math.min(w * (phone ? 0.44 : 0.41), 640);
      ry = inner.offsetHeight / 2 + (phone ? 40 : 76);
      ringEl.style.top = (inner.offsetTop + inner.offsetHeight / 2).toFixed(0) + 'px';
    }
    function place() {
      for (var i = 0; i < n; i++) {
        var a = a0 + (i / n) * Math.PI * 2;
        var depth = (Math.sin(a) + 1) / 2;
        var s = 0.6 + depth * 0.5;
        cards[i].style.transform = 'translate3d(' + (Math.cos(a) * rx).toFixed(1) + 'px,' + (Math.sin(a) * ry).toFixed(1) + 'px,0) scale(' + s.toFixed(3) + ')';
        cards[i].style.opacity = (0.16 + depth * 0.56).toFixed(3);
        cards[i].style.zIndex = Math.round(depth * 10);
      }
    }
    function tick(now) {
      raf = 0;
      if (!inView || motion.paused || RM) return;
      var dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      a0 += dt * 0.075;
      place();
      raf = requestAnimationFrame(tick);
    }
    function kick() { if (!raf && inView && !motion.paused && !RM) { last = 0; raf = requestAnimationFrame(tick); } }
    measure();
    place();
    window.addEventListener('resize', function () { measure(); place(); });
    var ob = io(function (entries) {
      entries.forEach(function (en) { inView = en.isIntersecting; });
      if (inView) { measure(); place(); kick(); }
    }, { threshold: 0 });
    if (ob) ob.observe(sec);
    motion.on(kick);
  }

  /* ------------------------------------------------------------ reveals */
  function initReveals() {
    var els = $$('[data-reveal]');
    if (RM) { els.forEach(function (el) { el.classList.add('is-in'); }); return; }
    var ob = io(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); ob.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    if (!ob) { els.forEach(function (el) { el.classList.add('is-in'); }); return; }
    els.forEach(function (el) { ob.observe(el); });
  }

  /* ------------------------------------------------------------ boot */
  reserveHud();
  selectTab(0);
  var glOk = false;
  try { glOk = initRing(); } catch (err) { glOk = false; ring = null; if (window.console) console.warn(err); }
  if (!glOk) initRail();
  craneOn = glOk && !RM;
  motion.set(motion.paused, false);

  var resizeT = 0;
  function onResize() {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      reserveHud();
      measureBand();
      cacheRects();
      if (ring) ring.resize();
      applyScroll();
    }, 120);
  }
  window.addEventListener('resize', onResize);
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(onResize);
  window.addEventListener('scroll', onScroll, { passive: true });
  cacheRects();
  applyScroll();

  initThread();
  initFormats();
  initCut();
  initOrbit();
  initHalo();
  initReveals();

  window.__lol = {
    ring: function () { return ring; },
    gl: function () { return glOk; },
    current: function () { return currentIdx; },
    go: go,
    motion: motion,
    items: ITEMS,
    heroP: function () { return heroP; },
    formats: function (i) { if (window.__lolFormats) window.__lolFormats(i, true); }
  };
})();
