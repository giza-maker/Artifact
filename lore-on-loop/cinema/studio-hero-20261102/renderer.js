import { SCENES, WORLD_IDS, TIMING, inside, distanceToPolygon, plateFromViewportPoint, normalizedFromPlate, plateFromNormalized } from '../studio-hero-20261028/scene.js';
import { createController } from '../studio-hero-20261028/controller.js';
import { MOTION_ASSETS, motionReadiness, headVideoReadiness } from '../studio-hero-20261028/motion-assets.js';
import { createMotionCoordinator } from '../studio-hero-20261028/motion-coordinator.js';
import { createWorldPlayer } from '../studio-hero-20261028/world-player.js';
import { createHeadVideoPlayer, revealBox, revealPosition } from '../studio-hero-20261028/head-video.js';
import { createHeadVideoDirector } from '../studio-hero-20261028/head-video-director.js';
import { headModeFromSearch } from '../studio-hero-20261028/head-video-glue.js';
import { createHeadFollow } from '../studio-hero-20261028/head-follow.js';
// The head-look VIDEO is the default head. The old head rig (head-rig.js, gaze.js and every file under rig/) is only fetched when the page
// is opened with ?head=rig; in video mode none of it is imported, requested or drawn.

// Traced, feathered dim masks (worlds/desktop/dim, built from the f10 unoccluded masks). Origin and size are plate px (panels.json masks.f10).
const DIM_LAYERS = {
  microdrama: { origin: [0, 0], size: [601, 510] }, 'beta-baby': { origin: [826, 0], size: [846, 512] },
  anime: { origin: [0, 304], size: [1052, 495] }, sitcom: { origin: [1016, 378], size: [656, 421] }
};
// This folder holds only what the phone layout changed (renderer.js, phone-pan.css). Every other module and every asset stays in the frozen 20261028 folder (it is cached as immutable).
const OLD = new URL('../studio-hero-20261028/', import.meta.url);
const here = relative => new URL(relative, OLD).href;
const headClipUrls = clip => clip && { ...clip,
  look: { mp4: clip.look.mp4 && here(clip.look.mp4), webm: clip.look.webm && here(clip.look.webm) },
  back: { mp4: clip.back.mp4 && here(clip.back.mp4), webm: clip.back.webm && here(clip.back.webm) },
  maskUrl: clip.maskUrl && here(clip.maskUrl), handOverlay: null };
const clipUrls = clip => clip && { ...clip, mp4: clip.mp4 && here(clip.mp4), webm: clip.webm && here(clip.webm), posterWebp: clip.posterWebp && here(clip.posterWebp), maskUrl: clip.maskUrl && here(clip.maskUrl) };
const percent = (value, total) => (value / total * 100).toFixed(4) + '%';
const PIN_HINT = 'Showing this world. Press Escape, or choose another world, to let go.';
// PHONE LAYOUT (1 Nov 2026, owner: "the videos aren't playing on mobile as you scroll"). The world loops are cut and masked against the desktop painting; the phone's own
// portrait painting is a different picture, so none of them fit it and phones only ever showed the poster. On a phone the hero is now a window over the desktop painting that pins
// while the page scrolls and glides to each world in turn, and that world's loop plays in it. PAN_FOCUS is, per world, the plate rectangle [x, y, w, h] the window fits (plate px).
const PAN_FOCUS = {
  microdrama: [0, 0, 640, 600], 'beta-baby': [800, 0, 872, 560], anime: [0, 300, 780, 520], sitcom: [980, 360, 692, 520]
};
const PLATE_W = 1672, PLATE_H = 941;

