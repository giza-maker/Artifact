/* Lore on Loop by BLOCKS: the scroll story.
   One persistent WebGL stage (stage-gl.js, window.LoopStage) under eight sticky chapters.
   A paused GSAP master timeline tweens one flat director object D; ScrollTrigger scrubs it.
   Every tick the director (plus the visitor's own layer U) is written into the stage, and every
   rendered frame the DOM labels are pinned to the projected 3D. Text is never inside the canvas.
   Without WebGL (or with ?nogl) the page falls back to flat sections; without JS it is static. */
(function () {
  'use strict';

  var d = document, h = d.documentElement;
  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); }
  function mq(q) { return !!(window.matchMedia && window.matchMedia(q).matches); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function wrapS(x, n) { x = ((x + n / 2) % n + n) % n; return x - n / 2; }

  var params = new URLSearchParams(location.search);
  var RM = h.classList.contains('rm');
  var COARSE = mq('(pointer: coarse)');
  var conn = navigator.connection || {};
  var SAVE = !!conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '') || params.has('savedata');
  var GS = window.gsap, ST = window.ScrollTrigger, SPLIT = window.SplitText;
  if (GS && ST) GS.registerPlugin(ST);
  if (GS && SPLIT) GS.registerPlugin(SPLIT);

  /* ============================================================ one motion state for the whole page */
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
  motion.set(motion.paused, false);

  /* ============================================================ header, drawer, scrim */
  var header = $('#siteHeader'), burger = $('#burger'), drawer = $('#drawer'), scrim = $('#drawerScrim');
  var BEHIND = '#main, #chRail, .motion-fixed, #siteFooter, .skip-link, .header-nav';
  function setDrawer(open) {
    if (open === !drawer.hidden) return;
    drawer.hidden = !open;
    scrim.hidden = !open;
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    header.classList.toggle('is-open', open);
    d.body.classList.toggle('no-scroll', open);
    $$(BEHIND).forEach(function (e) { e.inert = open; });
    if (open) { var first = $('a', drawer); if (first) first.focus(); }
  }
  burger.addEventListener('click', function () { setDrawer(drawer.hidden); });
  scrim.addEventListener('click', function () { setDrawer(false); });
  drawer.addEventListener('click', function (e) { if (e.target.closest('a')) setDrawer(false); });
  d.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !drawer.hidden) { setDrawer(false); burger.focus(); }
  });
  if (window.matchMedia) {
    var wide = window.matchMedia('(min-width: 1024px)');
    var onWide = function (e) { if (e.matches) setDrawer(false); };
    if (wide.addEventListener) wide.addEventListener('change', onWide); else if (wide.addListener) wide.addListener(onWide);
  }

  /* ============================================================ the seven slides on the loop */
  var ITEMS = [
    {
      show: 'The brain · World Bible & Canon', tab: 'The brain, World Bible and locked Canon', tag: 'The brain', slate: 'The brain',
      speaker: 'You → Lorekeeper',
      prompt: 'Lock our World Bible, original cast, places and props as Canon. Nothing changes until I unlock it.',
      chips: ['World Bible', 'Cast', 'Canon · Locked'],
      landed: 'One living memory across every episode',
      desc: 'Illustrative studio scene: a director stands before a curved wall of cast, place and prop references linked by gold threads and locks.',
      hero: {
        kicker: 'The content brain for your show',
        titleA: 'Give your show ', titleEm: 'a brain.',
        sub: 'AI can make a great clip. Lore on Loop holds your world, cast, script, storyboards and ' +
          'decisions together — so you can direct a whole show or film.'
      },
      aspect: 16 / 9, video: 'media/brain.mp4', videoSm: 'media/brain-sm.mp4', poster: 'media/ring/brain.webp', warm: true
    },
    {
      show: 'Serialized drama · Original world',
      tab: 'Serialized drama, original world across episodes',
      tag: 'Demonstration series', slate: 'Serialized drama',
      speaker: 'You → Claude',
      prompt: 'Pull Ha-rin, Min-jae, Ji-hoon and the abandoned subway from Canon. Keep every detail from the World Bible.',
      chips: ['Squad · 3 Cast', 'Subway · Place', 'World Bible'],
      landed: 'Original world · held across every episode',
      desc: 'Deadlock 9 is a demonstration series. Episode 1: Ha-rin, Min-jae and Ji-hoon arrive on a deserted neon subway platform.',
      aspect: 9 / 16, video: 'media/rooftop-hook.mp4', videoSm: 'media/rooftop-hook-sm.mp4', poster: 'media/ring/rooftop-hook.webp'
    },
    {
      show: 'Directions · Plan the Shot', tab: 'Directions, board every Scene and Shot', tag: 'Storyboard', slate: 'Direct the Shot',
      speaker: 'You → Director + Camera',
      prompt: 'Board Scene 2 panel by panel. Lock the key frames before we send anything to a video tool.',
      chips: ['Storyboard', 'Key frames', 'Shot board'],
      landed: 'Episode directed Scene by Scene, Shot by Shot',
      desc: 'Illustrative studio scene: a director arranges rows of storyboard panels across a walnut table under a warm lamp.',
      hero: {
        kicker: 'Directions · Storyboard',
        titleA: 'Direct every ', titleEm: 'Shot.',
        sub: 'Board each Scene panel by panel and lock your key frames — so your video tool renders the exact composition you planned.'
      },
      aspect: 16 / 9, video: 'media/directions.mp4', videoSm: 'media/directions-sm.mp4', poster: 'media/ring/directions.webp', warm: true
    },
    {
      show: 'Beta Baby · 3D animated series', tab: 'Beta Baby, BLOCKS’s own series', tag: 'BLOCKS’s own series', slate: '3D animation',
      speaker: 'You → Writer',
      prompt: 'Draft next week’s episode inside Beta Baby’s Bible. Same family, same kitchen, new story.',
      proof: '400M+ views · 200 episodes',
      chips: ['Teta · Cast', 'Beta · Cast', 'Kitchen · Place'],
      landed: 'New episode on the board · same Canon',
      desc: 'Beta Baby is BLOCKS’s own AI-animated series: Teta, Beta and the family at the dinner table, in a kitchen standoff and in a living-room hug.',
      aspect: 540 / 957, poster: 'media/ring/beta-family-table.webp', dwell: 7.8,
      stills: ['media/ring/beta-family-table.webp', 'media/ring/beta-standoff.webp', 'media/ring/beta-family-hug.webp']
    },
    {
      show: 'The reading table · Hear it first', tab: 'The reading table, hear your script before rendering', tag: 'Table read', slate: 'Hear it first',
      speaker: 'You → Cast voices',
      prompt: 'Play the script with character voices so we hear how every beat lands before paying to render.',
      chips: ['Script', 'Cast voices', 'Line reads'],
      landed: 'Hear the episode before a single Shot is rendered',
      desc: 'Illustrative studio scene: a director and five performers read scripts around a table with microphones and a ribbon of gold light.',
      hero: {
        kicker: 'The reading table',
        titleA: 'Hear your script ', titleEm: 'first.',
        sub: 'Assign character voices and play the full table read to feel every pause and beat before paying to render a frame.'
      },
      aspect: 16 / 9, video: 'media/table-read.mp4', videoSm: 'media/table-read-sm.mp4', poster: 'media/ring/table-read.webp', warm: true
    },
    {
      show: 'Later in the season · Same world', tab: 'Episode 38 continuity, same original world', tag: 'Demonstration series', slate: 'Season continuity',
      speaker: 'You → Lorekeeper',
      prompt: 'Move Ha-rin, Min-jae and Ji-hoon into Episode 38 on the burning catwalk — battle-worn, same faces and gear.',
      chips: ['Story memory', '3 Cast · Locked', 'Progression'],
      landed: 'Every detail and progression carried into the new scene',
      desc: 'Deadlock 9 is a demonstration series. Episode 38: the same three teens escape a rain-soaked industrial catwalk with a flare and lockbox.',
      aspect: 9 / 16, video: 'media/elevator-cliff.mp4', videoSm: 'media/elevator-cliff-sm.mp4', poster: 'media/ring/elevator-cliff.webp'
    },
    {
      show: 'Review · Hold final cut', tab: 'Review, compare new Takes with In use now', tag: 'Human review', slate: 'Final cut',
      speaker: 'You → Codex',
      prompt: 'Place the incoming Take beside In use now with its prompt and Canon record. I’ll decide on my phone.',
      chips: ['In use now', 'Provenance', { take: 'New Take' }],
      landed: 'Nothing goes live until you approve it',
      desc: 'Illustrative studio scene: a director compares two takes side by side on a monitor, one outlined in gold, while deciding on her phone.',
      hero: {
        kicker: 'Review · Final cut',
        titleA: 'You hold ', titleEm: 'final cut.',
        sub: 'Compare every new Take beside In use now with its prompt and Canon record — keep what lands and reject the rest.'
      },
      aspect: 16 / 9, video: 'media/review.mp4', videoSm: 'media/review-sm.mp4', poster: 'media/ring/review.webp'
    }
  ];
  var N = ITEMS.length;

  /* ============================================================ chapter geometry */
  var sections = $$('#story > section.ch');
  var story = $('#story');
  var NCH = sections.length;
  var LEN_D = [6.2, 2.05, 1.8, 3.4, 1.95, 1.75, 1.45, 1.1];
  var LEN_P = [6.0, 1.9, 1.75, 3.4, 2.05, 1.9, 1.65, 1.1];
  var SLIDE_P = [0, 0.155, 0.285, 0.415, 0.545, 0.675, 0.815];
  var PHONE = innerWidth < 760;
  var L = [], T = [], TOTAL = 0;
  function setLengths() {
    L = (PHONE ? LEN_P : LEN_D).slice();
    T = [];
    TOTAL = 0;
    for (var k = 0; k < NCH; k++) { T.push(TOTAL); TOTAL += L[k]; sections[k].style.setProperty('--len', L[k]); }
  }
  function at(k, p) { return T[k] + p * L[k]; }
  function chOf(t) { var k = 0; for (var i = 0; i < NCH; i++) if (t >= T[i] - 1e-6) k = i; return k; }
  function progOf(t, k) { return (t - T[k]) / L[k]; }
  function unit() { return story.offsetHeight / (TOTAL + 1); }
  var LABELS = ['Brain', 'Chat', 'Canon', 'Worlds', 'Final cut', 'Stack', 'Our series', 'Direct'];
  // where each chapter is read best (a link to #canon lands here)
  var REST = [0, 0.42, 0.5, 0.14, 0.42, 0.32, 0.5, 0.9];

  /* ============================================================ hero: HUD, tabs, live region */
  var heroStage = $('#heroStage'), canvas = $('#stageGl'), band = $('#heroBand'), heroCopy = $('#heroCopy'), loopHud = $('#loopHud');
  var heroKicker = $('#heroKicker'), heroTitle = $('#heroTitle'), heroSub = $('.hero-sub', heroCopy);
  var heroTag = $('#heroTag'), heroTagText = $('#heroTagText');
  var tether = $('#tether'), tetherLine = $('#tetherLine'), tetherNode = $('#tetherNode');
  var playClips = $('#playClips'), live = $('#ringLive'), cue = $('.scroll-cue');
  var hud = {
    panel: $('#hudPanel'), body: $('#hudBody'), show: $('#hudShow'), tag: $('#hudTag'),
    speaker: $('#hudSpeaker'), prompt: $('#hudPrompt'), proof: $('#hudProof'),
    chips: $('#hudChips'), landed: $('#hudLanded'), desc: $('#hudDesc')
  };
  var ctl = null, railItems = [], currentIdx = 0, userAct = false, inspect = false;
  var tv = 0, ts = 0;   // visual (3D) and text time, in viewport units

  function fillHud(i) {
    var it = ITEMS[i];
    hud.show.textContent = it.show;
    hud.tag.textContent = it.tag;
    hud.speaker.textContent = it.speaker;
    hud.prompt.textContent = '“' + it.prompt + '”';
    if (hud.proof) {
      hud.proof.textContent = it.proof || '';
      hud.proof.hidden = !it.proof;
    }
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
    heroTagText.textContent = it.slate;
  }
  var DEFAULT_HERO = ITEMS[0].hero;
  var lastHeroKey = '';
  function setHeroNodes(hc) {
    if (heroKicker) heroKicker.textContent = hc.kicker;
    if (heroTitle) {
      heroTitle.textContent = '';
      heroTitle.appendChild(d.createTextNode(hc.titleA));
      var em = d.createElement('em');
      em.textContent = hc.titleEm;
      heroTitle.appendChild(em);
    }
    if (heroSub) heroSub.textContent = hc.sub;
  }
  function fillHeroCopy(i, animateIt) {
    var hc = (ITEMS[i] && ITEMS[i].hero) || DEFAULT_HERO;
    var key = hc.kicker + '|' + hc.titleA + hc.titleEm;
    if (key === lastHeroKey) return;
    lastHeroKey = key;
    setHeroNodes(hc);
    if (animateIt && !RM && heroCopy && heroCopy.animate) {
      heroCopy.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
    }
  }
  // keep the HUD capsule and hero copy heights constant across all 7 slides so the 3D framing never jumps
  function reserveHud() {
    var topEl = $('.hud-top', hud.panel);
    if (topEl) topEl.style.minHeight = '';
    hud.panel.style.minHeight = '';
    hud.body.style.minHeight = '';
    if (heroSub) heroSub.style.minHeight = '';
    var maxT = 0, maxB = 0, maxSub = 0;
    for (var i = 0; i < N; i++) {
      fillHud(i);
      if (ITEMS[i].hero && heroSub) {
        setHeroNodes(ITEMS[i].hero);
        maxSub = Math.max(maxSub, heroSub.offsetHeight);
      }
      if (topEl) maxT = Math.max(maxT, topEl.offsetHeight);
      maxB = Math.max(maxB, hud.body.offsetHeight);
    }
    fillHud(currentIdx);
    lastHeroKey = '';
    fillHeroCopy(currentIdx, false);
    if (topEl) topEl.style.minHeight = maxT + 'px';
    hud.body.style.minHeight = maxB + 'px';
    if (heroSub && maxSub > 0) heroSub.style.minHeight = maxSub + 'px';
  }

  function announce(text) {
    live.textContent = '';
    setTimeout(function () { live.textContent = text; }, 40);
  }
  function inHero() { return tv < at(0, 0.92); }
  function onFocusChange(i) {
    if (i >= N || !inHero()) return;
    if (i === currentIdx && hud.show.textContent === ITEMS[i].show) return;
    currentIdx = i;
    fillHud(i);
    fillHeroCopy(i, true);
    hud.landed.classList.remove('is-on');
    if (!RM && hud.body.animate) hud.body.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
    railItems.forEach(function (el, k) { el.classList.toggle('is-current', k === i); });
    if (inspect) setInspectMode(false);
  }
  function onSettle(i) {
    if (i >= N || !inHero()) return;
    hud.landed.classList.add('is-on');
    if (userAct) {
      userAct = false;
      var it = ITEMS[i];
      announce(it.show + ', ' + (i + 1) + ' of ' + N + '. ' + it.speaker + ': ' + it.prompt + ' ' + it.landed + (/[.!?]$/.test(it.landed) ? '' : '.'));
    }
  }
  function go(i) {
    i = clamp(i, 0, N - 1);
    userAct = true;
    if (storyOn()) stepHeroTo(i);
    else if (railItems.length) railGo(i);
  }
  // arrow keys step between hero slides while the hero is on screen and nothing else wants them
  d.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape' && inspect) { setInspectMode(false); return; }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var a = d.activeElement;
    var free = !a || a === d.body || a === h;
    var inBand = a && heroStage.contains(a);
    if (!free && !inBand) return;
    if (!inHero() || tv > at(0, 0.88)) return;
    e.preventDefault();
    go(currentIdx + (e.key === 'ArrowRight' ? 1 : -1));
  });
  function setInspectMode(v) {
    if (!ctl || v === inspect) return;
    inspect = v;
    ctl.setInspect(v);
    heroStage.classList.toggle('is-inspect', v);
    if (v) announce('Looking closer at ' + ITEMS[currentIdx].show + '. Press Escape to step back.');
  }
  d.addEventListener('pointerdown', function (e) { if (inspect && e.target !== canvas) setInspectMode(false); });

  /* ============================================================ the stage's content: sets, alternates, tags */
  function still(src, asp, extra) { var o = { poster: src, aspect: asp || 16 / 9 }; if (extra) for (var k in extra) o[k] = extra[k]; return o; }
  var BIG = !PHONE && !COARSE;
  var IMG = {
    soundstage: still('media/closing-soundstage-960.webp'),
    shot01: still('media/canon-shot-01-960.webp'),
    shot02: still('media/canon-shot-02-960.webp'),
    master03: still(BIG ? 'media/canon-shot-02-1600.webp' : 'media/canon-shot-02-960.webp'),
    shot03: still('media/canon-shot-03-960.webp'),
    arrival: still('media/story/meridian-next-train-' + (PHONE ? 640 : 960) + '.webp'),
    establish: still('media/story/meridian-pilot-platform-' + (PHONE ? 640 : 960) + '.webp'),
    deadlockEp14: {
      aspect: 9 / 16, video: 'media/worlds/deadlock-ep14.mp4',
      videoSm: 'media/worlds/deadlock-ep14-sm.mp4', poster: 'media/worlds/deadlock-ep14.webp'
    },
    anime1: still('media/worlds/anime-ep01.webp', 16 / 9),
    anime2: {
      aspect: 16 / 9, video: 'media/worlds/anime-ep08.mp4',
      videoSm: 'media/worlds/anime-ep08-sm.mp4', poster: 'media/worlds/anime-ep08.webp', warm: true
    },
    anime3: still('media/worlds/anime-ep24.webp', 16 / 9, { warm: true }),
    sketch: still('media/sketch-cast.webp'),
    togetherCourtyard: still('media/together-courtyard.webp', 16 / 9, { warm: true }),
    solaura1: still('media/worlds/solaura-watch.webp', 16 / 9, { warm: true }),
    solaura2: {
      aspect: 16 / 9, video: 'media/worlds/solaura-fragrance.mp4',
      videoSm: 'media/worlds/solaura-fragrance-sm.mp4', poster: 'media/worlds/solaura-fragrance.webp', warm: true
    },
    solaura3: still('media/worlds/solaura-dusk.webp', 16 / 9, { warm: true }),
    meridian: still('media/ring/meridian-walk.webp'),
    station: still('media/canon-set-station-840.webp', 840 / 469),
    take04: still('media/diff-take-drift-960.webp'),
    take05: still('media/story/nadia-closeup-' + (PHONE ? 640 : 960) + '.webp'),
    table: still('media/ring/beta-family-table.webp', 540 / 957, { warm: true }),
    standoff: still('media/ring/beta-standoff.webp', 540 / 957, { warm: true }),
    hug: still('media/ring/beta-family-hug.webp', 540 / 957, { warm: true }),
    teta: still('media/story/beta-teta.webp', 540 / 957, { warm: true }),
    beta: still('media/story/beta-beta.webp', 540 / 957, { warm: true }),
    sofa: still('media/story/beta-sofa.webp', 540 / 957, { warm: true }),
    fett: still('media/story/beta-fettuccine.webp', 540 / 957, { warm: true }),
    ep02: still('media/closing-soundstage-960.webp'),
    rooftopClip: { aspect: 9 / 16, video: 'media/rooftop-hook.mp4', videoSm: 'media/rooftop-hook-sm.mp4', poster: 'media/ring/rooftop-hook.webp' },
    meridianClip: { aspect: 16 / 9, video: 'media/meridian-walk.mp4', videoSm: 'media/meridian-walk-sm.mp4', poster: 'media/ring/meridian-walk.webp' },
    elevatorClip: { aspect: 9 / 16, video: 'media/elevator-cliff.mp4', videoSm: 'media/elevator-cliff-sm.mp4', poster: 'media/ring/elevator-cliff.webp' },
    cluckmereClip: { aspect: 16 / 9, video: 'media/cluckmere-960.mp4', videoSm: 'media/cluckmere-960.mp4', poster: 'media/ring/cluckmere.webp', warm: true }
  };
  // slot 7 is the insert slot (Take 04 by default, takes no room until the story opens it)
  var STAGE_ITEMS = ITEMS.concat([still('media/diff-take-drift-960.webp', 16 / 9, { presence: 0 })]);
  var I = IMG;
  var SETS = [
    null,                                                                                                    // 0 hero
    [I.soundstage, I.meridianClip, I.shot01, I.shot02, I.shot03, I.arrival, I.establish, null],              // 1 thread
    [I.rooftopClip, I.deadlockEp14, I.elevatorClip, I.anime1, I.anime2, I.anime3, I.sketch, null],          // 2 C3 W0 Deadlock 9 + W1 Anime
    [I.cluckmereClip, I.togetherCourtyard, I.solaura1, I.anime1, I.anime2, I.anime3, I.sketch, null],       // 3 C3 W1 Anime + W2 3D Animation
    [I.cluckmereClip, I.togetherCourtyard, I.solaura1, I.solaura2, I.solaura3, I.meridian, I.sketch, null], // 4 C3 W2 3D Animation + W3 Brand
    [I.solaura2, I.solaura3, I.shot01, I.master03, I.shot03, I.meridian, I.solaura1, null],                 // 5 C4 final cut
    [I.solaura2, I.solaura3, I.shot01, I.master03, I.shot03, I.meridian, I.station, I.take05],              // 6 C5 stack: Take 05
    [I.table, I.standoff, I.hug, I.teta, I.beta, I.sofa, I.fett, I.take05],                                  // 7 C6 Beta Baby
    [null, null, null, null, null, null, null, I.ep02]                                                       // 8 C7 finale + EP 02
  ];
  // the drifted frames of the thread, revealed as alternates and healed away by the gold front
  var THREAD_ALT = ['media/story/drift-c-960.webp', null, null, 'media/canon-shot-03-960.webp', 'media/diff-take-drift-960.webp', 'media/story/drift-a-960.webp', 'media/story/drift-b-960.webp'];
  if (PHONE) THREAD_ALT = THREAD_ALT.map(function (s) { return s ? s.replace('drift-a-960', 'drift-a-640').replace('drift-b-960', 'drift-b-640').replace('drift-c-960', 'drift-c-640') : s; });
  var TAKE04_ALT = BIG ? 'media/diff-take-drift-1600.webp' : 'media/diff-take-drift-960.webp';
  var BASE_DRIFT = [0.9, 0, 0.12, 0.3, 0.45, 0.6, 0.75];
  var HEAL_ORD = [6, 0, 1, 2, 3, 4, 5];           // the order the gold front reaches each slot (S1 first, S0 last)
  var THREAD_TAG = [
    'Lost in scrollback', 'Episode 1 Bible', 'Scene drifted', 'World Bible ignored',
    'Cast drifted', 'Face changed', 'Wrong world'
  ];
  var HEALED_TAG = ['Whole show', 'World Bible · Active', 'Story memory', 'Lighting · On Canon', 'Cast · Locked', 'Place · Locked', 'Board · Ready'];
  var FORMAT_TAG = [
    { 0: 'EP 01 · Subway', 1: 'EP 14 · Safehouse', 2: 'EP 38 · Catwalk' },
    { 3: 'SC 01 · The Bar', 4: 'SC 02 · The Ambush', 5: 'SC 03 · Loaded' },
    { 6: 'Napkin sketch', 0: 'EP 01 · The Charge', 1: 'Cast together' },
    { 2: 'Drop 01 · Watch', 3: 'Drop 04 · Fragrance', 4: 'Drop 12 · Campaign' }
  ];
  var BETA_TAG = { 0: 'Dinner table · Place', 1: 'Kitchen · Place', 2: 'Living room · Place' };
  var TOK_NAME = ['Nadia', 'Meridian Station', 'World Bible'];

  /* ============================================================ director D, the visitor's layer U, the master timeline */
  var D = {}, U = { wipe: 0.5, touched: false, verdict: '', later: 0, use: 0, auto: 0, autoT: 0 };
  var CAM_D = {
    open:   { cc: 0, py: 0.42, yaw: 0, pitch: 5, dist: 3.3, fit: 0, frame: 1, fx: 0.5, fy: 0.64, sy: 0 },
    thread: { cc: 0, py: 0.4, yaw: 28, pitch: 6, dist: 3.7, fit: 0, frame: 1, fx: 0.6, fy: 0.64, sy: 0 },
    line:   { cc: 0, py: 0.4, yaw: 14, pitch: 20, dist: 1.0, fit: 3.3, frame: 1, fx: 0.56, fy: 0.7, sy: 0 },
    over:   { cc: 1, py: 0.3, yaw: 0, pitch: 62, dist: 0.4, fit: 2.3, frame: 0, fx: 0.5, fy: 0.5, sy: 0 },
    fmt:    { cc: 0, py: 0.44, yaw: 0, pitch: 2, dist: 3.55, fit: 0, frame: 1, fx: 0.70, fy: 0.64, sy: 0 },
    fmtEnd: { cc: 0, py: 0.44, yaw: 0, pitch: 2, dist: 3.45, fit: 0, frame: 1, fx: 0.69, fy: 0.65, sy: 0 },
    cut:    { cc: 0, py: 0.42, yaw: 0, pitch: 6, dist: 2.3, fit: 0, frame: 1, fx: 0.55, fy: 0.66, sy: 0 },
    stack:  { cc: 1, py: 0.2, yaw: 20, pitch: 58, dist: 0.4, fit: 2.5, frame: 0, fx: 0.5, fy: 0.5, sy: 0.1 },
    stack2: { cc: 1, py: 0.2, yaw: 28, pitch: 58, dist: 0.4, fit: 2.5, frame: 0, fx: 0.5, fy: 0.5, sy: 0.1 },
    beta:   { cc: 0, py: 0.55, yaw: 0, pitch: 6, dist: 3.9, fit: 0, frame: 1, fx: 0.72, fy: 0.7, sy: 0 },
    ep2:    { cc: 0, py: 0.55, yaw: 0, pitch: -3, dist: 3.2, fit: 0, frame: 1, fx: 0.5, fy: 0.5, sy: 0 },
    ep2b:   { cc: 0, py: 0.55, yaw: 0, pitch: -3, dist: 3.6, fit: 0, frame: 1, fx: 0.5, fy: 0.5, sy: 0 }
  };
  var CAM_P = {
    open:   { dist: 4.2, fy: 0.5 },
    thread: { yaw: 12, pitch: 22, dist: 4.6, fx: 0.5, fy: 0.48 },
    line:   { yaw: 10, pitch: 24, fit: 1.55, frame: 0, sy: -0.12 },
    over:   { pitch: 66, fit: 2.6, sy: -0.12 },
    fmt:    { pitch: 2, dist: 4.15, fx: 0.5, fy: 0.54 },
    fmtEnd: { pitch: 2, dist: 4.10, fx: 0.5, fy: 0.54 },
    cut:    { pitch: 8, dist: 3.4, fx: 0.5, fy: 0.42 },
    stack:  { pitch: 66, fit: 2.5, sy: -0.13 },
    stack2: { pitch: 66, fit: 2.5, sy: -0.13 },
    beta:   { dist: 3.8, fx: 0.5, fy: 0.46 },
    ep2:    { dist: 4.0, fy: 0.42 },
    ep2b:   { dist: 4.4, fy: 0.42 }
  };
  var CAM_FIELDS = ['cc', 'py', 'yaw', 'pitch', 'dist', 'fit', 'frame', 'fx', 'fy', 'sy'];
  function cam(name) {
    var o = {}, b = CAM_D[name], p = PHONE ? CAM_P[name] || {} : {};
    CAM_FIELDS.forEach(function (f) { o[f] = p[f] !== undefined ? p[f] : b[f]; });
    return o;
  }
  // camera keys: [chapter, progress, preset, ease]
  var CAM_KEYS = [
    [0, 0, 'open'], [1, 0.1, 'open'], [1, 0.36, 'thread', 'sine.inOut'], [1, 0.86, 'thread'],
    [2, 0.06, 'thread'], [2, 0.26, 'line', 'power2.inOut'], [2, 0.62, 'line'], [2, 0.9, 'over', 'power2.inOut'],
    [3, 0.02, 'over'], [3, 0.08, 'fmt', 'power2.inOut'], [3, 0.66, 'fmt'], [3, 0.90, 'fmtEnd', 'power1.inOut'],
    [4, 0.04, 'fmtEnd'], [4, 0.16, 'cut', 'power2.inOut'], [4, 0.98, 'cut'], [5, 0, 'stack', 'none'], [5, 0.22, 'stack'],
    [5, 0.95, 'stack2', 'none'], [6, 0.05, 'stack2'], [6, 0.35, 'beta', 'power2.inOut'], [7, 0.1, 'beta'],
    [7, 0.5, 'ep2', 'power2.inOut'], [7, 0.8, 'ep2b', 'power1.inOut']
  ];
  // scalar tracks: field -> [[chapter, progress, value | [desktop, phone], ease]]
  var TRACKS = {
    hero:      [[0, 0, 1], [0, 0.88, 1], [1, 0.1, 0, 'power2.inOut'], [4, 0.16, 0], [4, 0.3, 1, 'power2.inOut'], [4, 1, 1], [5, 0.22, 0, 'power2.inOut']],
    curl:      [[0, 0, 1], [1, 0.1, 1], [1, 0.36, 0, 'sine.inOut'], [2, 0.62, 0], [2, 0.9, 1, 'power2.inOut'],
                [3, 0.03, 1], [3, 0.10, 0.22, 'power2.inOut'], [3, 0.88, 0.22], [4, 0.08, 1, 'power2.inOut']],
    sh:        [[0, 0, 0], [0, 0.05, 0],
                [0, 0.13, 1, 'power2.inOut'], [0, 0.18, 1],
                [0, 0.26, 2, 'power2.inOut'], [0, 0.31, 2],
                [0, 0.39, 3, 'power2.inOut'], [0, 0.44, 3],
                [0, 0.52, 4, 'power2.inOut'], [0, 0.57, 4],
                [0, 0.65, 5, 'power2.inOut'], [0, 0.70, 5],
                [0, 0.78, 6, 'power2.inOut'], [0, 0.86, 6],
                [1, 0.1, 1, 'power2.inOut'], [1, 0.36, 1], [1, 0.85, 7, 'power1.inOut'], [2, 0.06, 7],
                [2, 0.26, 4, 'power2.inOut'], [2, 0.9, 4],
                [3, 0.08, 8, 'power2.inOut'], [3, 0.20, 8],
                [3, 0.26, 11, 'power2.inOut'], [3, 0.37, 11],
                [3, 0.43, 14, 'power2.inOut'], [3, 0.53, 14],
                [3, 0.59, 17, 'power2.inOut'], [5, 0.06, 17],
                [5, 0.22, 17.3, 'power2.inOut'], [5, 0.95, 18, 'none'], [6, 0.05, 18], [6, 0.35, 21, 'power2.inOut'], [7, 0.1, 21],
                [7, 0.5, 27.5, 'power2.inOut']],
    insFix:    [[7, 0.4, 0], [7, 0.82, 1]],
    focusOff:  [[2, 0.1, 0], [2, 0.3, -3], [2, 0.62, -3], [2, 0.9, 0]],
    glow:      [[0, 0, 0], [1, 0.05, 0], [1, 0.12, 0.8], [1, 0.36, 0.4], [1, 0.85, 0.3], [2, 0.1, 0], [2, 0.3, 1.2], [2, 0.62, 0.7],
                [2, 0.9, 0.4], [3, 0.12, 1], [4, 0.3, 0.6], [5, 0.22, 0.3], [6, 0.35, 1], [7, 0.3, 0.5], [7, 0.8, 0]],
    glowIns:   [[5, 0.58, 0], [5, 0.72, 1], [5, 0.92, 1], [5, 0.98, 0], [7, 0.7, 0], [7, 0.86, 1]],
    dim:       [[1, 0.2, 0], [1, 0.4, 0.32], [1, 0.95, 0.32], [2, 0.12, 0], [3, 0.02, 0], [3, 0.12, 0.25], [3, 0.86, 0.3], [3, 1, 0.4], [4, 0.15, 0.5], [4, 0.3, 0.85], [4, 1, 0.85], [5, 0.22, 0.45],
                [6, 0.05, 0.45], [6, 0.35, 0.1], [7, 0.1, 0.1], [7, 0.5, 0.45]],
    driftK:    [[1, 0.1, 0], [1, 0.36, 0.4], [1, 0.85, 1]],
    heal:      [[2, 0.4, 0], [2, 0.62, 1, 'none']],
    scrollback:[[1, 0.2, 0], [1, 0.36, 1], [2, 0.08, 1], [2, 0.24, 0]],
    warm:      [[0, 0.88, 0.35], [1, 0.05, 0.25], [1, 0.36, 0.1], [1, 0.85, 0], [2, 0.4, 0], [2, 0.62, 0.55], [3, 0.12, 0.45], [3, 0.3, 0.3],
                [3, 0.42, 0.7], [3, 0.56, 0.85], [3, 0.64, 0.85], [3, 0.78, 0.25], [3, 0.86, 0.35], [4, 0.3, 0.45], [5, 0.22, 0.5],
                [6, 0.35, 1], [7, 0.5, 0.5]],
    cold:      [[0, 0.88, 0], [1, 0.36, 0.5], [1, 0.85, 0.9], [2, 0.4, 0.9], [2, 0.62, 0], [4, 0.1, 0], [4, 0.16, 0.6], [4, 0.3, 0.2], [5, 0.22, 0]],
    energy:    [[0, 0.88, 0], [1, 0, 0.65], [1, 0.36, 0.3], [1, 0.85, 0.15], [2, 0.62, 0.5], [3, 0.12, 0.45], [4, 0.3, 0.3], [5, 0.22, 0.45],
                [6, 0.35, 0.55], [7, 0.5, 0.25]],
    exposure:  [[7, 0.1, 1], [7, 0.5, 0.94]],
    vig:       [[0, 0, 0.25], [1, 0.36, 0.45], [2, 0.62, 0.3], [3, 0.12, 0.25]],
    refl:      [[0, 0.88, [1, 0]], [1, 0.12, [1, 0]], [1, 0.36, 0], [2, 0.62, 0], [2, 0.9, [0.8, 0]], [4, 0.16, [0.8, 0]], [4, 0.3, 0],
                [6, 0.05, 0], [6, 0.35, [1, 0]], [7, 0.5, [0.6, 0]]],
    track:     [[0, 0, 0.34], [1, 0.12, 0.6], [1, 0.36, 0.9], [2, 0.9, 0.6], [3, 0.12, 0.4], [5, 0.22, 0.7], [6, 0.35, 0.4]],
    lock:      [[2, 0.4, 0], [2, 0.62, 0.7], [2, 0.9, 0.3], [3, 0.14, 0]],
    core:      [[2, 0.7, 0], [2, 0.9, 0.8], [3, 0.12, 0], [5, 0.06, 0], [5, 0.22, 1], [6, 0.05, 1], [6, 0.25, 0]],
    tokFly:    [[2, 0.2, 0], [2, 0.38, 1, 'power2.inOut']],
    tokStrip:  [[2, 0.7, 1], [2, 0.92, 0]],
    tokOn:     [[2, 0.9, 1], [3, 0.1, 1], [3, 0.22, 0], [5, 0.08, 0], [5, 0.22, 1], [6, 0.05, 1], [6, 0.2, 0]],
    ins:       [[4, 0.08, 0], [4, 0.18, 1, 'power2.out'], [4, 0.24, 1], [4, 0.32, 0, 'power2.inOut'], [5, 0.58, 0], [5, 0.7, 1, 'power2.out'],
                [5, 0.88, 1], [5, 0.98, 0], [7, 0.55, 0], [7, 0.82, 1, 'power2.out']],
    flat:      [[4, 0.16, 0], [4, 0.3, 1], [5, 0.06, 1], [5, 0.22, 0]],
    wipe:      [[4, 0.24, 0], [4, 0.38, 0.5, 'power2.inOut']],
    blur:      [[0, 0.86, 1], [1, 0.1, 1], [1, 0.24, 0.35], [7, 0.05, 0.35], [7, 0.12, 0.8], [7, 0.5, 0.8], [7, 0.6, 0.35]],
    par:       [[0, 0.88, 1], [1, 0.1, 0.4], [4, 0.16, 0.4], [4, 0.24, 0], [5, 0.22, 0], [5, 0.4, 0.4]],
    dust:      [[0, 0, 0.35], [1, 0.1, 0.2], [2, 0.62, 0.35]],
    trackP:    [[0, 0, 0], [1, 0.1, 0.5], [2, 0.62, 0.2], [5, 0.22, 0.5], [6, 0.35, 0]],
    feed:      [[2, 0.4, 0], [2, 0.62, 0.6], [2, 0.8, 0], [5, 0.22, 0.5], [5, 0.95, 0.5], [6, 0.1, 0]]
  };
  var tl = null, st = null;
  function val(v) { return Array.isArray(v) ? (PHONE ? v[1] : v[0]) : v; }
  function buildTimeline() {
    if (st) { st.kill(); st = null; }
    if (tl) { tl.kill(); tl = null; }
    tl = GS.timeline({ paused: true, defaults: { ease: 'power2.inOut' } });
    function track(field, keys) {
      keys = keys.map(function (k) { return { t: at(k[0], k[1]), v: k[2], e: k[3] }; }).sort(function (a, b) { return a.t - b.t; });
      D[field] = val(keys[0].v);
      for (var i = 1; i < keys.length; i++) {
        var a = keys[i - 1], b = keys[i], from = {}, to = {};
        from[field] = val(a.v);
        to[field] = val(b.v);
        to.duration = Math.max(0.0005, b.t - a.t);
        to.ease = b.e || 'power2.inOut';
        to.immediateRender = false;
        tl.fromTo(D, from, to, a.t);
      }
    }
    Object.keys(TRACKS).forEach(function (f) { track(f, TRACKS[f]); });
    CAM_FIELDS.forEach(function (f) {
      track(f, CAM_KEYS.map(function (k) { return [k[0], k[1], cam(k[2])[f], k[3]]; }));
    });
    tl.set({}, {}, TOTAL);
    tl.time(0);
  }

  /* ============================================================ discrete state by progress (never by callbacks) */
  function setAt(t) {
    if (t < T[1]) return 0;
    if (t < at(3, 0.02)) return 1;
    if (t < at(3, 0.29)) return 2;
    if (t < at(3, 0.46)) return 3;
    if (t < at(4, 0.02)) return 4;
    if (t < at(5, 0.4)) return 5;
    if (t < at(6, 0.05)) return 6;
    if (t < at(7, 0.1)) return 7;
    return 8;
  }
  function mediaAt(t) {
    if (t < T[1]) return 1;
    if (t < at(1, 0.6)) return 1;
    if (t < T[3]) return 0;
    if (t < T[4]) return 1;
    if (t < at(7, 0.55)) return 0;
    return 1;
  }
  function insAtOf(t) { return t < T[7] ? 3 : 6; }
  function stopOf(p) { return p < 0.23 ? 0 : p < 0.40 ? 1 : p < 0.56 ? 2 : 3; }
  var STOP_MID = [0.14, 0.31, 0.48, 0.64];
  var LEG_P = [0.22, 0.4, 0.58, 0.76, 0.95];
  function legOf(p) { for (var k = 3; k >= 0; k--) if (p >= LEG_P[k]) return k; return -1; }

  /* ============================================================ the stage: init */
  var heroFullBottom = 0, heroCompactBottom = 0, hudTop = 0, apTop = 0, railLeft = 0, hdrH = 56, portraitAmt = 0;
  function measure() {
    hdrH = header.offsetHeight || 56;
    if (heroCopy) {
      heroFullBottom = heroCopy.offsetTop + heroCopy.offsetHeight;
      var compactH = heroTitle ? heroTitle.offsetTop + heroTitle.offsetHeight : heroCopy.offsetHeight;
      var cScale = PHONE ? 0.62 : 0.68;
      heroCompactBottom = heroCopy.offsetTop - 6 + compactH * cScale;
    } else {
      heroFullBottom = hdrH + 160;
      heroCompactBottom = hdrH + 110;
    }
    hudTop = loopHud ? loopHud.offsetTop : innerHeight * 0.72;
    var ch = $('#cutStage .cut-head');
    apTop = ch ? ch.offsetTop + ch.offsetHeight + 18 : innerHeight * 0.3;
    var rail = $('#cutStage .cut-rail');
    railLeft = rail ? rail.offsetLeft : innerWidth;
  }
  function portraitAt(t) {
    if (t >= T[1]) return 0;
    var s = clamp(D.sh, 0, N - 1);
    var i0 = Math.floor(s), i1 = Math.min(N - 1, i0 + 1);
    var a0 = ITEMS[i0].aspect < 1 ? 1 : 0, a1 = ITEMS[i1].aspect < 1 ? 1 : 0;
    return lerp(a0, a1, smooth(0, 1, s - i0));
  }
  function applyHeroScale(pa) {
    if (!heroCopy) return;
    var sc = lerp(1, PHONE ? 0.62 : 0.68, pa);
    var dy = lerp(0, -6, pa);
    heroCopy.style.transform = pa > 0.001 ? 'translate3d(0,' + dy.toFixed(1) + 'px,0) scale(' + sc.toFixed(4) + ')' : '';
    if (heroSub) {
      var so = 1 - smooth(0, 0.55, pa);
      heroSub.style.opacity = pa > 0.001 ? so.toFixed(3) : '';
      heroSub.style.transform = pa > 0.001 ? 'translate3d(0,' + (-8 * smooth(0, 0.6, pa)).toFixed(1) + 'px,0)' : '';
      heroSub.style.pointerEvents = so < 0.2 ? 'none' : '';
    }
  }
  function curHeroBottom() { return lerp(heroFullBottom || (hdrH + 160), heroCompactBottom || (hdrH + 110), portraitAmt); }
  function heroBox(w, hh) {
    var topLimit = Math.max(hdrH + 24, curHeroBottom() + (w < 760 ? lerp(32, 24, portraitAmt) : lerp(40, 28, portraitAmt)));
    var floor = (hudTop || hh * 0.74) - (w < 760 ? 20 : 26);
    var availH = Math.max(135, floor - topLimit);
    if (w < 760) {
      return { cx: w / 2, floor: floor, maxW: w * 0.86, maxH: availH };
    }
    return { cx: w / 2, floor: floor, maxW: w < 1024 ? w * 0.7 : Math.min(w * 0.45, 780), maxH: availH };
  }
  function apBox(w, hh) {
    if (w < 760) {
      var pw0 = w - 24, top0 = hdrH + 30;
      return { cx: w / 2, floor: top0 + pw0 * 9 / 16, maxW: pw0, maxH: pw0 * 9 / 16 };
    }
    var pad = clamp(w * 0.04, 20, 56);
    var left = pad, right = Math.min(w - pad, railLeft - 36);
    var top = clamp(apTop, hdrH + 120, hh * 0.5), bottom = hh - 158;
    var pw = Math.min(right - left, (bottom - top) * 16 / 9), ph = pw * 9 / 16;
    return { cx: left + pw / 2, floor: top + ph, maxW: pw, maxH: ph };
  }
  function frameFor(w, hh) { return tv > T[3] + L[3] * 0.5 && tv < T[6] ? apBox(w, hh) : heroBox(w, hh); }
  function overUi(x, y) { var el = d.elementFromPoint(x, y); return !!el && el !== canvas; }

  var glShown = false;
  var glDead = false, lostT = 0;
  function glReady() {
    if (glShown || !ctl) return;
    glShown = true;
    h.classList.add('gl-ready');
  }
  var altsLoaded = false;
  function ensureThreadAlts() {
    if (altsLoaded || !ctl) return;
    altsLoaded = true;
    THREAD_ALT.forEach(function (src, i) { if (src) ctl.setAlt(i, src); });
  }
  function initStage() {
    if (!window.LoopStage || !GS || !ST || params.has('nogl') || h.classList.contains('gl-off')) return false;
    var lite = COARSE || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
    var smallVid = PHONE || (COARSE && Math.min(innerWidth, innerHeight) < 760);
    var introHold = h.classList.contains('brand-intro-pending') || h.classList.contains('brand-intro-active');
    measure();
    ctl = window.LoopStage.create(canvas, STAGE_ITEMS, {
      reduceMotion: RM,
      coarse: COARSE,
      lite: lite,
      parallax: !COARSE && !RM,
      frame: frameFor,
      strict: !params.has('forcegl'),
      smallVideo: smallVid,
      deferVideo: introHold,
      videoHost: $('#videoHost'),
      postersOnly: SAVE,
      startPaused: motion.paused,
      autoAdvance: false,
      scrollDriven: true,
      idleDelay: 4,
      blockHover: overUi,
      sets: SETS,
      insert: true,
      dprCap: 2.5
    });
    if (!ctl) return false;
    ctl.on('focus', onFocusChange);
    ctl.on('settle', onSettle);
    ctl.on('frame', onStageFrame);
    ctl.on('ready', glReady);
    // a lost context hides everything pinned to the 3D at once; if it is not back within 3 s (or its restore
    // fails), the page lays out flat, as it does without WebGL, instead of keeping sticky chapters over a still
    ctl.on('lost', function () {
      h.classList.remove('gl-ready');
      h.classList.add('gl-lost');
      glShown = false;
      clearTimeout(lostT);
      lostT = setTimeout(function () { glDead = true; enterFlat(chOf(ts)); }, 3000);
    });
    ctl.on('restored', function () {
      clearTimeout(lostT);
      h.classList.remove('gl-lost');
      if (glDead) { glDead = false; if (!mq(FLAT_MQ)) exitFlat(); }
      glReady();
    });
    ctl.on('autoplay-refused', function () { playClips.hidden = false; measure(); cacheHudRect(); ctl.invalidate(); });
    ctl.on('autoplay-ok', function () { if (!SAVE && !RM) hideClips(); });
    ctl.on('activate', function () { if (inHero()) setInspectMode(!inspect); });
    ctl.on('pick', function (i) { if (inHero() && i < N) go(i); });
    ctl.on('drag', function (on) { if (on) { userAct = true; h.classList.add('has-dragged'); } });
    setTimeout(glReady, 2600);
    if (SAVE || RM) playClips.hidden = false;
    playClips.addEventListener('click', function () {
      ctl.setMedia(true);
      if (motion.paused) motion.set(false, true);
      hideClips();
    });
    motion.on(function (p) { if (!flat) ctl.setPaused(p); });
    if (introHold) {
      var releaseIntro = function () { if (ctl) ctl.setVideoHold(false); };
      window.addEventListener('blocks-intro-ready', releaseIntro, { once: true });
      window.addEventListener('blocks-intro-done', releaseIntro, { once: true });
      setTimeout(releaseIntro, 1800);
    }
    return true;
  }

  // the button goes away once clips play; if it had focus, focus moves to the motion toggle that now controls them
  function hideClips() {
    if (playClips.hidden) return;
    if (d.activeElement === playClips) { var mt = $('.motion-fixed'); if (mt) mt.focus(); }
    playClips.hidden = true;
    measure();
    cacheHudRect();
    if (ctl) ctl.invalidate();
  }
  var railJump = null;
  function railGo(i) {
    var rail = $('#loopRail'), el = railItems[i];
    if (!el) return;
    var r = el.getBoundingClientRect(), track = rail.getBoundingClientRect();
    rail.scrollTo({ left: rail.scrollLeft + r.left - track.left + (r.width - rail.clientWidth) / 2, behavior: 'instant' });
    // Scroll snap may clamp at either edge. Keep the chosen show even if another tile is closer to center.
    railJump = rail.scrollLeft;
    currentIdx = -1;
    onFocusChange(i);
    onSettle(i);
  }
  function initRail() {
    h.classList.add('gl-off');
    initRailItems();
  }
  function initRailItems() {
    if (railItems.length) return;
    var rail = $('#loopRail');
    railItems = $$('.rail-item', rail);
    railItems[0].classList.add('is-current');
    var t = 0;
    rail.addEventListener('scroll', function () {
      clearTimeout(t);
      t = setTimeout(function () {
        if (railJump !== null && Math.abs(rail.scrollLeft - railJump) < 1) return;
        railJump = null;
        var mid = rail.getBoundingClientRect().left + rail.clientWidth / 2, best = 0, bd = 1e9;
        railItems.forEach(function (el, k) {
          var r = el.getBoundingClientRect(), dd = Math.abs(r.left + r.width / 2 - mid);
          if (dd < bd) { bd = dd; best = k; }
        });
        if (best !== currentIdx) { onFocusChange(best); onSettle(best); }
      }, 90);
    }, { passive: true });
  }

  /* ============================================================ beats, headlines, chapter chrome */
  var beats = $$('.ch [data-beat]').map(function (el) {
    var r = el.getAttribute('data-beat').split('-');
    return { el: el, ch: +el.closest('.ch').getAttribute('data-ch'), a: +r[0], b: +r[1], on: null, split: [] };
  });
  var splits = [];
  function initSplits() {
    if (!SPLIT || RM) return;
    $$('[data-split]').forEach(function (el) {
      var words = el.getAttribute('data-split') === 'words';
      var rec = { el: el, tw: null, on: false, words: words };
      var name = '';
      (function walk(n) {
        for (var c = n.firstChild; c; c = c.nextSibling) {
          if (c.nodeType === 3) name += c.nodeValue;
          else if (c.nodeName === 'BR') name += ' ';
          else if (c.nodeType === 1) walk(c);
        }
      })(el);
      name = name.replace(/\s+/g, ' ').trim();
      SPLIT.create(el, {
        type: words ? 'words' : 'lines',
        mask: words ? 'words' : 'lines',
        linesClass: 'split-line',
        autoSplit: true,
        onSplit: function (self) {
          var targets = words ? self.words : self.lines;
          // a re-split (fonts, resize) hands this tween the old one's time; it keeps playing if the beat is on
          var tw = GS.fromTo(targets, { yPercent: 115 }, {
            yPercent: 0, duration: words ? 0.85 : 0.95, ease: 'expo.out', stagger: words ? 0.06 : 0.09, paused: !rec.on,
            onComplete: function () { if (words) sweep(el); }
          });
          rec.tw = tw;
          if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', name);
          return tw;
        }
      });
      splits.push(rec);
      var host = el.closest('[data-beat]');
      var b = host && beats.filter(function (x) { return x.el === host; })[0];
      if (b) b.split.push(rec);
      else rec.hero = true;
    });
  }
  function playSplit(rec, on) {
    if (rec.on === on) return;
    rec.on = on;
    if (!rec.tw) return;
    if (on) rec.tw.restart(); else rec.tw.pause(0);
  }
  function sweep(el) {
    var ws = $$('em .word, em div', el);
    if (!ws.length || RM || motion.paused) return;
    GS.fromTo(ws, { color: '#ffe09e', textShadow: '0 0 0 rgba(255,224,158,0)' }, {
      color: '#fff8e4', textShadow: '0 0 26px rgba(255,214,140,.85)', duration: 0.45, stagger: 0.1, yoyo: true, repeat: 1, ease: 'sine.inOut',
      onComplete: function () { GS.set(ws, { clearProps: 'color,textShadow' }); }
    });
  }

  var chat = $$('#chat .msg'), msgCard = $('#msgCard'), canonChips = $$('#msgCard .canon-chip'), marks = $$('#msgText mark');
  var fmtTabs = $$('#formatTabs [role="tab"]'), fmtPanels = $$('#formatStage .format-panel');
  var stations = $$('#stations .station');
  var railLinks = $$('#chRail a[data-rail]'), railFill = $('#railFill'), railNow = $('#railNow');
  var slateText = $('#slateText');
  var cutStage = $('#cutStage'), ap = $('#aperture');
  var curCh = -1, curStop = -1, curLeg = -2, lastSlate = '', lastFill = -1;

  function setBeat(b, on) {
    if (b.on === on) return;
    b.on = on;
    keepDirty = true;
    b.el.classList.toggle('is-on', on);
    b.split.forEach(function (r) { playSplit(r, on); });
    if (b.el.classList.contains('station')) typeStation(b.el, on);
  }
  function applyBeats(t) {
    for (var i = 0; i < beats.length; i++) {
      var b = beats[i], p = progOf(t, b.ch);
      setBeat(b, p >= b.a && p < b.b);
    }
    // C1: the chat scrolls with the strip
    var p1 = progOf(t, 1), lastIn = -1;
    chat.forEach(function (m, i) { var on = p1 >= +m.getAttribute('data-at'); if (on) lastIn = i; m.classList.toggle('is-in', on); });
    chat.forEach(function (m, i) { m.classList.toggle('is-old', i < lastIn - 1); m.classList.toggle('is-recent', i >= lastIn - 1 && i <= lastIn); });
    // C2: marks light as the tokens leave them; chips lock as they land
    var p2 = progOf(t, 2);
    marks.forEach(function (m) { m.classList.toggle('is-lit', p2 > 0.18 && p2 < 0.66); });
    canonChips.forEach(function (c) { c.classList.toggle('is-in', p2 >= +c.getAttribute('data-at')); });
    msgCard.classList.toggle('is-yield', PHONE && p2 >= 0.4);
    // C3: the scroll position picks the format
    var p3 = progOf(t, 3), stop = stopOf(p3);
    if (stop !== curStop) selectFormat(stop, true);
    var lo = [0.08, 0.26, 0.43, 0.59][stop], hi = [0.20, 0.37, 0.53, 0.70][stop];
    var fill = clamp((p3 - lo) / (hi - lo), 0, 1);
    if (Math.abs(fill - lastFill) > 0.004) { lastFill = fill; fmtTabs[stop].style.setProperty('--fill', fill.toFixed(3)); }
    // C5: the packet's current leg
    var leg = legOf(progOf(t, 5));
    if (leg !== curLeg) {
      curLeg = leg;
      stations.forEach(function (s, k) { s.classList.toggle('is-hot', k === leg); s.classList.toggle('is-past', k < leg); });
      keepDirty = true;
    }
  }
  function applyChrome(t) {
    var k = chOf(t), p = progOf(t, k);
    header.classList.toggle('is-scrolled', (window.scrollY || 0) > 24);
    h.classList.toggle('at-top', t < 0.04);
    if (k !== curCh) {
      curCh = k;
      railLinks.forEach(function (a, i) {
        if (i === k) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
        a.classList.toggle('is-past', i < k);
      });
      railNow.textContent = LABELS[k];
    }
    railFill.style.transform = 'scaleX(' + clamp(t / TOTAL, 0, 1).toFixed(4) + ')';
    var s = LABELS[k];
    if (k === 2) s = p < 0.38 ? 'Brief your agent' : 'Canon locked';
    if (k === 4) s = 'Review the Take';
    if (s !== lastSlate) { lastSlate = s; slateText.textContent = s; }
    // the hero band stays pinned across all 7 scroll-driven slides, then steps aside as the loop rewinds
    var p0 = progOf(t, 0);
    var o = 1 - smooth(0.87, 0.97, p0);
    band.style.opacity = o < 1 ? o.toFixed(3) : '';
    band.style.transform = o < 1 ? 'translate3d(0,' + ((1 - o) * 18).toFixed(1) + 'px,0)' : '';
    if (band.inert !== (o < 0.5)) band.inert = o < 0.5;
    if (cue) cue.style.opacity = (1 - smooth(0.015, 0.07, p0)).toFixed(3);
    if (p0 > 0.88 && inspect) setInspectMode(false);
  }

  /* ============================================================ the tick: director + visitor -> stage */
  var lastTick = 0, lastTv = -1, uSig = '', footerTop = 1e9;
  function measureFooter() { var f = $('#siteFooter'); footerTop = f ? f.getBoundingClientRect().top + (window.scrollY || 0) : 1e9; }
  function tick() {
    var now = performance.now(), dt = Math.min(0.05, Math.max(0.001, (now - (lastTick || now)) / 1000));
    lastTick = now;
    if (RM) rmUpdate();
    else {
      tv = tl.time();
      // DOM beats follow the scroll position; only the camera eases between states.
      ts = st.progress * TOTAL;
    }
    applyBeats(ts);
    applyChrome(ts);
    if (!ctl) return;
    var S = ctl.state, P = ctl.panel, LENc = ctl.len();
    var t = tv;
    var pa = portraitAt(t);
    if (Math.abs(pa - portraitAmt) > 0.0005) {
      portraitAmt = pa;
      applyHeroScale(pa);
      ctl.invalidate();
    }

    // the visitor's autospin on our own series (pausable, stops by itself)
    var inBeta = t >= at(6, 0.4) && t < at(7, 0.05);
    // inside the chapter a pause (or the end of its 20 s) freezes the spin where it is; only leaving the chapter
    // eases it home, so Pause never turns the ring backwards
    if (inBeta) {
      if (!motion.paused && !RM && U.autoT < 20) { U.auto += dt * 0.09; U.autoT += dt; }
      else if (!motion.paused && !RM) { var whole = Math.ceil(U.auto - 1e-3); U.auto += (whole - U.auto) * Math.min(1, dt * 1.5); if (Math.abs(whole - U.auto) < 1e-4) U.auto = whole; }   // its budget spent, the spin settles forward on a whole panel
    }
    else if (U.auto !== 0) { U.auto += -U.auto * Math.min(1, dt * 2.5); if (Math.abs(U.auto) < 1e-4) U.auto = 0; }
    if (!inBeta && t < at(6, 0.3)) U.autoT = 0;

    S.hero = D.hero;
    S.interactive = t < at(0, 0.9) ? 1 : 0;
    S.curl = D.curl > 0.999 ? 1 : D.curl;
    S.seam = (t >= T[3] && t < at(4, 0.06)) ? -1 : 0.5;
    S.insAt = insAtOf(t);
    S.sh = D.sh + U.auto + (D.insFix > 0 ? D.insFix * (ctl.shOf(7) - 6.5) : 0);
    S.cc = D.cc; S.px = 0; S.py = D.py; S.pz = 0;
    S.yaw = D.yaw; S.pitch = D.pitch; S.dist = D.dist; S.fit = D.fit;
    S.frame = D.frame; S.fx = D.fx; S.fy = D.fy; S.sy = D.sy; S.sx = 0;
    S.par = D.par;
    S.scrollback = D.scrollback;
    S.dim = D.dim;
    S.warm = t < at(0, 0.9) ? -1 : D.warm;
    S.cold = D.cold; S.energy = D.energy; S.exposure = D.exposure; S.vig = D.vig;
    S.refl = D.refl; S.track = D.track; S.lock = D.lock;
    S.dust = D.dust; S.trackP = D.trackP; S.feed = D.feed;
    S.blur = D.blur;
    S.glow = 1;
    S.set = setAt(t);
    S.media = mediaAt(t);
    S.vis = footerTop - (window.scrollY || 0) > innerHeight * 0.4 ? 1 : 0;

    // per-slot drift, heal, alternates, glow, C3 world isolation
    if (!altsLoaded && t > at(0, 0.45)) ensureThreadAlts();
    var thread = t >= T[1] && t < T[3];
    var fmtAmt = smooth(at(3, 0.04), at(3, 0.14), t) * (1 - smooth(at(3, 0.96), at(4, 0.06), t));
    var healF = D.heal * 8;
    var focus = D.sh + D.focusOff;
    for (var i = 0; i < 7; i++) {
      P[i].drift = thread ? BASE_DRIFT[i] * D.driftK : 0;
      P[i].heal = thread && t >= T[2] ? clamp(healF - HEAL_ORD[i], 0, 1) : 0;
      P[i].alt = thread && THREAD_ALT[i] ? 1 : 0;
      var dd = Math.abs(wrapS(i - focus, 7));
      P[i].glow = t < T[1] - 0.2 ? 0 : clamp(D.glow * Math.max(0, 1 - dd), 0, 1);
      P[i].flat = i === 3 ? D.flat : 0;
      P[i].a = fmtAmt > 0.001 ? lerp(1, smooth(1.68, 1.12, dd), fmtAmt) : 1;
      P[i].lift = fmtAmt > 0.001 ? 0.075 * smooth(0.55, 0, dd) * fmtAmt : 0;
    }
    // final cut and the stack: Take 04 lives in slot 3's alternate; Use keeps it in place
    if (t >= T[1]) { if (t >= at(3, 0.5)) ctl.setAlt(3, TAKE04_ALT); else ctl.setAlt(3, THREAD_ALT[3]); }
    var cutOn = t >= at(4, 0.22) && t < at(5, 0.1);
    S.wipeIdx = cutOn ? 3 : -1;
    if (!U.touched) U.wipe = D.wipe;
    S.wipe = cutOn ? U.wipe : -1;
    if (t >= at(5, 0.1) && t < at(6, 0.05) && U.use > 0) P[3].alt = U.use;
    // the insert slot: Take 04 (beside the master), Take 05 (stack), EP 02 (finale)
    var later = t >= at(4, 0.32) && t < T[5] ? U.later * 0.35 : 0;
    P[7].pres = Math.max(D.ins, later);
    P[7].drift = t >= T[4] && t < T[5] ? 0.35 : 0;
    P[7].glow = D.glowIns;
    P[7].heal = 0; P[7].alt = 0; P[7].flat = 0;

    // light: ambient laps, the thread's lamp, the heal front, the C4 packet, the C5 lap
    var light = 0.45, lightU = -99;
    if (t >= at(1, 0.1) && t < at(2, 0.4)) { light = smooth(at(1, 0.1), at(1, 0.3), t); lightU = 2.2; }
    else if (t >= at(2, 0.4) && t < at(2, 0.66)) {
      var f = clamp(healF, 0, 6.999), oi = Math.floor(f), slot = (oi + 1) % 7;
      lightU = ctl.slotU(slot) + (f - oi - 0.5) * 1.47;
      light = 1;
    } else if (t >= at(4, 0.04) && t < at(4, 0.2)) {
      var pk = smooth(at(4, 0.04), at(4, 0.19), t);
      lightU = lerp(0, LENc + 1.4, pk);
      light = 1 - smooth(at(4, 0.17), at(4, 0.2), t);
    } else if (t >= at(4, 0.2) && t < at(5, 0.18)) { light = 0; lightU = 0; }
    else if (t >= at(5, 0.18) && t < at(6, 0.1)) {
      var pl = clamp((progOf(t, 5) - 0.22) / 0.73, 0, 1);
      lightU = -LENc / 2 + LENc * pl;
      light = smooth(at(5, 0.18), at(5, 0.24), t) * (1 - smooth(at(5, 0.97), at(6, 0.08), t));
    }
    S.light = light; S.lightU = lightU;
    // phone: the line is too long for a narrow screen, so the camera travels with the gold front
    if (PHONE) {
      var front = t < at(2, 0.4) ? ctl.slotU(1) : lightU;
      // after the heal the camera holds where the front stopped: worked out from the state, not from scroll history
      if (t >= at(2, 0.66)) { var hf = clamp(healF, 0, 6.999), ho = Math.floor(hf); front = ctl.slotU((ho + 1) % 7) + (hf - ho - 0.5) * 1.47; }
      var kx = smooth(at(2, 0.1), at(2, 0.3), t) * (1 - smooth(at(2, 0.66), at(2, 0.88), t));
      S.px = kx * front;
    }

    // tokens: fly from #212 to Ep 01, ride the heal front, orbit the Canon core
    if (t >= at(2, 0.18) && t < at(2, 0.95)) {
      S.tokens = smooth(0.82, 1, D.tokFly);
      S.tokStrip = D.tokStrip;
      S.tokU = D.heal > 0 && D.heal < 1 ? lightU : (D.heal >= 1 ? ctl.slotU(0) : ctl.slotU(1));
      S.tokY = 1.0;
    } else {
      S.tokens = D.tokOn;
      S.tokStrip = 0;
    }
    S.core = D.core;
    S.tokHollow = 0;

    var sg = U.wipe.toFixed(4) + U.later.toFixed(3) + U.use.toFixed(3) + U.auto.toFixed(4);
    if (t !== lastTv || sg !== uSig) { lastTv = t; uSig = sg; ctl.invalidate(); }
  }

  /* ============================================================ every rendered frame: pin the DOM to the 3D */
  var tagLayer = $('#tagLayer'), tokLayer = $('#tokLayer');
  var slOut = $('#cutStage .slate-out'), slIn = $('#cutStage .slate-in');
  var tags = [], toks = [], flies = [];
  function mk(cls, parent, html) { var e = d.createElement('div'); e.className = cls; if (html) e.innerHTML = html; parent.appendChild(e); return e; }
  for (var ti = 0; ti < 8; ti++) { var tg = mk('tag3d', tagLayer, '<span class="tag-dot"></span><span class="tag-text"></span>'); tags.push({ el: tg, txt: tg.lastChild, x: -1, y: -1, o: -1, s: '', c: '' }); }
  for (var ki = 0; ki < 3; ki++) {
    var tk = mk('tok-label', tokLayer); tk.textContent = TOK_NAME[ki]; toks.push({ el: tk, x: -1, y: -1, o: -1 });
    flies.push({ el: mk('fly-dot', tokLayer), x: -1, y: -1, o: -1 });
  }
  function place(rec, x, y, o) {
    if (Math.abs(x - rec.x) > 0.4 || Math.abs(y - rec.y) > 0.4) { rec.x = x; rec.y = y; rec.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)'; }
    if (o !== rec.o) { rec.o = o; rec.el.style.opacity = o; }
  }
  function hideTag(rec, now) {
    if (rec.o > 0) rec.fadeUntil = now + 320;
    place(rec, rec.x, rec.y, 0);
  }
  function tagText(i, t) {
    if (t < T[1]) return null;
    if (t < T[3]) {
      if (i === 7 || t < at(1, 0.08)) return null;
      var thread = t < T[2] || ctl.panel[i].heal < 0.5;
      return thread ? { s: THREAD_TAG[i], c: BASE_DRIFT[i] > 0.25 && t > at(1, 0.3) ? 'is-drift' : 'is-cold' } : { s: HEALED_TAG[i], c: '' };
    }
    if (t < T[4]) { var tb = FORMAT_TAG[stopOf(progOf(t, 3))]; return tb[i] ? { s: tb[i], c: '' } : null; }
    if (t < T[5]) return null;
    if (t < T[6]) return i === 7 ? { s: 'Take with locked references', c: '' } : null;
    if (t < T[7]) return t > at(6, 0.3) && BETA_TAG[i] ? { s: BETA_TAG[i], c: '' } : null;
    return i === 7 ? { s: 'Your studio brain', c: '' } : null;
  }
  var KEEP_SEL = '.copy, .formats-side, .msg-card, .match-line, .exit-line, .roll-line, .payoff, .cut-rail, .cut-main, .finale-inner, .station, .stack-fine';
  var keepDirty = true, keepRects = [], G = {};
  var motionPill = $('.motion-fixed'), stackHead = $('#stack .stack-head'), stackFineEl = $('#stack .stack-fine');
  var hubLabelEl = $('#hubLabel'), genLabelEl = $('#genLabel');
  var cutHeadEl = $('#cutStage .cut-head'), cutRailEl = $('#cutStage .cut-rail'), cutCtlEl = $('#cutStage .cut-controls');
  function rectOf(el) { var r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }
  // layout reads happen only after a beat, a leg, a format or the viewport changed, never every frame
  function keepOut() {
    if (!keepDirty) return keepRects;
    keepDirty = false;
    keepRects = [];
    beats.forEach(function (b) {
      if (!b.on || !b.el.matches(KEEP_SEL)) return;
      if (b.el.classList.contains('station') && innerWidth >= 760) return;   // desktop stations are placed per frame (below)
      var r = b.el.getBoundingClientRect();
      if (r.width > 0) keepRects.push({ l: r.left - 8, t: r.top - 8, r: r.right + 8, b: r.bottom + 8 });
    });
    if (motionPill && motionPill.offsetWidth) { var m = rectOf(motionPill); keepRects.push({ l: m.l - 8, t: m.t - 8, r: m.r + 8, b: m.b + 8 }); }
    G.head = stackHead.classList.contains('is-on') ? rectOf(stackHead) : null;
    G.fineTop = stackFineEl.classList.contains('is-on') ? stackFineEl.getBoundingClientRect().top : innerHeight;
    G.stH = stations.map(function (el) { return el.offsetHeight; });
    G.stW = stations[0].offsetWidth;
    G.stOn = stations.map(function (el) { return el.classList.contains('is-on'); });
    G.stRect = innerWidth < 760 ? stations.map(function (el) { return el.classList.contains('is-on') && !el.classList.contains('is-past') ? rectOf(el) : null; }) : [];
    G.cutHeadTop = cutHeadEl.getBoundingClientRect().top + 20;
    G.hubW = hubLabelEl.offsetWidth; G.hubH = hubLabelEl.offsetHeight;
    G.genW = genLabelEl.offsetWidth;
    G.slOutW = slOut.offsetWidth; G.slInW = slIn.offsetWidth;
    G.railH = cutRailEl.offsetHeight;
    G.ctlH = cutCtlEl.offsetHeight;
    return keepRects;
  }
  function hits(a, list) {
    for (var i = 0; i < list.length; i++) { var k = list[i]; if (a.l < k.r && a.r > k.l && a.t < k.b && a.b > k.t) return true; }
    return false;
  }
  var heroTagS = { x: -9, y: -9, o: -1 }, teth = { x1: 0, y1: 0, x2: 0, y2: 0, o: -1 }, capRect = null;
  function cacheHudRect() {
    var st0 = heroStage.getBoundingClientRect(), c = hud.panel.getBoundingClientRect();
    capRect = { left: c.left - st0.left, top: c.top - st0.top, width: c.width };
  }
  function onStageFrame(rect, s) {
    var t = tv, W = innerWidth, H = innerHeight;
    // C0: the focus tag and its tether to the HUD
    var calm = s.energy < 0.3 && t < at(0, 0.87) && ctl.state.hero > 0.95;
    var o = calm && rect ? 1 : 0;
    if (rect) {
      var tx = rect.left, ty = rect.top - 38;
      var minTagY = Math.max(hdrH + 6, curHeroBottom() + 8);
      if (ty < minTagY) { tx = rect.left + 12; ty = Math.max(rect.top + 12, minTagY); }
      place(heroTagS.el ? heroTagS : (heroTagS.el = heroTag, heroTagS), tx, ty, o);
    }
    var showT = o && W >= 1024 && capRect;
    var to = showT ? 1 : 0;
    if (showT) {
      var x2 = capRect.left + capRect.width / 2, y2 = capRect.top;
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

    // panel tags (at most two on a phone, nearest the front first); a tag sits on its own frame or not at all
    var now = performance.now(), cands = [];
    for (var i = 0; i < 8; i++) {
      var tt = tagText(i, t), rec = tags[i];
      if (!tt) { hideTag(rec, now); continue; }
      var r = ctl.panelRect(i);
      if (!r || !r.front || r.swap || r.alpha < 0.3 || r.right - r.left < 80 || r.bottom < 0 || r.top > H) { hideTag(rec, now); continue; }
      cands.push({ i: i, r: r, tt: tt, d: Math.abs(ctl.slotU(i)) });
    }
    cands.sort(function (a, b) { return a.d - b.d; });
    var maxTags = W < 760 ? 2 : 5, shown = 0, placed = [], ko = keepOut().concat(G.stBoxes || []), seen = [];
    var topMin = hdrH + (W < 760 ? 26 : 8);
    // a tag that is still fading out keeps its room for the length of its fade
    tags.forEach(function (rc) { if (rc.fadeUntil > now && rc.box) placed.push(rc.box); });
    cands.forEach(function (c) {
      var rec = tags[c.i], r = c.r;
      // a frame mostly covered by a nearer one is behind it: its tag would caption the wrong picture
      var area = Math.max(1, (r.right - r.left) * (r.bottom - r.top)), covered = false, x0 = r.left;
      seen.forEach(function (o) {
        var ix = Math.min(r.right, o.right) - Math.max(r.left, o.left), iy = Math.min(r.bottom, o.bottom) - Math.max(r.top, o.top);
        if (ix > 0 && iy > 0 && ix * iy > area * 0.5) covered = true;
        // the tag starts where its own frame comes out from behind the nearer one
        if (iy > 0 && x0 >= o.left - 4 && x0 < o.right) x0 = o.right + 10;
      });
      seen.push(r);
      if (covered || x0 > Math.min(r.right, W) - 60) { hideTag(rec, now); return; }
      var txt = c.tt.s, tw = txt.length * 7.3 + 36;
      if (tw > W - 16) { txt = txt.split(' · ').slice(0, 2).join(' · '); tw = txt.length * 7.3 + 36; }
      if (rec.s !== txt) { rec.s = txt; rec.txt.textContent = txt; }
      if (rec.c !== c.tt.c) { rec.el.classList.remove('is-cold', 'is-drift'); if (c.tt.c) rec.el.classList.add(c.tt.c); rec.c = c.tt.c; }
      var x = x0, y = r.top - 32;
      if (y < topMin) { x += 10; y = r.top + 10; }
      if (y < topMin) y = r.bottom - topMin > 90 ? topMin + 4 : -1;
      var vl = Math.max(x0, 0), vr = Math.min(r.right, W);
      var xc = clamp(x, 8, W - tw - 8);
      // the clamp may pull a tag inside its frame's visible part, never across onto a neighbour
      var ok = y >= 0 && shown < maxTags && vr - vl >= Math.min(150, tw * 0.6) && xc >= vl - 4 && xc <= vr - 60;
      var box = { l: xc - 6, t: y - 8, r: xc + tw + 6, b: y + 34 };
      ok = ok && !hits(box, ko) && !hits(box, placed);
      if (ok) { placed.push(box); shown++; rec.box = box; rec.fadeUntil = 0; place(rec, xc, y, Math.min(1, r.alpha)); }
      else hideTag(rec, now);
    });

    // tokens: DOM dots fly from the words of #212 into the 3D, then their names ride above them
    var tps = ctl.state.tokens > 0.01 ? ctl.tokens() : null;
    var flyOn = t >= at(2, 0.18) && t < at(2, 0.42);
    for (var k = 0; k < 3; k++) {
      var tp = tps && tps[k];
      var showLab = tp && tp.front && ctl.state.tokens > 0.6 && t >= at(2, 0.36) && t < at(2, 0.7);
      if (showLab) {
        var lw = TOK_NAME[k].length * 7 + 20, lb = { l: tp.x - 4, t: tp.y - 30, r: tp.x + lw, b: tp.y - 4 };
        if (hits(lb, placed) || hits(lb, ko)) showLab = false; else placed.push(lb);
      }
      place(toks[k], tp ? tp.x : -99, tp ? tp.y - 24 : -99, showLab ? 1 : 0);
      if (flyOn && marks[k]) {
        var mrk = marks.filter(function (m) { return +m.getAttribute('data-tok') === k; })[0];
        var mr = mrk.getBoundingClientRect();
        var e = clamp(D.tokFly, 0, 1), dst = ctl.tokens()[k];
        var x0 = mr.left + mr.width / 2, y0 = mr.top + mr.height / 2;
        var xx = lerp(x0, dst ? dst.x : x0, e), yy = lerp(y0, dst ? dst.y : y0, e) - Math.sin(e * Math.PI) * 60;
        place(flies[k], xx, yy, e > 0.01 && e < 0.97 ? 1 : 0);
      } else place(flies[k], flies[k].x, flies[k].y, 0);
    }

    // C4: the aperture sits exactly on Master 03 (slot 3); controls and rail follow it
    if (t >= at(4, 0.2) && t < T[5] + 0.2) {
      var ar = ctl.panelRect(3);
      if (ar) {
        cutStage.style.setProperty('--ax', ar.left.toFixed(1) + 'px');
        cutStage.style.setProperty('--ay', ar.top.toFixed(1) + 'px');
        cutStage.style.setProperty('--aw', (ar.right - ar.left).toFixed(1) + 'px');
        cutStage.style.setProperty('--ah', (ar.bottom - ar.top).toFixed(1) + 'px');
        if (W < 760) {
          keepOut();
          var crTop = ar.bottom + 12 + (G.ctlH || 90) + 10;
          cutStage.style.setProperty('--cr-top', crTop.toFixed(1) + 'px');
          cutRailEl.classList.toggle('is-squeezed', crTop + G.railH > G.cutHeadTop - 8);
        }
      }
    }
    // C4: the outgoing slate rides the packet of light, the incoming one sits on Take 04
    if (t >= T[4] - 0.05 && t < at(4, 0.36)) {
      var s7 = ctl.panelRect(7);
      keepOut();
      var lp = ctl.state.light > 0.05 ? ctl.trackPoint(Math.max(0, ctl.state.lightU), 0, 0.15) : null;
      if (lp) { slOut.style.setProperty('--msx', clamp(lp.x - 90, 12, W - G.slOutW - 12).toFixed(1) + 'px'); slOut.style.setProperty('--msy', clamp(lp.y + 16, hdrH + 40, H - 60).toFixed(1) + 'px'); }
      if (s7 && s7.alpha > 0.05) { slIn.style.setProperty('--msx', clamp(s7.left, 12, W - G.slInW - 12).toFixed(1) + 'px'); slIn.style.setProperty('--msy', clamp(s7.top - 40, hdrH + 40, H - 60).toFixed(1) + 'px'); }
    }

    // C5: stations at the ring's compass points, the hub on the core, generators outside the rim
    if (!(t >= at(5, 0) && t < T[6] + 0.2)) G.stBoxes = null;
    if (t >= at(5, 0) && t < T[6] + 0.2) {
      var LENc = ctl.len(), stBoxes = [];
      keepOut();
      if (W >= 760) {
        var sw = G.stW || 250, cp0 = ctl.core(), cols = { '-1': [], '1': [] };
        stations.forEach(function (sEl, k) {
          var u = -LENc / 2 + LENc * (0.09 + 0.18 * k) / 0.73;
          var pt = ctl.trackPoint(u, 0.95, 0);
          if (!pt) return;
          var side = cp0 && pt.x < cp0.x ? -1 : 1;
          var cx = side < 0 ? Math.min(pt.x - 150, W / 2 - 340) : Math.max(pt.x + 150, W / 2 + 340);
          cx = clamp(cx, sw / 2 + 16, W - sw / 2 - 110);   // clear of the chapter rail on the right
          cols[side].push({ k: k, cx: cx, cy: pt.y, h: G.stH[k] || 160, on: G.stOn[k] });
        });
        var fineTop = Math.min(G.fineTop, H) - 14;
        [-1, 1].forEach(function (side) {
          var col = cols[side].sort(function (a, b) { return a.cy - b.cy; });
          col.forEach(function (c) {
            var under = G.head && c.cx + sw / 2 > G.head.l - 12 && c.cx - sw / 2 < G.head.r + 12;
            c.lo = under ? G.head.b + 16 : hdrH + 20;
          });
          // top-down: no card above its floor or on the card before it; bottom-up: none past the export line
          var prevB = -1e9;
          col.forEach(function (c) { if (!c.on) return; c.top = Math.max(c.cy - c.h / 2, c.lo, prevB + 14); prevB = c.top + c.h; });
          var nextT = fineTop;
          for (var j = col.length - 1; j >= 0; j--) { var c = col[j]; if (!c.on) continue; if (c.top + c.h > nextT) c.top = Math.max(c.lo, nextT - c.h); nextT = c.top - 14; }
          col.forEach(function (c) {
            if (c.top === undefined) c.top = clamp(c.cy - c.h / 2, c.lo, fineTop - c.h);
            stations[c.k].style.setProperty('--sx', c.cx.toFixed(1) + 'px');
            stations[c.k].style.setProperty('--sy', c.top.toFixed(1) + 'px');
            if (c.on) stBoxes.push({ l: c.cx - sw / 2 - 8, t: c.top - 8, r: c.cx + sw / 2 + 8, b: c.top + c.h + 8 });
          });
        });
      } else G.stRect.forEach(function (r) { if (r) stBoxes.push({ l: r.l - 8, t: r.t - 8, r: r.r + 8, b: r.b + 8 }); });
      var cp = ctl.core(), hub = hubLabelEl, gen = genLabelEl;
      var ly = 0;
      if (cp) {
        ly = cp.y + (W < 760 ? 26 : 34);
        if (W < 760 && G.head) ly = Math.max(ly, G.head.b + 34);
        hub.style.setProperty('--lx', cp.x.toFixed(1) + 'px'); hub.style.setProperty('--ly', ly.toFixed(1) + 'px');
      }
      // the generators' pill: on the rim if that is free, else beside station 02, else not at all
      var ug = -LENc / 2 + LENc * 0.27 / 0.73, gw = G.genW / 2 + 12, gh = 16;
      var blockers = stBoxes.concat(G.head ? [{ l: G.head.l, t: G.head.t, r: G.head.r, b: G.head.b }] : []);
      if (cp && G.hubW) blockers.push({ l: cp.x - G.hubW / 2 - 6, t: ly - G.hubH / 2 - 6, r: cp.x + G.hubW / 2 + 6, b: ly + G.hubH / 2 + 6 });
      var tries = [ctl.trackPoint(ug, 2.2, 0.3), ctl.trackPoint(ug, 1.4, 0.3), ctl.trackPoint(ug, 3.2, 0.3)];
      var gx = -999, gy = -999;
      for (var gi = 0; gi < tries.length; gi++) {
        var q = tries[gi];
        if (!q) continue;
        var qx = clamp(q.x, gw, W - gw), qy = clamp(q.y, hdrH + 40, H - 40);
        if (!hits({ l: qx - gw, t: qy - gh, r: qx + gw, b: qy + gh }, blockers)) { gx = qx; gy = qy; break; }
      }
      G.stBoxes = stBoxes;
      gen.style.visibility = gx < -900 ? 'hidden' : '';
      if (gx > -900) { gen.style.setProperty('--lx', gx.toFixed(1) + 'px'); gen.style.setProperty('--ly', gy.toFixed(1) + 'px'); }
    }
  }

  /* ============================================================ C3: the formats tablist */
  function selectFormat(i, fromScroll) {
    curStop = i;
    fmtTabs.forEach(function (b, k) {
      var on = k === i;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
      if (!on) b.style.removeProperty('--fill');
    });
    fmtPanels.forEach(function (p, k) {
      var on = k === i;
      if (on && p.hidden) { p.hidden = false; p.classList.remove('is-entering'); void p.offsetWidth; if (!RM) p.classList.add('is-entering'); }
      else if (!on) p.hidden = true;
      p.classList.toggle('is-active', on);
    });
    lastFill = -1;
    keepDirty = true;
  }
  function goFormat(i) {
    i = clamp(i, 0, 3);
    if (storyOn()) {
      navUntil = performance.now() + (RM ? 150 : 900);
      fmtLockUntil = performance.now() + 520;
      smoothScrollY(Math.round(at(3, STOP_MID[i]) * unit()), 460);
    } else selectFormat(i, false);
  }
  fmtTabs.forEach(function (b, i) { b.addEventListener('click', function () { goFormat(i); }); });
  var fmtPrev = $('#fmtPrev'), fmtNext = $('#fmtNext');
  if (fmtPrev) fmtPrev.addEventListener('click', function () { goFormat((curStop + 3) % 4); });
  if (fmtNext) fmtNext.addEventListener('click', function () { goFormat((curStop + 1) % 4); });
  $('#formatTabs').addEventListener('keydown', function (e) {
    var i = fmtTabs.indexOf(d.activeElement), n = null;
    if (i < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % 4;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i + 3) % 4;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = 3;
    if (n === null) return;
    e.preventDefault();
    fmtTabs[n].focus();
    goFormat(n);
  });

  /* ============================================================ C4: the human final cut */
  (function initCut() {
    var line = $('#apLine');
    var status = $('#cutStatus'), refs = $$('.ref[data-missing]');
    var capL = $('.ap-cap.left', ap), capR = $('.ap-cap.right', ap);
    var confirmBox = $('#apConfirm'), yes = $('#apConfirmYes'), no = $('#apConfirmNo');
    var resetBtn = $('#verdictReset'), verdicts = $$('[data-verdict]'), useBtn = $('[data-verdict="use"]');
    var IDLE = status.innerHTML, CAP_L = capL.textContent, CAP_R = capR.innerHTML;
    var shown = -1;
    function show(v) {
      var pc = clamp(v, 0, 1) * 100;
      if (Math.abs(pc - shown) < 0.05) return;
      shown = pc;
      ap.style.setProperty('--wipe', pc.toFixed(2) + '%');
      var r = Math.round(pc);
      line.setAttribute('aria-valuenow', r);
      line.setAttribute('aria-valuetext', 'Take 04 covers ' + r + '% of the frame');
      var drift = pc > 55;
      refs.forEach(function (el) { el.classList.toggle('is-drifting', drift); });
      capL.style.opacity = pc < 9 ? 0 : '';
      capR.style.opacity = pc > 91 ? 0 : '';
    }
    function setWipe(v) { U.touched = true; U.wipe = clamp(v, 0, 1); show(U.wipe); if (ctl) ctl.invalidate(); }
    var wtw = null;
    function tweenTo(v, ms) {
      if (wtw) wtw.kill();
      U.touched = true;
      if (RM || !ms || !GS) { setWipe(v); return; }
      wtw = GS.to(U, { wipe: v, duration: ms / 1000, ease: 'power3.inOut', onUpdate: function () { show(U.wipe); if (ctl) ctl.invalidate(); } });
    }
    // the stage keeps the DOM hairline in step while the visitor hasn't touched it
    GS && GS.ticker.add(function () { if (!U.touched) show(U.wipe); });

    var dragId = null, sx = 0, sy = 0, axis = '';
    function fromPointer(e) {
      var r = ap.getBoundingClientRect();
      setWipe((e.clientX - r.left) / r.width);
    }
    function begin(e) {
      ap.classList.add('is-dragging');
      try { ap.setPointerCapture(e.pointerId); } catch (er) { /* noop */ }
      if (wtw) wtw.kill();
      fromPointer(e);
    }
    ap.addEventListener('pointerdown', function (e) {
      if (e.button || confirmBox.contains(e.target) || ap.classList.contains('is-decided')) return;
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
        tweenTo((e.clientX - r.left) / r.width, 420);
      }
      dragId = null;
      ap.classList.remove('is-dragging');
    }
    ap.addEventListener('pointerup', end);
    ap.addEventListener('pointercancel', end);
    line.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 0.1 : 0.05, v = null, w = U.wipe;
      switch (e.key) {
        case 'ArrowLeft': case 'ArrowDown': v = w - step; break;
        case 'ArrowRight': case 'ArrowUp': v = w + step; break;
        case 'PageDown': v = w - 0.1; break;
        case 'PageUp': v = w + 0.1; break;
        case 'Home': v = 0; break;
        case 'End': v = 1; break;
      }
      if (v === null) return;
      e.preventDefault();
      if (wtw) wtw.kill();
      setWipe(v);
    });

    function choose(kind) {
      U.verdict = kind;
      verdicts.forEach(function (b) { b.classList.toggle('is-chosen', b.dataset.verdict === kind); });
      resetBtn.hidden = false;
      capR.innerHTML = CAP_R;
      if (kind === 'reject') {
        tweenTo(0, 700);
        capL.textContent = 'Rejected · Take 04';
        status.textContent = 'Take 04 rejected. Master 03 stays in use.';
      } else if (kind === 'later') {
        tweenTo(0, 700);
        capL.textContent = 'Kept for later · Take 04';
        status.textContent = 'Take 04 kept for later. Master 03 stays in use until you decide.';
      } else {
        tweenTo(1, 800);
        capL.textContent = 'In use · Take 04 · your call';
        status.textContent = 'Take 04 is in use, by your call, with its prompt and references on record.';
      }
      var later = kind === 'later' ? 1 : 0, use = kind === 'use' ? 1 : 0;
      if (GS && !RM) { GS.to(U, { later: later, use: use, duration: 0.6, ease: 'power3.inOut' }); } else { U.later = later; U.use = use; }
    }
    function closeConfirm() { confirmBox.hidden = true; useBtn.focus(); }
    verdicts.forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.verdict === 'use') { confirmBox.hidden = false; no.focus(); return; }
        confirmBox.hidden = true;
        choose(b.dataset.verdict);
      });
    });
    yes.addEventListener('click', function () { confirmBox.hidden = true; choose('use'); useBtn.focus(); });
    no.addEventListener('click', closeConfirm);
    confirmBox.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); closeConfirm(); }
    });
    // the question is about Take 04 only: Tab or a click elsewhere puts it away; Escape anywhere in the cut does too
    confirmBox.addEventListener('focusout', function (e) {
      if (!confirmBox.hidden && e.relatedTarget && !confirmBox.contains(e.relatedTarget)) confirmBox.hidden = true;
    });
    $('#cutStage .cut-main').addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !confirmBox.hidden) { e.stopPropagation(); closeConfirm(); }
    });
    resetBtn.addEventListener('click', function () {
      U.verdict = '';
      verdicts.forEach(function (b) { b.classList.remove('is-chosen'); });
      resetBtn.hidden = true;
      confirmBox.hidden = true;
      capL.textContent = CAP_L;
      capR.innerHTML = CAP_R;
      status.innerHTML = IDLE;
      if (GS && !RM) GS.to(U, { later: 0, use: 0, duration: 0.5, ease: 'power3.inOut' }); else { U.later = 0; U.use = 0; }
      tweenTo(0.5, 600);
      if (wtw) wtw.eventCallback('onComplete', function () { U.touched = false; });
      else U.touched = false;
      verdicts[0].focus();
    });
    show(0.5);
  })();

  /* ============================================================ C5: typed lines on the stations */
  function typeStation(el, on) {
    var p = $('.st-type', el);
    if (!p) return;
    var full = p.getAttribute('data-type') || '';
    var out = $('.typed', p);
    if (!out) { out = d.createElement('span'); out.className = 'typed'; out.setAttribute('aria-hidden', 'true'); p.appendChild(out); }
    if (out._tw) out._tw.kill();
    if (!on) { out.textContent = ''; return; }
    if (RM || motion.paused || !GS) { out.textContent = full; return; }
    var o = { n: 0 };
    out._tw = GS.to(o, { n: full.length, duration: Math.min(1.6, full.length * 0.028), ease: 'none', delay: 0.25, onUpdate: function () { out.textContent = full.slice(0, Math.round(o.n)); } });
  }

  /* ============================================================ navigation: anchors, rail, focus */
  function storyOn() { return !!(ctl && tl && !flat); }
  var stepRaf = 0, stepActiveIdx = -1, heroLockUntil = 0, fmtLockUntil = 0;
  function cancelStepTween() {
    if (stepRaf) { cancelAnimationFrame(stepRaf); stepRaf = 0; }
    stepActiveIdx = -1;
  }
  function smoothScrollY(targetY, durMs, nextIdx) {
    cancelStepTween();
    if (RM) { window.scrollTo(0, targetY); return; }
    var startY = window.scrollY || 0;
    var diff = targetY - startY;
    if (Math.abs(diff) < 2) { window.scrollTo(0, targetY); return; }
    if (nextIdx !== undefined) stepActiveIdx = nextIdx;
    var t0 = performance.now(), dur = durMs || 460;
    function frame(now) {
      var p = clamp((now - t0) / dur, 0, 1);
      var e = 1 - Math.pow(1 - p, 3);
      window.scrollTo(0, Math.round(startY + diff * e));
      if (p < 1) stepRaf = requestAnimationFrame(frame);
      else { stepRaf = 0; stepActiveIdx = -1; }
    }
    stepRaf = requestAnimationFrame(frame);
  }
  function scrollToT(t, smoothIt) {
    cancelStepTween();
    var y = Math.round(t * unit());
    window.scrollTo({ top: y, behavior: smoothIt && !RM ? 'smooth' : 'instant' });
  }
  function heroGateY() { return Math.round(at(0, 0.89) * unit()); }
  function inHeroGate() {
    if (!storyOn() || RM || !drawer.hidden) return false;
    return (window.scrollY || 0) <= heroGateY();
  }
  function inFormatsGate() {
    if (!storyOn() || RM || !drawer.hidden) return false;
    var u = Math.max(1, unit()), y = window.scrollY || 0;
    return y >= Math.round(at(3, 0.04) * u) && y <= Math.round(at(3, 0.70) * u);
  }
  function fmtSlideIdx() {
    var u = Math.max(1, unit());
    var p3 = clamp(((window.scrollY || 0) / u - T[3]) / L[3], 0, 1);
    return stopOf(p3);
  }
  function stepFormat(dir, allowExit) {
    var cur = fmtSlideIdx(), next = cur + dir;
    if (next < 0) {
      if (!allowExit) return false;
      fmtLockUntil = performance.now() + 580;
      smoothScrollY(Math.round(at(2, 0.86) * unit()), 480);
      return true;
    }
    if (next > 3) {
      if (!allowExit) return false;
      fmtLockUntil = performance.now() + 580;
      smoothScrollY(Math.round(at(4, 0.28) * unit()), 480);
      return true;
    }
    goFormat(next);
    return true;
  }
  function heroSlideIdx() {
    if (stepActiveIdx >= 0) return stepActiveIdx;
    var p0 = clamp(((window.scrollY || 0) / Math.max(1, unit())) / L[0], 0, 1);
    var best = 0, bd = 1e9;
    for (var i = 0; i < N; i++) {
      var dd = Math.abs(p0 - SLIDE_P[i]);
      if (dd < bd) { bd = dd; best = i; }
    }
    return best;
  }
  function stepHeroTo(idx) {
    idx = clamp(idx, 0, N - 1);
    heroLockUntil = performance.now() + 560;
    smoothScrollY(Math.round(at(0, SLIDE_P[idx]) * unit()), 460, idx);
  }
  function stepHero(dir) {
    var cur = heroSlideIdx();
    var next = cur + dir;
    if (next < 0) return false;
    if (next >= N) {
      heroLockUntil = performance.now() + 620;
      smoothScrollY(Math.round(at(1, 0.05) * unit()), 520, N);
      return true;
    }
    userAct = true;
    stepHeroTo(next);
    return true;
  }
  (function initHeroStepPacer() {
    var tStartX = 0, tStartY = 0, tMode = '', tConsumed = false;
    function ignoreTarget(el) {
      if (!el || !el.closest) return false;
      return !!el.closest('#drawer, #siteHeader, .gm-review-dock, button, a, input, select, textarea');
    }
    window.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1 || ignoreTarget(e.target)) { tMode = ''; tConsumed = false; return; }
      tMode = inHeroGate() ? 'hero' : (inFormatsGate() ? 'fmt' : '');
      if (!tMode) { tConsumed = false; return; }
      tStartX = e.touches[0].clientX;
      tStartY = e.touches[0].clientY;
      tConsumed = false;
    }, { passive: true });
    window.addEventListener('touchmove', function (e) {
      if (!tMode || e.touches.length !== 1) return;
      if (tConsumed) { if (e.cancelable) e.preventDefault(); return; }
      var dx = e.touches[0].clientX - tStartX;
      var dy = e.touches[0].clientY - tStartY;
      var ax = Math.abs(dx), ay = Math.abs(dy);
      if (ax < 6 && ay < 6) return;
      var horiz = ax > ay;
      var dir = horiz ? (dx < 0 ? 1 : -1) : (dy < 0 ? 1 : -1);
      if (tMode === 'hero') {
        if (dir < 0 && heroSlideIdx() === 0 && !horiz) { tMode = ''; return; }
        if (e.cancelable) e.preventDefault();
        if (ay < 22 && ax < 28) return;
        tConsumed = true;
        if (performance.now() >= heroLockUntil) stepHero(dir);
      } else if (tMode === 'fmt') {
        if (e.cancelable) e.preventDefault();
        if (horiz ? ax < 26 : ay < 24) return;
        tConsumed = true;
        if (performance.now() >= fmtLockUntil) stepFormat(dir, !horiz);
      }
    }, { passive: false });
    function endTouch() { tMode = ''; tConsumed = false; }
    window.addEventListener('touchend', endTouch, { passive: true });
    window.addEventListener('touchcancel', endTouch, { passive: true });

    // Desktop horizontal drag directly on the stage during C3 (Worlds)
    var mdId = null, mdX = 0, mdY = 0, mdDone = false;
    window.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !inFormatsGate() || ignoreTarget(e.target)) return;
      mdId = e.pointerId; mdX = e.clientX; mdY = e.clientY; mdDone = false;
    });
    window.addEventListener('pointermove', function (e) {
      if (mdId === null || e.pointerId !== mdId || mdDone) return;
      var dx = e.clientX - mdX, dy = e.clientY - mdY;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        mdDone = true;
        if (performance.now() >= fmtLockUntil) stepFormat(dx < 0 ? 1 : -1, false);
      }
    });
    window.addEventListener('pointerup', function (e) { if (e.pointerId === mdId) mdId = null; });
    window.addEventListener('pointercancel', function (e) { if (e.pointerId === mdId) mdId = null; });

    var lastWheelT = 0, lastWheelAbs = 0, wheelAccum = 0, wheelDir = 0;
    window.addEventListener('wheel', function (e) {
      if (e.ctrlKey || ignoreTarget(e.target)) return;
      var mode = inHeroGate() ? 'hero' : (inFormatsGate() ? 'fmt' : '');
      if (!mode) return;
      var horiz = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      var raw = horiz ? e.deltaX : e.deltaY;
      var abs = Math.abs(raw);
      if (abs < 4) return;
      var dir = raw > 0 ? 1 : -1;
      if (mode === 'hero' && dir < 0 && heroSlideIdx() === 0) return;
      e.preventDefault();
      var now = performance.now();
      var gap = now - lastWheelT;
      var isInertia = gap < 95 && abs <= lastWheelAbs * 1.18;
      lastWheelT = now;
      lastWheelAbs = abs;
      var lock = mode === 'hero' ? heroLockUntil : fmtLockUntil;
      if (now < lock || isInertia) { wheelAccum = 0; return; }
      if (gap > 180 || dir !== wheelDir) { wheelAccum = 0; wheelDir = dir; }
      wheelAccum += abs;
      if (wheelAccum >= 18) {
        wheelAccum = 0;
        if (mode === 'hero') stepHero(dir);
        else stepFormat(dir, !horiz);
      }
    }, { passive: false });
  })();
  var CH_BY_ID = {};
  sections.forEach(function (s, k) { CH_BY_ID[s.id] = k; });
  CH_BY_ID.shift = CH_BY_ID.thread;
  CH_BY_ID['workspace-demo'] = CH_BY_ID.thread;
  d.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || !storyOn()) return;
    var id = a.getAttribute('href').slice(1);
    var k = CH_BY_ID[id];
    if (k === undefined && id !== 'main') return;
    e.preventDefault();
    if (id === 'main') k = 0;
    var smoothNav = !!a.closest('.hero-ctas');
    var target = id === 'main' ? $('#main') : sections[k];
    var heading = $$('h1, h2', target).filter(function (hh) { return hh.getClientRects().length > 0; })[0] || target;
    if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
    // focus moves first (announced at once); the focus-follows-scroll rule stands aside while the page travels
    navUntil = performance.now() + (smoothNav && !RM ? 1600 : 150);
    if (!drawer.hidden) setDrawer(false);
    heading.focus({ preventScroll: true });
    scrollToT(at(k, REST[k]), smoothNav);
    if (history.replaceState) history.replaceState(null, '', '#' + (id === 'main' ? 'loop' : sections[k].id));
  });
  // keyboard focus inside a hidden beat brings its moment on screen
  var navUntil = 0;
  d.addEventListener('focusin', function (e) {
    if (!storyOn() || performance.now() < navUntil) return;
    var el = e.target, sec = el.closest && el.closest('#story .ch');
    if (!sec) return;
    var k = +sec.getAttribute('data-ch');
    var host = el.closest('[data-beat]');
    var want;
    if (host) {
      var r = host.getAttribute('data-beat').split('-'), a = +r[0], b = Math.min(1, +r[1]);
      var p = progOf(ts, k), fti = fmtTabs.indexOf(el);
      if (k === chOf(ts) && p >= a && p < b && (fti < 0 || stopOf(p) === fti)) return;
      want = at(k, Math.min(a + 0.04, (a + b) / 2));
      if (host.classList.contains('cut-main') || host.classList.contains('cut-rail')) want = at(4, 0.42);
      var fi = fmtTabs.indexOf(el);
      if (fi >= 0) want = at(3, STOP_MID[fi]);
    } else if (k === 0) {
      if (tv < at(0, 0.88)) return;
      want = 0;
    } else return;
    scrollToT(want, false);
  });

  /* ============================================================ reduced motion: the 3D snaps between key states */
  var rmKeys = null, rmCur = -1, rmTimer = 0;
  function buildRmKeys() {
    rmKeys = [
      [0, 0], [at(0, 0.12), at(0, 0.155)], [at(0, 0.25), at(0, 0.285)], [at(0, 0.38), at(0, 0.415)],
      [at(0, 0.51), at(0, 0.545)], [at(0, 0.64), at(0, 0.675)], [at(0, 0.77), at(0, 0.815)],
      [at(1, 0), at(1, 0.4)], [at(1, 0.5), at(1, 0.85)], [at(2, 0), at(2, 0.34)], [at(2, 0.45), at(2, 0.64)],
      [at(2, 0.66), at(2, 0.92)], [at(3, 0), at(3, 0.14)], [at(3, 0.24), at(3, 0.31)], [at(3, 0.41), at(3, 0.48)],
      [at(3, 0.57), at(3, 0.64)], [at(4, 0), at(4, 0.42)], [at(5, 0), at(5, 0.4)], [at(5, 0.56), at(5, 0.8)],
      [at(6, 0), at(6, 0.42)], [at(7, 0), at(7, 0.88)]
    ];
  }
  function rmUpdate() {
    ts = clamp((window.scrollY || 0) / uKnown, 0, TOTAL);
    if (!tl) { tv = ts; return; }
    var k = 0;
    for (var i = 0; i < rmKeys.length; i++) if (ts >= rmKeys[i][0]) k = i;
    if (k === rmCur) return;
    var first = rmCur < 0;
    rmCur = k;
    var to = rmKeys[k][1];
    if (first) { tl.time(to); tv = to; return; }
    clearTimeout(rmTimer);
    h.style.setProperty('--dip', '1');
    rmTimer = setTimeout(function () {
      tl.time(to); tv = to;
      if (ctl) ctl.invalidate();
      h.style.setProperty('--dip', '0');
    }, 200);
  }

  /* ============================================================ very short screens (a phone on its side): the flat page */
  // Under 500px of height the sticky chapters cannot hold their copy and the 3D together, so the page lays out
  // flat (the same layout as without WebGL) and comes back to the story when the screen is tall again.
  var FLAT_MQ = '(max-height: 500px)', flat = false;
  function enterFlat(k) {
    if (flat || !ctl) return;
    flat = true;
    GS.ticker.remove(tick);
    if (st) { st.kill(); st = null; }
    ctl.setPaused(true);
    if (inspect) setInspectMode(false);
    if (!drawer.hidden) setDrawer(false);
    h.classList.add('gl-off', 'is-flat');
    band.style.opacity = ''; band.style.transform = ''; band.inert = false;
    portraitAmt = 0; applyHeroScale(0);
    splits.forEach(function (r) { if (r.tw) r.tw.progress(1).pause(); });
    initRailItems();
    railItems.forEach(function (el, i) { el.classList.toggle('is-current', i === currentIdx); });
    selectFormat(curStop < 0 ? 0 : curStop, false);
    requestAnimationFrame(function () {
      if (k > 0) sections[k].scrollIntoView({ behavior: 'instant' });
      else window.scrollTo({ top: 0, behavior: 'instant' });
    });
  }
  function exitFlat() {
    if (!flat) return;
    var k = 0, y = innerHeight * 0.3;
    sections.forEach(function (sec, i) { if (sec.getBoundingClientRect().top <= y) k = i; });
    flat = false;
    h.classList.remove('gl-off', 'is-flat');
    beats.forEach(function (b) { b.on = null; });
    splits.forEach(function (r) { if (!r.hero) r.on = null; });
    curCh = -1; curLeg = -2; keepDirty = true;
    rebuild();
    GS.ticker.add(tick);
    ctl.setPaused(motion.paused);
    ST.refresh();
    scrollToT(at(k, REST[k]), false);
    ctl.invalidate();
  }
  // without the story's tick the header still learns that the page has scrolled
  window.addEventListener('scroll', function () { if (flat || !ctl) header.classList.toggle('is-scrolled', (window.scrollY || 0) > 24); }, { passive: true });

  /* ============================================================ boot */
  function start() {
    setLengths();
    fillHud(0);
    reserveHud();
    var ok = initStage();
    if (!ok) { initRail(); selectFormat(0, false); return; }
    cacheHudRect();
    h.style.scrollBehavior = 'auto';
    if (ST.config) ST.config({ ignoreMobileResize: true });
    initSplits();
    rebuild();
    GS.ticker.add(tick);
    window.addEventListener('resize', onResize);
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { reserveHud(); measure(); cacheHudRect(); if (ctl) ctl.invalidate(); });
    // heading of the hero arrives on load
    splits.forEach(function (r) { if (r.hero) playSplit(r, true); });
    // a deep link lands on the chapter's best moment
    var id = location.hash.slice(1);
    var deep = CH_BY_ID[id] !== undefined && CH_BY_ID[id] > 0 ? CH_BY_ID[id] : 0;
    if (mq(FLAT_MQ)) enterFlat(deep);
    else if (deep) setTimeout(function () { if (!flat) scrollToT(at(deep, REST[deep]), false); }, 60);
    if (params.has('debug')) window.__story = { D: D, U: U, tl: function () { return tl; }, ctl: ctl, at: at, T: function () { return T; }, go: function (t) { scrollToT(t, false); } };
  }
  function rebuild() {
    buildTimeline();
    if (RM) { buildRmKeys(); rmCur = -1; }
    else {
      st = ST.create({
        trigger: story,
        start: 'top top',
        end: function () { return '+=' + Math.round(TOTAL * unit()); },
        scrub: COARSE ? 0.18 : 0.25,
        animation: tl,
        invalidateOnRefresh: true
      });
    }
    uKnown = unit();
    measureFooter();
  }
  // A resize keeps the reader in the same chapter at the same progress. The position is read at the first resize
  // event of a burst, before ScrollTrigger refreshes, and restored only when the scroll unit or the layout changed,
  // so a phone's address bar showing or hiding (svh does not change) never moves the page.
  var rsT = 0, rsPos = null, uKnown = 0;   // uKnown: the scroll unit at the last layout (the resize event already sees the new one)
  function onResize() {
    if (!rsPos && !flat) { var k = chOf(ts); rsPos = { k: k, p: clamp(progOf(ts, k), 0, 1) }; }
    clearTimeout(rsT);
    rsT = setTimeout(function () {
      var pos = rsPos;
      rsPos = null;
      measure();
      cacheHudRect();
      measureFooter();
      keepDirty = true;
      var ph = innerWidth < 760, wf = !!ctl && (mq(FLAT_MQ) || glDead);
      if (wf !== flat) {
        var k0 = pos ? pos.k : chOf(ts);
        PHONE = ph;
        setLengths();
        if (wf) enterFlat(k0); else exitFlat();
        return;
      }
      if (flat) { PHONE = ph; return; }
      var relaid = ph !== PHONE;
      if (relaid) { PHONE = ph; setLengths(); rebuild(); }
      var u = unit(), unitMoved = Math.abs(u - uKnown) > 0.5;
      uKnown = u;
      if (pos && (relaid || unitMoved)) {
        ST.refresh();
        var back = at(pos.k, pos.p);
        scrollToT(back, false);
        if (!RM && tl) { tl.time(back); tv = ts = back; }
      }
      if (ctl) ctl.invalidate();
    }, 120);
  }

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
})();