const hero = document.querySelector('[data-studio-hero]');
if (hero) mount(hero);
function mount(hero) {
  const abort = new AbortController(), { signal } = abort;
  const art = hero.querySelector('[data-art]'), copy = hero.querySelector('[data-copy]'), stage = hero.querySelector('[data-stage]'), dims = hero.querySelector('[data-dims]');
  const svg = hero.querySelector('[data-regions]'), pointer = hero.querySelector('[data-pointer]');
  const poster = hero.querySelector('[data-studio-poster]'), pause = hero.querySelector('[data-pause]');
  const legacyPause = document.querySelector('#mPause');
  const win = hero.querySelector('[data-window]'), now = hero.querySelector('[data-now]'), runwayEl = hero.querySelector('[data-runway]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)'), portrait = matchMedia('(max-width: 899px)');
  let scene, polygons = [], scrollFrame = 0, tapAt = null, scrollIndex = 0, ctaVisible = true, syncingLegacy = false;
  let persistedPause = false, destroyed = false, layout = null, panWorld = WORLD_IDS[0];

  // Phone window: scale and move the painting so the world's focus rectangle fills the window. The painting is always laid out at plate size and moved with a transform, so
  // everything inside it (poster, loops, masks) stays registered, and getBoundingClientRect() of it is the scaled box the hit tests expect (same aspect as the plate).
  function panTo(world, instant) {
    if (!win || !portrait.matches) return;
    const focus = PAN_FOCUS[world] || PAN_FOCUS[WORLD_IDS[0]], width = win.clientWidth, height = win.clientHeight;
    if (!width || !height) return;
    panWorld = world;
    const k = Math.max(width / PLATE_W, height / PLATE_H, Math.min(width / focus[2], height / focus[3]));
    const x = Math.min(0, Math.max(width - PLATE_W * k, width / 2 - (focus[0] + focus[2] / 2) * k));
    const y = Math.min(0, Math.max(height - PLATE_H * k, height / 2 - (focus[1] + focus[3] / 2) * k));
    if (instant) art.style.transition = 'none';
    art.style.setProperty('--pan-k', k.toFixed(4)); art.style.setProperty('--pan-x', x.toFixed(1) + 'px'); art.style.setProperty('--pan-y', y.toFixed(1) + 'px');
    if (instant) { void art.offsetWidth; art.style.transition = ''; }
  }
  // How far through its pin the window is, 0 to 1: the stage ends in a runway (an empty block after the window), the window is sticky, and the world follows the scroll through that runway.
  function pinProgress() {
    const stageBox = stage.getBoundingClientRect(), runway = runwayEl ? runwayEl.offsetHeight : 0, pinTop = parseFloat(getComputedStyle(win).top) || 0;
    if (runway < 1) return 0;
    return Math.max(0, Math.min(1, (pinTop - (stageBox.top + copy.offsetHeight)) / runway));
  }
  // Head mode: 'video' (default, the head-look clips) or 'rig' (?head=rig, the older canvas rig, kept working for comparison).
  const headMode = headModeFromSearch(location.search);
  hero.dataset.headMode = headMode;
  // The head follows the pointer (head-follow.js, head-video.js scrub()) unless the page is opened with ?follow=0, which brings back the older head that only turns to a SELECTED world.
  const followHead = headMode === 'video' && !/[?&]follow=0(&|$)/.test(location.search);
  hero.dataset.headFollow = followHead ? 'on' : 'off';
  // Follow mode has no head turn on a clock to match, so the loop fade and the dim ramp answer the pointer at once (scene.js TIMING.follow*); the older select-driven head keeps the shared 550 ms turn.
  const FADE_MS = followHead ? TIMING.followFade : TIMING.turn, LIGHT_MS = followHead ? TIMING.followFade : TIMING.light, EASE = followHead ? TIMING.followEase : TIMING.ease;
  const WARM_PX = 140;   // plate px from a world's border: the pointer is close enough that its loop starts loading
  // Head rig (rig mode): created once motion is allowed on a layout that has a rig. The coordinator only holds and resumes it.
  let gazeFromPoint = null, createHeadRig = null;
  let rig = null, rigPending = false, rigFailed = false, headHeld = false, gazeTarget = { yaw: 0, pitch: 0 }, shownGaze = '', wasReduced = reduced.matches;
  // Gaze channel: pointer samples are coalesced to one per frame and never go through render().
  let gazeFrame = 0, lastMove = null, lastPoint = null, stageIdle = true;
  // Dim masks: the SVG polygons dim until all four traced masks have loaded.
  const dimEls = new Map(), dimAlpha = new Map();
  const dimInputs = { engaged: false, selected: null };
  let dimsRequested = false;

  // A real gesture tracker (pointerdown, keydown). navigator.userActivation.hasBeenActive is sticky for the whole page life after the first click,
  // so it cannot tell whether there was a gesture AFTER a refused play(); this can. Both players use it as hasUserActivation(sinceMs).
  let lastGestureAt = 0;
  const hasUserActivation = since => lastGestureAt > (since || 0);

  // ---- Head-look video (video mode). Decisions are in head-video-glue.js, the orchestration and its race guards in head-video-director.js;
  // this file only supplies the parts that touch the page.
  const headClipWorld = world => headVideoReadiness(MOTION_ASSETS, { layout: 'desktop', compositionSha256: MOTION_ASSETS.compositions.desktop.sha256, world }).ready;
  // A CSS mask that fails to load hides the patch rather than showing it unmasked, but the clips would still download and the status would
  // claim a head that nobody sees. So the mask is checked first (the browser keeps it for the CSS that uses it; the dev server sends no-cache, so
  // the preview asks twice): no mask, no look. The director caches a success and retries a failure on later looks (bounded).
  const headMaskOk = world => new Promise(resolve => {
    const image = new Image(); image.onload = () => resolve(true); image.onerror = () => resolve(false);
    image.src = here(MOTION_ASSETS.headClips[world].maskUrl);
  });

  // The dim-reveal layer: inside each head patch, only the sky that the turned head reveals inside the old-head hole of the home panel's dim mask
  // (see worlds/tools/make_head_dim_atlas.py). It lives INSIDE the patch element, so it appears with the patch (after a frame was presented), fades with it,
  // is clipped by the patch mask and is gone with it; it never depends on the selection having started. One sprite sheet, one cell per look frame.
  const reveals = new Map();   // world -> { el, record, ready }
  const atlasImages = new Map();
  function loadAtlas(record) {
    const url = here(record.url);
    if (!atlasImages.has(url)) atlasImages.set(url, new Promise(resolve => { const image = new Image(); image.onload = () => resolve(url); image.onerror = () => resolve(null); image.src = url; }));
    return atlasImages.get(url);
  }
  // One layer per world that has an atlas (a world whose record has no dimReveal simply gets none). data-head-fill sums them up: 'failed' if any
  // atlas failed to load, 'pending' while one is loading, 'ready' when every attached one is; each world's own state is data-head-fill-<world>.
  const fillKey = world => 'headFill' + world.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());   // 'beta-baby' -> headFillBetaBaby (data-head-fill-beta-baby)
  function updateFillStatus() {
    const states = [...reveals.values()].map(entry => entry.state);
    hero.dataset.headFill = states.includes('failed') ? 'failed' : states.includes('pending') ? 'pending' : states.length ? 'ready' : '';
    if (!states.length) delete hero.dataset.headFill;
  }
  function attachReveal({ world, wrap, def }) {
    const record = MOTION_ASSETS.headClips[world]?.dimReveal;
    if (!record || destroyed) return;
    const el = document.createElement('div');
    el.className = 'studio-dim studio-dim-reveal'; el.dataset.dimExtra = 'reveal'; el.dataset.revealWorld = world; el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, { ...revealBox(record, def), backgroundPosition: '0% 0%', zIndex: '3' });
    wrap.append(el);
    const entry = { el, record, ready: false, state: 'pending' };
    reveals.set(world, entry);
    hero.dataset[fillKey(world)] = 'pending';
    updateFillStatus();
    loadAtlas(record).then(url => {
      if (destroyed || reveals.get(world) !== entry) return;
      // no layer on failure: the lit ghost is possible, nothing else breaks
      if (!url) entry.state = 'failed';
      else { entry.ready = true; entry.state = 'ready'; el.style.backgroundImage = 'url("' + url + '")'; }
      hero.dataset[fillKey(world)] = entry.state;
      updateFillStatus();
    });
    // The layer is created while the dims are already engaged (the first hover of a world). Its style must be computed once at opacity 0, or it jumps straight to its full dim
    // instead of ramping with the panel dims, and the sky the head leaves would show as a dark ghost while the ramp is still running (27 Oct 2026, found by verify-transitions).
    el.getBoundingClientRect();
    applyReveal();
  }
  function showRevealFrame({ world, frame }) {
    const entry = reveals.get(world);
    if (!entry || frame === null || frame === undefined) return;
    entry.el.style.backgroundPosition = revealPosition(entry.record, frame);
  }
  // The same dim as every other layer: on while the home panel is dimmed (some other world is selected), off when it is the selected one.
  function applyReveal() {
    for (const entry of reveals.values()) entry.el.toggleAttribute('data-dim', hero.dataset.dimMode === 'mask' && dimInputs.engaged && dimInputs.selected !== entry.record.homePanel);
  }

  const director = createHeadVideoDirector({
    hasClip: headClipWorld,
    checkMask: headMaskOk,
    createPlayer(callbacks) {
      const clips = {};
      for (const [id, clip] of Object.entries(MOTION_ASSETS.headClips || {})) if (headClipWorld(id)) clips[id] = headClipUrls(clip);
      return createHeadVideoPlayer({ host: art, clips, before: dims, hasUserActivation, onEntry: attachReveal, onFrame: showRevealFrame, timing: { hopReturnRate: TIMING.hopReturnRate }, ...callbacks });
    },
    onChange({ status, videoState, holding }) {
      hero.dataset.headStatus = status;
      hero.dataset.headVideo = videoState;
      hero.dataset.headHold = String(holding);
    }
  });
  // The head follows the pointer: pose and world come from where it is (head-follow.js); the director scrubs the look clip to that pose.
  const follower = createHeadFollow({ scene: () => scene, apply: (world, pose) => director.follow(world, pose) });
  function applyHeadVideo(state) {
    if (headMode !== 'video') return;
    const enabled = !destroyed && !portrait.matches && !!state.assetReady && !state.assetError;
    const following = followHead && enabled && !state.reducedMotion;
    // While following, a selection no longer turns the head by itself (the pointer already has): the glue is told there is none. Only a PINNED world (click, tap, keyboard) is held
    // turned to, at pose 1, whatever the pointer does.
    director.apply({ enabled, world: following ? null : state.selectedWorld, token: state.activationToken, motionAllowed: state.motionAllowed, reducedMotion: state.reducedMotion });
    if (followHead) { follower.select(following && state.pinned ? state.selectedWorld : null); follower.enable(following && state.motionAllowed); }
  }

  // The coordinator only drives the rig through this. The head video is driven by applyHeadVideo from the same state.
  const headAdapter = {
    hold() { headHeld = true; rig?.hold(); },
    resume() { headHeld = false; rig?.resume(); },
    destroy() { destroyed = true; rig?.destroy(); rig = null; follower.destroy(); director.destroy(); for (const id of reveals.keys()) delete hero.dataset[fillKey(id)]; reveals.clear(); delete hero.dataset.headFill; }
  };
  const player = createWorldPlayer({
    host: art,
    worlds: Object.fromEntries(Object.entries(MOTION_ASSETS.worlds).filter(([, world]) => world.clip).map(([id, world]) => [id, { clip: clipUrls(world.clip) }])),
    // The loop fades over the same turn, with the same ease, as the head turns and the dims ramp (scene.js TIMING); it pauses just after its fade is done.
    timing: { fadeMs: FADE_MS, pauseAfterFadeMs: FADE_MS + 60, easing: EASE },
    hasUserActivation,
    onStatus(event) { hero.dataset.worldPlayer = event.world + ':' + event.status; }
  });
  // The player resolves false instead of rejecting. The coordinator expects a rejection when the current play fails.
  const worldsAdapter = {
    has: id => player.has(id),
    warm: id => player.warm(id),
    holdAll: () => player.holdAll(),
    destroy: () => player.destroy(),
    async playOnly(id, options) {
      if (await player.playOnly(id, options)) return true;
      if (!options.isCurrent()) return false;
      const status = player.status(id);
      throw Object.assign(new Error(status), { name: status === 'autoplay-blocked' ? 'NotAllowedError' : status === 'stalled' ? 'StalledError' : 'MediaError' });
    }
  };
  const motion = createMotionCoordinator({ assets: MOTION_ASSETS, head: headAdapter, worlds: worldsAdapter, onStatus(event) {
    hero.dataset.motionStatus = event.status;
    hero.dataset.worldStatus = event.status;
    hero.dataset.assetGrade = event.grade || 'none';
    if (event.reason) hero.dataset.worldReason = event.reason; else delete hero.dataset.worldReason;
  } });
  hero.dataset.headStatus = 'idle';
  hero.dataset.headVideo = 'none';
  hero.dataset.headHold = 'false';
  hero.dataset.dimMode = 'svg';
  // Test and debugging hook only. Nothing in the page depends on it. Configurable, so a second mount on the same element (hot reload, tests) does not throw.
  Object.defineProperty(hero, '__studio', { configurable: true, value: { get rig() { return rig; }, get headVideo() { return director.player; }, get headGlue() { return director.glue; }, director, player, follower, get controller() { return controller; }, motion } });
  if (headMode === 'rig') { import('../studio-hero-20261028/gaze.js').then(module => { gazeFromPoint = module.gazeFromPoint; }, () => {}); }
  try { persistedPause = sessionStorage.getItem('lol-studio-user-pause') === 'true'; } catch { /* Storage may be unavailable. */ }
  hero.style.setProperty('--light-duration', LIGHT_MS + 'ms');
  hero.style.setProperty('--light-ease', EASE);

  function setHeadTarget(yaw, pitch) {
    gazeTarget = { yaw, pitch };
    rig?.setTarget(yaw, pitch);
    const shown = yaw.toFixed(1) + ',' + pitch.toFixed(1);
    if (shown !== shownGaze) { shownGaze = shown; hero.dataset.gazeYaw = yaw.toFixed(1); hero.dataset.gazePitch = pitch.toFixed(1); }
  }
  function onGaze(sample) {
    // The video head needs no pointer target: it looks at a world only when that world is selected.
    if (headMode !== 'rig' || !gazeFromPoint || !scene?.headPivot) return;
    if (sample.kind === 'neutral') { setHeadTarget(0, 0); return; }
    let plate = null;
    if (sample.kind === 'point') plate = plateFromNormalized(sample.point, scene);
    else if (sample.kind === 'world') { const target = scene.gazeTargets[WORLD_IDS.indexOf(sample.world)]; if (target) plate = plateFromNormalized(target, scene); }
    if (!plate) return;
    const { yaw, pitch } = gazeFromPoint(plate, { pivot: scene.headPivot, scale: 1, limits: MOTION_ASSETS.head.desktop.rig.limits });
    setHeadTarget(yaw, pitch);
  }
  async function ensureHead() {
    if (headMode !== 'rig' || rig || rigPending || rigFailed || destroyed || portrait.matches) return;
    const readiness = motionReadiness(MOTION_ASSETS, { layout: 'desktop', compositionSha256: MOTION_ASSETS.compositions.desktop.sha256 });
    if (!readiness.headReady) return;
    const config = MOTION_ASSETS.head.desktop.rig;
    rigPending = true;
    try { createHeadRig ||= (await import('../studio-hero-20261028/head-rig.js')).createHeadRig; } catch { rigPending = false; rigFailed = true; hero.dataset.headStatus = 'head-unavailable:module'; return; }
    const created = await createHeadRig({ host: art, rigUrl: config.rigUrl, baseUrl: config.baseUrl, layout: 'desktop', maskFile: 'patch-mask-tight.webp', insertBefore: dims,
      onStatus(event) { hero.dataset.headStatus = event.status + (event.reason ? ':' + event.reason : ''); } });
    rigPending = false;
    if (!created) { rigFailed = true; return; } // ask once: the rig files are not shipped on the site, so every render used to retry the 404
    if (destroyed || portrait.matches) { created.destroy(); hero.dataset.headStatus = 'idle'; return; }
    rig = created;
    if (headHeld) rig.hold();
    rig.setTarget(gazeTarget.yaw, gazeTarget.pitch);
  }
  // The traced masks carry the creator and foreground as holes. Their alpha lets hover and click ignore her instead of selecting Anime.
  function sampleAlpha(image) {
    try {
      const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true }); context.drawImage(image, 0, 0);
      const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data, alpha = new Uint8Array(canvas.width * canvas.height);
      for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
      return { w: canvas.width, h: canvas.height, alpha };
    } catch { return null; }
  }
  function occludedAt(plate, index) {
    if (portrait.matches) return false;
    const id = WORLD_IDS[index], mask = dimAlpha.get(id), layer = DIM_LAYERS[id];
    if (!mask) return false;
    const x = Math.round(plate[0] - layer.origin[0]), y = Math.round(plate[1] - layer.origin[1]);
    return x >= 0 && y >= 0 && x < mask.w && y < mask.h && mask.alpha[y * mask.w + x] < 96;
  }
  function loadDims() {
    if (dimsRequested || portrait.matches) return;
    dimsRequested = true;
    for (const [id, layer] of Object.entries(DIM_LAYERS)) {
      const el = document.createElement('div');
      el.className = 'studio-dim'; el.dataset.dimWorld = id;
      Object.assign(el.style, { left: percent(layer.origin[0], 1672), top: percent(layer.origin[1], 941), width: percent(layer.size[0], 1672), height: percent(layer.size[1], 941) });
      dims.append(el); dimEls.set(id, el);
    }
    const loadImage = file => new Promise((resolve, reject) => {
      const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error(file));
      image.src = here('worlds/desktop/dim/' + file);
    });
    Promise.all(Object.keys(DIM_LAYERS).map(async id => [id, await loadImage(id + '-dim.png')])).then(loaded => {
      if (destroyed) return;
      for (const [id, image] of loaded) { dimEls.get(id).style.backgroundImage = 'url("' + image.src + '")'; const sampled = sampleAlpha(image); if (sampled) dimAlpha.set(id, sampled); }
      hero.dataset.dimMode = portrait.matches ? 'svg' : 'mask';
      applyReveal();
    }, () => { hero.dataset.dimMode = 'svg'; applyReveal(); });
  }

  const controller = createController({ reducedMotion: reduced.matches, userPaused: persistedPause, initialPlaybackRequested: portrait.matches, onGaze, dwell: followHead ? TIMING.followDwell : TIMING.dwell, render(state) {
    const selected = state.selectedWorld, engaged = state.playbackRequested && state.inputSource !== 'initial';
    hero.dataset.activeWorld = state.activeWorld;
    hero.dataset.committedWorld = state.committedWorld;
    hero.dataset.selectedWorld = selected || '';
    hero.dataset.pinned = String(state.pinned);
    hero.dataset.attentionWorld = state.attentionWorld;
    hero.dataset.playbackRequested = String(state.playbackRequested);
    hero.dataset.commitRevision = String(state.commitRevision);
    hero.dataset.gazeWorld = state.gazeWorld;
    hero.dataset.gazeMode = state.gazeMode;
    hero.dataset.lightWorld = state.lightWorld;
    hero.dataset.loopWorld = state.loopWorld || '';
    hero.dataset.activationToken = String(state.activationToken);
    hero.dataset.paused = String(state.userPaused);
    hero.dataset.inputSource = state.inputSource;
    hero.toggleAttribute('data-engaged', engaged);
    { const shown = selected || state.activeWorld;
      if (portrait.matches && shown && shown !== panWorld) panTo(shown);
      if (now && shown) { const label = (hero.querySelector('button[data-world="' + shown + '"]')?.textContent || '') + ' · ' + (WORLD_IDS.indexOf(shown) + 1) + ' of ' + WORLD_IDS.length; if (now.textContent !== label) now.textContent = label; } }
    for (const [index, polygon] of polygons.entries()) polygon.toggleAttribute('data-active', WORLD_IDS[index] === selected);
    for (const [id, el] of dimEls) el.toggleAttribute('data-dim', engaged && selected !== id);
    dimInputs.engaged = engaged; dimInputs.selected = selected; applyReveal();
    for (const button of hero.querySelectorAll('button[data-world]')) {
      const isSelected = button.dataset.world === selected;
      button.setAttribute('aria-pressed', String(isSelected));
      // A pinned selection (click, tap, Enter) has no pointer release: say how to let go.
      if (isSelected && state.pinned) button.title = PIN_HINT; else button.removeAttribute('title');
    }
    // One state signal: the label stays "Pause motion" and aria-pressed carries the state (a toggle button), styled in hero.css.
    pause.setAttribute('aria-pressed', String(state.userPaused));
    // Preserve and synchronize the retained site's existing ambient-motion control.
    if (legacyPause && (legacyPause.getAttribute('aria-pressed') === 'true') !== state.userPaused) {
      syncingLegacy = true;
      legacyPause.click();
      legacyPause.setAttribute('aria-pressed', String(state.userPaused));
      legacyPause.textContent = state.userPaused ? 'Play ambient motion' : 'Pause ambient motion';
      syncingLegacy = false;
    }
    hero.toggleAttribute('data-static-selection', !state.motionAllowed);
    const duration = state.motionAllowed ? LIGHT_MS + 'ms' : '0ms';
    svg.style.setProperty('--light-duration', duration);
    hero.style.setProperty('--light-duration', duration);
    if (!state.motionAllowed) pointer.removeAttribute('data-on');
    hero.querySelector('[data-return]').hidden = !(portrait.matches && !ctaVisible && state.heroVisible && !state.assetError);
    // Reduced motion means a still head: return to neutral once, then hold.
    if (state.reducedMotion && !wasReduced) { gazeTarget = { yaw: 0, pitch: 0 }; rig?.setPose(0, 0); }
    wasReduced = state.reducedMotion;
    if (state.assetReady && !state.assetError && state.motionAllowed) void ensureHead();
    applyHeadVideo(state);
    // Rig hold/resume and the selected world's loop are governed by the coordinator; the rig's gaze is not.
    // The scene is always the desktop painting: on a phone it is shown through the pan window, so the loops, their masks and the registered composition are the desktop ones.
    void motion.update(state, { layout: 'desktop', compositionSha256: MOTION_ASSETS.compositions.desktop.sha256 });
  }});
  function setScene() {
    scene = SCENES.desktop;
    const next = portrait.matches ? 'portrait' : 'desktop';
    if (next !== layout) {
      layout = next;
      hero.toggleAttribute('data-pan', !!win && layout === 'portrait');
      if (layout === 'portrait') { rig?.destroy(); rig = null; hero.dataset.headStatus = 'idle'; hero.dataset.dimMode = 'svg'; panTo(controller.getState().selectedWorld || WORLD_IDS[0], true); }
      else if (dimsRequested) hero.dataset.dimMode = [...dimEls.values()].every(el => el.style.backgroundImage) ? 'mask' : 'svg';
      else if (poster.naturalWidth) loadDims();
      applyReveal();
    }
    svg.replaceChildren();
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const filter = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    filter.id = 'studio-feather';
    const blur = document.createElementNS('http://www.w3.org/2000/svg', 'feGaussianBlur');
    blur.setAttribute('stdDeviation', '.015'); filter.append(blur); defs.append(filter); svg.append(defs);
    polygons = scene.regions.map(points => {
      const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      polygon.setAttribute('points', points.map(p => p.join(',')).join(' ')); polygon.setAttribute('filter', 'url(#studio-feather)'); svg.append(polygon); return polygon;
    });
    hero.toggleAttribute('data-large-text', parseFloat(getComputedStyle(document.documentElement).fontSize) >= 24);
    controller.patch({});
  }
  setScene();
  hero.querySelector('[data-controls]').hidden = false;
  hero.setAttribute('data-enhanced', '');
  hero.querySelector('[data-loading]').hidden = poster.complete;
  function imageStatus() {
    const failed = !poster.naturalWidth;
    hero.toggleAttribute('data-poster-error', failed);
    hero.querySelector('[data-controls]').hidden = failed;
    hero.querySelector('[data-loading]').hidden = true;
    hero.querySelector('[data-error]').hidden = !failed;
    controller.patch({ assetReady: !failed, assetError: failed ? 'poster-unavailable' : null });
    if (!failed) loadDims();
  }
  if (poster.complete) imageStatus();
  poster.addEventListener('load', imageStatus, { signal });
  poster.addEventListener('error', imageStatus, { signal });

  // Gaze and hover: one passive window listener. Samples are coalesced to a frame, mapped to plate pixels through the inverse fit
  // (the pointer may be anywhere in the stage, over the copy or on letterbox), and fed to the head spring and, over a world, the dwell.
  function leaveStage() {
    if (stageIdle) return;
    stageIdle = true;
    if (followHead) { follower.pointer(null); follower.aim(null); }
    controller.idle();
    pointer.removeAttribute('data-on');
  }
  function gazeStep() {
    gazeFrame = 0;
    const move = lastMove;
    if (!move || destroyed || !scene) return;
    { const held = controller.getState();
      // A PINNED keyboard selection (Enter) ignores the pointer until Escape. A button that merely has keyboard focus does not: moving the mouse takes over (the focus used to freeze hover and the head).
      if (held.explicitOverride === 'keyboard') { if (held.pinned) return; controller.patch({ explicitOverride: null }); } }
    // A world button of the bar stands for its world while the pointer is on it (27 Oct 2026, owner: "make the clips play on hover not on click"): the loop plays, the others dim
    // and she looks at it, exactly as when the pointer rests on the world itself; leaving it is leaving the world. The bar is not inside the stage element.
    const bar = move.target && typeof move.target.closest === 'function' ? move.target.closest('button[data-world]') : null;
    if (!bar && !stage.contains(move.target)) { leaveStage(); return; }
    if (stageIdle) { stageIdle = false; controller.enter(); }
    const box = art.getBoundingClientRect(), plate = plateFromViewportPoint([move.x, move.y], box, scene);
    if (!plate) return;
    const normalized = normalizedFromPlate(plate, scene);
    controller.point(normalized);
    // The loop of a world the pointer is on, or about to reach, starts loading now, so it can show as soon as the hover selects it (nothing plays; one request per world, ever).
    // Not over the headline or the button: someone heading for the waitlist link should not pay for a 2.6 MB loop (28 Oct 2026 review).
    if (!portrait.matches && controller.getState().motionAllowed && controller.getState().assetReady && !copy.contains(move.target)) {
      if (bar) worldsAdapter.warm(bar.dataset.world);
      else scene.regions.forEach((region, index) => { if (inside(normalized, region) || distanceToPolygon(normalized, region, scene) <= WARM_PX) worldsAdapter.warm(WORLD_IDS[index]); });
    }
    // Only a world can hold a hover selection. Over the copy or the CTA, over the creator (a hole in the traced mask: she is not a world) and over
    // any other part of the stage (desk, chair, letterbox, background) the pointer is "away": a pending dwell is dropped and the release grace of an
    // unpinned hover selection starts, once (continued movement does not restart it). The copy and CTA still receive their clicks: nothing is intercepted.
    let world = null;
    const hit = scene.regions.findIndex(region => inside(normalized, region));
    if (bar) { world = bar.dataset.world; controller.candidate(world); }
    else if (copy.contains(move.target) || (hit >= 0 && occludedAt(plate, hit))) controller.away(); else world = controller.hover(normalized, scene);
    // The head follows the pointer, and looks fully at the world the pointer is on (head-follow.js): the world is known only now.
    if (followHead) { follower.pointer(plate, bar ? null : world); follower.aim(bar ? bar.dataset.world : null); }
    const state = controller.getState();
    if (world && !bar && state.motionAllowed) {
      pointer.style.setProperty('--pointer-x', (move.x - box.left) + 'px');
      pointer.style.setProperty('--pointer-y', (move.y - box.top) + 'px');
      pointer.setAttribute('data-on', '');
    } else pointer.removeAttribute('data-on');
  }
  window.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    lastMove = { x: event.clientX, y: event.clientY, target: event.target }; lastPoint = { x: event.clientX, y: event.clientY };
    if (!gazeFrame) gazeFrame = requestAnimationFrame(gazeStep);
  }, { passive: true, signal });
  // The page scrolls under a pointer that is resting: no pointermove comes, so the hover (the loop, the dims, her head) used to stay on whatever was under the pointer before the scroll
  // (28 Oct 2026 review). Look again at what is under the last pointer position after every scroll.
  window.addEventListener('scroll', () => {
    if (!lastPoint || gazeFrame) return;   // lastPoint outlives the stage's own pointerleave (a scroll can end it with no pointermove after), and goes only when the pointer leaves the page
    lastMove = { x: lastPoint.x, y: lastPoint.y, target: document.elementFromPoint(lastPoint.x, lastPoint.y) || document.body };
    gazeFrame = requestAnimationFrame(gazeStep);
  }, { passive: true, signal });
  stage.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') { lastMove = null; leaveStage(); } }, { signal });
  // The world buttons of the bar are outside the stage, so a pointer that goes from one of them straight out of the window never fires the stage's pointerleave and never moves over
  // anything else: the loop kept playing and she stayed turned (28 Oct 2026, stress review). Leaving the page is leaving the stage.
  document.documentElement.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') { lastMove = null; lastPoint = null; leaveStage(); } }, { signal });
  copy.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') { controller.away(); pointer.removeAttribute('data-on'); } }, { signal });
  // Clicking does nothing with a mouse or a pen (28 Oct 2026, owner: "we need to disable clicking, head get stuck"): a click used to PIN the world, so she and its loop stayed on it
  // whatever the pointer did next. Hovering is the one way to choose with a pointer. A touch screen has no hover, so a tap still selects and holds (the scroll and tap paths are
  // unchanged), and the keyboard keeps Enter and Space on the bar buttons.
  const isTouchClick = event => event.pointerType === 'touch' || matchMedia('(hover: none)').matches;   // a mouse in a narrow window has hover too (hover: hover): it never pins; a touch screen whose click event says "mouse" (some WebKit builds) still counts
  art.addEventListener('click', event => {
    if (!isTouchClick(event)) return;
    const plate = plateFromViewportPoint([event.clientX, event.clientY], art.getBoundingClientRect(), scene);
    if (!plate) return;
    const point = normalizedFromPlate(plate, scene);
    const hit = scene.regions.findIndex(region => inside(point, region));
    if (hit < 0 || occludedAt(plate, hit) || !controller.getState().assetReady) return;
    tapAt = scrollY;
    const touch = portrait.matches || event.pointerType === 'touch';
    // A click or tap pins the selection. A tap also aims the head and takes over from scroll selection until the page really scrolls.
    controller.select(WORLD_IDS[hit], touch ? 'tap' : 'pointer-click', touch ? 'tap' : null);
  }, { signal });
  for (const button of hero.querySelectorAll('button[data-world]')) {
    button.addEventListener('click', event => {
      if (event.detail !== 0 && !isTouchClick(event)) return; // a mouse click: hovering the button already did everything (event.detail 0 is Enter or Space)
      tapAt = window.scrollY;
      controller.select(button.dataset.world, event.detail === 0 ? 'keyboard' : 'tap', event.detail === 0 ? 'keyboard' : 'tap');
    }, { signal });
    // Only KEYBOARD focus makes the button the selection: a mouse click also focuses the button, and that used to switch the pointer off until the button lost focus.
    button.addEventListener('focus', () => { let visible = true; try { visible = button.matches(':focus-visible'); } catch { /* old engines: treat every focus as keyboard focus */ } if (visible) controller.attend(button.dataset.world, 'keyboard', 'keyboard'); }, { signal });
    button.addEventListener('blur', () => { if (controller.getState().explicitOverride === 'keyboard') controller.patch({ explicitOverride: null }); }, { signal });
    button.addEventListener('keydown', event => {
      const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!delta && event.key !== 'Home' && event.key !== 'End') return;
      event.preventDefault();
      const count = WORLD_IDS.length;
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : (WORLD_IDS.indexOf(button.dataset.world) + delta + count) % count;
      hero.querySelector('button[data-world="' + WORLD_IDS[index] + '"]').focus();
    }, { signal });
  }
  // Escape lets go of a pinned selection (the loop fades to the poster, dimming clears). Selecting another world also replaces the pin.
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { const state = controller.getState(); if (state.selectedWorld && state.pinned) controller.release(); }
  }, { signal });
  // A blocked autoplay gets one more try on the next real gesture. The tracker is updated first, so the players see the gesture.
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { lastGestureAt = performance.now(); void motion.retry(); director.retryBlocked(); }, { passive: true, capture: true, signal });
  pause.addEventListener('click', () => {
    const userPaused = !controller.getState().userPaused;
    controller.patch({ userPaused });
    try { sessionStorage.setItem('lol-studio-user-pause', String(userPaused)); } catch { /* In-memory pause remains active. */ }
  }, { signal });
  legacyPause?.addEventListener('click', () => {
    if (syncingLegacy) return;
    const requested = legacyPause.getAttribute('aria-pressed') === 'true';
    const current = controller.getState().userPaused;
    const userPaused = requested === current ? !current : requested;
    controller.patch({ userPaused });
    try { sessionStorage.setItem('lol-studio-user-pause', String(userPaused)); } catch { /* In-memory pause remains active. */ }
  }, { signal });
  function scrollSelection() {
    scrollFrame = 0;
    if (!portrait.matches || reduced.matches || innerHeight < 550 || hero.hasAttribute('data-large-text')) return;
    const state = controller.getState();
    if (state.explicitOverride === 'keyboard' || !state.heroVisible) return;
    if (state.explicitOverride === 'tap' && Math.abs(scrollY - tapAt) < TIMING.meaningfulScroll) return;
    // The world follows how far the pinned window has travelled through its runway (pinProgress), so each world gets an equal share of the scroll while the window is on screen.
    const progress = pinProgress();
    const count = WORLD_IDS.length;
    const target = Math.min(count - 1, Math.floor(progress * count));
    if (state.explicitOverride === 'tap') { scrollIndex = target; controller.select(WORLD_IDS[target], 'scroll'); return; }
    const boundary = target > scrollIndex ? target / count + TIMING.scrollHysteresis : (target + 1) / count - TIMING.scrollHysteresis;
    if (target !== scrollIndex && (target > scrollIndex ? progress >= boundary : progress <= boundary)) {
      scrollIndex = target; controller.select(WORLD_IDS[target], 'scroll');
    }
  }
  // Passive listener reads only this section's geometry once per animation frame. No preventDefault or scrollTo.
  window.addEventListener('scroll', () => { if (!scrollFrame) scrollFrame = requestAnimationFrame(scrollSelection); }, { passive: true, signal });
  const visibility = new IntersectionObserver(([entry]) => controller.patch({ heroVisible: entry.isIntersecting }), { threshold: 0 });
  visibility.observe(hero);
  const ctaObserver = new IntersectionObserver(([entry]) => { ctaVisible = entry.isIntersecting; controller.patch({}); });
  ctaObserver.observe(hero.querySelector('[data-waitlist]'));
  document.addEventListener('visibilitychange', () => controller.patch({ documentVisible: !document.hidden }), { signal });
  reduced.addEventListener('change', () => controller.patch({ reducedMotion: reduced.matches }), { signal });
  portrait.addEventListener('change', setScene, { signal });
  const resize = new ResizeObserver(setScene); resize.observe(art);
  // The pan window changes size with the phone (rotation, the address bar): fit the current world again, with no glide.
  const paneResize = win ? new ResizeObserver(() => panTo(panWorld, true)) : null; paneResize?.observe(win);
  window.addEventListener('pagehide', event => {
    cancelAnimationFrame(scrollFrame); scrollFrame = 0;
    cancelAnimationFrame(gazeFrame); gazeFrame = 0; lastMove = null; lastPoint = null;
    controller.leave();
    controller.patch({ documentVisible: false, heroVisible: false });
    pointer.removeAttribute('data-on');
    // A cached page is frozen, not destroyed. Its listeners and observers resume once on Back.
    if (event.persisted) return;
    abort.abort(); visibility.disconnect(); ctaObserver.disconnect(); resize.disconnect(); paneResize?.disconnect(); controller.destroy(); motion.destroy();
  }, { signal });
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    const rect = hero.getBoundingClientRect();
    controller.patch({ documentVisible: !document.hidden, heroVisible: rect.bottom > 0 && rect.top < innerHeight });
    setScene();
  }, { signal });
}
