// Head video adapter (contract C8). The woman turns her head to look at a world through real video.
// Only a small, soft-masked HEAD-SWING PATCH of the video is ever shown over the poster; a fixed hand overlay sits above it.
// Per world there are two silent clips: "look" (neutral -> held look) and "back" (its exact frame reversal).
// A turn interrupted at frame i continues as "back" at frame N-1-i (mirrored-time switch), so the pose never jumps.
// Nothing is created or downloaded before the first lookAt(). Latest request wins. Nothing here ever rejects into the page.
// Shared choreography (27 Oct 2026): every clip is 60 fps, 33 frames, 550 ms, pose = easeInOutSine, so look and back (its exact reversal) have the same duration and the same ease in every world.
// The turn back ends with the patch already gone (its fade-out starts when fadeOutMs of the back clip are left, in media time), and a turn back that hands over to another world plays at
// hopReturnRate, because the new world is lit at once and she has to come back through neutral before she can turn to it.
// hopReturnRate: playback rate of the turn back when the selection moves straight to another world (the new world is lit at once, so she returns through neutral faster).
// A hop between two worlds on the same side (microdrama <-> anime, beta-baby <-> sitcom) does not go back through neutral: the poster head faces right, so for two left-hand worlds that
// detour is a swing the wrong way (27 Oct 2026, owner: "head slides right"). She stays turned and the new head dissolves in over the old one at its own held pose in directHopMs.
export const HEAD_VIDEO_TIMING = Object.freeze({ fadeInMs: 220, fadeOutMs: 260, stallMs: 4000, overlapMs: 80, frameFallbackMs: 120, hopReturnRate: 2, directHopMs: 300 });
export const HEAD_VIDEO_STATUS = Object.freeze({ blocked: 'head-video-blocked', error: 'head-video-error', stalled: 'head-video-stalled' });
export const HEAD_VIDEO_STATE = Object.freeze({ neutral: 'neutral', turningIn: 'turning-in', held: 'held', turningBack: 'turning-back' });

const { neutral: NEUTRAL, turningIn: TURNING_IN, held: HELD, turningBack: TURNING_BACK } = HEAD_VIDEO_STATE;
const pct = (value, total) => `${Math.round((value / total) * 1e6) / 1e4}%`;
const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const pair = (value) => Array.isArray(value) && value.length === 2 && value.every(finite);
const quote = (url) => `url("${String(url).replace(/"/g, '%22')}")`;
const safe = (fn) => { try { return fn(); } catch { return undefined; } };

function filesOf(value) {
  if (!value || typeof value !== 'object') return null;
  const sources = value.sources && typeof value.sources === 'object' ? value.sources : {};
  const mp4 = value.mp4 || sources.mp4 || null, webm = value.webm || sources.webm || null;
  return mp4 || webm ? { mp4, webm } : null;
}

// Accepts the C7 metadata with absolute urls. Returns null when unusable.
export function normaliseClip(clip) {
  if (!clip || typeof clip !== 'object') return null;
  const look = filesOf(clip.look), back = filesOf(clip.back), plate = clip.plate || [1672, 941];
  if (!look || !back || !pair(clip.origin) || !pair(clip.size) || !pair(plate)) return null;
  if (clip.size[0] <= 0 || clip.size[1] <= 0 || plate[0] <= 0 || plate[1] <= 0) return null;
  const hand = clip.handOverlay;
  const fps = finite(clip.fps) && clip.fps > 0 ? clip.fps : null;
  const frames = Number.isInteger(clip.frames) && clip.frames > 1 ? clip.frames : null;
  const durationSec = finite(clip.durationSec) && clip.durationSec > 0 ? clip.durationSec : (fps && frames ? frames / fps : null);
  return {
    world: clip.world || null, look, back, origin: clip.origin, size: clip.size, plate,
    side: typeof clip.direction === 'string' ? (/left/.test(clip.direction) ? 'left' : /right/.test(clip.direction) ? 'right' : null) : null,
    maskUrl: clip.maskUrl || null,
    hand: hand && hand.url && pair(hand.origin) && pair(hand.size) && hand.size[0] > 0 && hand.size[1] > 0 ? { url: hand.url, origin: hand.origin, size: hand.size } : null,
    fps, frames, durationSec,
    fadeInMs: finite(clip.fadeInMs) && clip.fadeInMs >= 0 ? clip.fadeInMs : null,
    fadeOutMs: finite(clip.fadeOutMs) && clip.fadeOutMs >= 0 ? clip.fadeOutMs : null
  };
}

export const boxOf = (origin, size, plate) => ({ left: pct(origin[0], plate[0]), top: pct(origin[1], plate[1]), width: pct(size[0], plate[0]), height: pct(size[1], plate[1]) });

// The dim-reveal atlas layer of one world lives inside that world's patch element. These two pure helpers place it (one atlas cell, as a percent box
// of the patch) and pick the sprite-sheet cell of a look frame. They are per world: every record carries its own grid, cell and origin.
const pct4 = (value, total) => (value / total * 100).toFixed(4) + '%';
export function revealBox(record, def) {
  const [cw, ch] = record.cell, [rx, ry] = record.origin;
  return { left: pct4(rx - def.origin[0], def.size[0]), top: pct4(ry - def.origin[1], def.size[1]), width: pct4(cw, def.size[0]), height: pct4(ch, def.size[1]),
    backgroundSize: (record.cols * 100) + '% ' + (record.rows * 100) + '%' };
}
export function revealPosition(record, frame) {
  const { cols, rows } = record, col = frame % cols, row = Math.floor(frame / cols);
  return (cols > 1 ? col / (cols - 1) * 100 : 0) + '% ' + (rows > 1 ? row / (rows - 1) * 100 : 0) + '%';
}

// The exact mirror of "look at presented time t" in the "back" file. back is look reversed, so look frame i <-> back frame N-1-i.
// With frames and fps known the seek lands in the middle of the mirrored frame (robust against float and keyframe rounding).
// Without them it falls back to the plain mirrored time T - t.
export function mirrorTime(clip, t) {
  const time = finite(t) && t > 0 ? t : 0;
  if (clip.frames && clip.fps) {
    const i = Math.min(clip.frames - 1, Math.max(0, Math.floor(time * clip.fps + 1e-3)));
    return (clip.frames - 1 - i + 0.5) / clip.fps;
  }
  const span = clip.durationSec || 0;
  return Math.min(span, Math.max(0, span - time));
}

const isSafariUa = (ua) => /Safari\//.test(ua) && !/Chrome\/|Chromium\/|CriOS|Edg\/|EdgiOS|Android|OPR\//.test(ua);
const defaultUa = () => (typeof navigator === 'object' && navigator && navigator.userAgent) || '';
// Transient activation (a gesture in roughly the last five seconds), not the sticky "has ever been active" flag, which stays true for the whole page
// life after the first click. The renderer passes a real gesture tracker instead (hasUserActivation(sinceMs): was there a gesture after sinceMs).
const defaultHasActivation = () => (typeof navigator === 'object' && navigator && navigator.userActivation ? navigator.userActivation.isActive : true);
const nowMs = () => (typeof performance === 'object' && performance && typeof performance.now === 'function' ? performance.now() : Date.now());

// The look-clip frame that is on screen when `kind` shows media time t. back is look reversed, so back frame j is look frame N-1-j.
export function lookFrameOf(clip, kind, t) {
  if (!clip || !clip.frames || !clip.fps) return null;
  const i = Math.min(clip.frames - 1, Math.max(0, Math.floor((finite(t) && t > 0 ? t : 0) * clip.fps + 1e-3)));
  return kind === 'back' ? clip.frames - 1 - i : i;
}

// mp4 first on Safari; webm first elsewhere when it is a probable VP9 match. Anything left is a last resort.
export function orderSources(files, probe, { userAgent = defaultUa(), preferWebm } = {}) {
  const can = (type) => { try { return typeof probe === 'function' ? probe(type) : 'maybe'; } catch { return ''; } };
  const list = [];
  const mp4Ok = files.mp4 && can('video/mp4') !== '';
  const webmOk = files.webm && can('video/webm; codecs="vp9"') === 'probably';
  const webmFirst = preferWebm === undefined ? !isSafariUa(userAgent) : !!preferWebm;
  if (webmFirst && webmOk) list.push(files.webm);
  if (mp4Ok) list.push(files.mp4);
  if (!webmFirst && webmOk) list.push(files.webm);
  for (const url of [files.mp4, files.webm]) if (url && !list.includes(url)) list.push(url);
  return list;
}

// Callbacks (all optional, all isolated: a throwing listener never breaks playback):
//   onStatus({ status, world, reason })      blocked / error / stalled
//   onState({ state, world })                every change of the player's state or of the world it is looking at, after the change
//   onFrame({ world, kind, time, frame })    the look-clip frame that is now on screen (back frames are mapped to their look frame), when it changes
//   onEntry({ world, wrap, def })            a world's patch element was just created and attached (to add layers inside it)
// before: a node inside host that the patch is inserted in front of (so it always sits above every world video, whatever was created first).
export function createHeadVideoPlayer({ host, clips = {}, onStatus = () => {}, onState = () => {}, onFrame = () => {}, onEntry = () => {}, before = null, timers, createVideo, userAgent, preferWebm, hasUserActivation = defaultHasActivation, timing } = {}) {
  const T = { ...HEAD_VIDEO_TIMING, ...(timing || {}) };
  const clock = timers || { setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms), clearTimeout: (id) => globalThis.clearTimeout(id) };
  const defs = new Map();
  for (const [id, clip] of Object.entries(clips || {})) { const def = normaliseClip(clip); if (def) defs.set(id, def); }
  const entries = new Map();
  const waiters = new Set(), resumeWaiters = new Set(), timerIds = new Set();
  let gen = 0, destroyed = false, holding = false, owner = null, state = NEUTRAL, active = null, motionEntry = null, watchTimer = 0;
  let scrubOwner = null, scrubPrev = null; // scrub(): the entry whose head follows the pose, and the one that is dissolving away behind it

  const emit = (event) => { try { onStatus({ source: 'head-video', ...event }); } catch { /* a listener must not break playback */ } };
  // Owner and state always change together, and the listener hears about it after both are set, so nothing outside ever sees a mixed pair.
  function assume(nextOwner, nextState) {
    if (owner === nextOwner && state === nextState) return;
    owner = nextOwner; state = nextState;
    try { onState({ state: destroyed ? NEUTRAL : state, world: destroyed || !owner ? null : owner.id }); } catch { /* a listener must not break playback */ }
  }
  // A head that follows the pointer (scrub) came or went: the page's state line is rewritten from the player's own state, which has not changed.
  const notifyFollow = () => { try { onState({ state: destroyed ? NEUTRAL : state, world: destroyed || !owner ? null : owner.id }); } catch { /* a listener must not break playback */ } };
  // The look-clip frame on screen, announced when it changes (the dim-reveal layer follows it).
  function announce(entry, rec, t) {
    const frame = lookFrameOf(entry.def, rec.kind, t);
    if (frame === null || frame === entry.shownFrame) return;
    entry.shownFrame = frame;
    try { onFrame({ world: entry.id, kind: rec.kind, time: t, frame }); } catch { /* a listener must not break playback */ }
  }
  const frameTick = (rec) => { if (!destroyed && rec.entry.live === rec) { const t = presentedTime(rec); announce(rec.entry, rec, t); maybeEarlyFade(rec, t); } };
  function setTimer(fn, ms) { const id = clock.setTimeout(() => { timerIds.delete(id); fn(); }, ms); timerIds.add(id); return id; }
  function clearTimer(id) { if (id) { timerIds.delete(id); clock.clearTimeout(id); } }

  // ---- cancellable waits: every await in a request is one of these, so a newer request can cancel all of them at once ----
  function wait(register) {
    return new Promise((resolve) => {
      const w = { fin: false, cleanups: [], done(value) { if (w.fin) return; w.fin = true; waiters.delete(w); for (const fn of w.cleanups) safe(fn); resolve(value); } };
      waiters.add(w);
      try { register(w); } catch (error) { w.done({ error }); }
    });
  }
  const listen = (w, target, type, fn) => { if (w.fin) return; target.addEventListener(type, fn); w.cleanups.push(() => target.removeEventListener(type, fn)); };
  const cancelWaiters = () => { for (const w of [...waiters]) w.done('cancel'); };

  // ---- stall watchdog: re-armed by every sign of life while a request is moving ----
  function arm() { clearTimer(watchTimer); watchTimer = setTimer(onWatch, T.stallMs); }
  function kick() { if (watchTimer) arm(); }
  function disarm() { clearTimer(watchTimer); watchTimer = 0; }
  function onWatch() {
    watchTimer = 0;
    if (destroyed) return;
    if (holding) { arm(); return; }
    const entry = motionEntry;
    if (!entry || !active || active.finished) return;
    emit({ status: HEAD_VIDEO_STATUS.stalled, world: entry.id });
    abort(entry);
  }

  // ---- elements ----
  function makeRec(entry, kind, files) {
    const doc = host.ownerDocument || globalThis.document;
    const video = createVideo ? createVideo(kind, entry.id) : doc.createElement('video');
    const probe = typeof video.canPlayType === 'function' ? (type) => video.canPlayType(type) : null;
    // retired: deliberately frozen by pose() while another clip takes over (hold/resume must never revive it).
    // needed: a turn-back is waiting for this clip (only then does a failure of the back clip abort the pose).
    const rec = { entry, kind, video, sources: orderSources(files, probe, { userAgent, preferWebm }), sourceIndex: 0, srcApplied: false, listeners: [], presented: null, rvfc: 0, wantPlay: false, failed: false, retired: false, needed: false, fadeAt: null };
    video.muted = true; video.defaultMuted = true; video.loop = false; video.playsInline = true; video.autoplay = false; video.preload = 'none';
    for (const [name, value] of [['muted', ''], ['playsinline', ''], ['webkit-playsinline', ''], ['aria-hidden', 'true'], ['tabindex', '-1'], ['disablepictureinpicture', ''], ['disableremoteplayback', ''], ['data-head-kind', kind]]) video.setAttribute(name, value);
    Object.assign(video.style, { position: 'absolute', left: '0%', top: '0%', width: '100%', height: '100%', objectFit: 'fill', opacity: '0', zIndex: '1', pointerEvents: 'none' });
    const on = (type, handler) => { video.addEventListener(type, handler); rec.listeners.push([type, handler]); };
    on('error', () => { if (video.error) onVideoError(rec); });
    for (const type of ['timeupdate', 'playing', 'seeked', 'canplay', 'loadeddata']) on(type, () => { kick(); pollAlive(); if (type === 'timeupdate' || type === 'seeked') frameTick(rec); });
    // The back clip is fetched at low priority (metadata only) while the look plays; it is promoted to a full download as soon as the look is
    // playable through, or at the latest when the turn back is asked for.
    if (kind === 'look') on('canplaythrough', () => promote(entry));
    // scrub(): the look clip is seeked, never played. Both handlers ignore an entry that was never scrubbed.
    if (kind === 'look') { on('seeked', () => scrubSeeked(entry)); for (const type of ['loadeddata', 'canplay']) on(type, () => scrubStep(entry)); }
    return rec;
  }

  function createEntry(id, def) {
    const doc = host.ownerDocument || globalThis.document;
    const wrap = doc.createElement('div');
    for (const [name, value] of [['aria-hidden', 'true'], ['data-head-world', id], ['class', 'studio-head-video']]) wrap.setAttribute(name, value);
    const box = boxOf(def.origin, def.size, def.plate);
    const fadeInMs = def.fadeInMs ?? T.fadeInMs, fadeOutMs = def.fadeOutMs ?? T.fadeOutMs;
    Object.assign(wrap.style, { position: 'absolute', left: box.left, top: box.top, width: box.width, height: box.height, opacity: '0', pointerEvents: 'none', willChange: 'opacity', transition: `opacity ${fadeInMs}ms ease-out` });
    if (def.maskUrl) {
      for (const prefix of ['mask', 'webkitMask']) {
        wrap.style[`${prefix}Image`] = quote(def.maskUrl); wrap.style[`${prefix}Size`] = '100% 100%'; wrap.style[`${prefix}Position`] = '0% 0%'; wrap.style[`${prefix}Repeat`] = 'no-repeat';
      }
    }
    const entry = { id, def, wrap, hand: null, recs: null, live: null, visible: false, fadeTimer: 0, fadeCbs: [], overlapTimer: 0, failed: false, blocked: false, blockedAt: 0, backFailed: false, shownFrame: null, fadeInMs, fadeOutMs, earlyFade: false, earlyDone: false, earlyTimer: 0, fadeRequested: false };
    entry.recs = { look: makeRec(entry, 'look', def.look), back: makeRec(entry, 'back', def.back) };
    wrap.appendChild(entry.recs.look.video); wrap.appendChild(entry.recs.back.video);
    if (def.hand) {
      const hand = doc.createElement('img');
      for (const [name, value] of [['alt', ''], ['aria-hidden', 'true'], ['draggable', 'false'], ['data-head-hand', id], ['decoding', 'async']]) hand.setAttribute(name, value);
      const hb = boxOf(def.hand.origin, def.hand.size, def.plate);
      Object.assign(hand.style, { position: 'absolute', left: hb.left, top: hb.top, width: hb.width, height: hb.height, opacity: '0', pointerEvents: 'none' });
      hand.src = def.hand.url;
      entry.hand = hand;
    }
    const kids = Array.from(host.children || []);
    const poster = kids.find((child) => /^(PICTURE|IMG)$/i.test(child.tagName || ''));
    // With `before`, the patch goes in front of that node: after the poster and every world video, below the dim masks.
    const anchor = before && before.parentNode === host ? before : null;
    host.insertBefore(wrap, anchor || (poster ? (kids[kids.indexOf(poster) + 1] || null) : null));
    if (entry.hand) { const after = Array.from(host.children || []); host.insertBefore(entry.hand, after[after.indexOf(wrap) + 1] || null); }
    entries.set(id, entry);
    try { onEntry({ world: id, wrap, def }); } catch { /* a listener must not break playback */ }
    return entry;
  }

  function applySource(rec, preload = 'auto') {
    const url = rec.sources[rec.sourceIndex];
    if (!url) return false;
    rec.video.preload = preload;
    rec.video.src = url;
    rec.srcApplied = true;
    return true;
  }

  function onVideoError(rec) {
    if (destroyed || rec.failed || !rec.srcApplied) return;
    const code = rec.video.error && rec.video.error.code;
    if (rec.sourceIndex + 1 < rec.sources.length) { rec.sourceIndex += 1; applySource(rec, rec.video.preload || 'auto'); return; } // one fallback; waiters keep waiting
    rec.failed = true;
    // The back clip is only needed once she has to turn back. If it fails before that (it is fetched in the background), the held head
    // stays exactly as it is and the release falls back to the plain fade-out; nothing dissolves by itself while the pointer is still on the world.
    if (rec.kind === 'back' && !rec.needed) {
      rec.entry.backFailed = true;
      emit({ status: HEAD_VIDEO_STATUS.error, world: rec.entry.id, reason: `back:${code ? `MEDIA_ERR_${code}` : 'error'}` });
      return;
    }
    fail(rec.entry, HEAD_VIDEO_STATUS.error, code ? `MEDIA_ERR_${code}` : 'error');
  }

  // ---- frame tracking: the presented media time is what is really on screen, so interruptions mirror from it ----
  function trackFrames(rec) {
    const v = rec.video;
    if (rec.rvfc || typeof v.requestVideoFrameCallback !== 'function') return;
    const step = (_now, meta) => {
      rec.rvfc = 0;
      if (destroyed) return;
      rec.presented = meta && finite(meta.mediaTime) ? meta.mediaTime : v.currentTime;
      kick();
      frameTick(rec);
      if (!v.paused && !v.ended) rec.rvfc = safe(() => v.requestVideoFrameCallback(step)) || 0;
    };
    rec.rvfc = safe(() => v.requestVideoFrameCallback(step)) || 0;
  }
  const presentedTime = (rec) => (rec.presented != null ? rec.presented : (rec.video.currentTime || 0));
  function stopRec(rec) { rec.wantPlay = false; safe(() => rec.video.pause()); }

  // ---- fades: compositor-only opacity, completion by timer because transitions do not run in hidden tabs ----
  function fadeIn(entry, ms = entry.fadeInMs, ease = 'ease-out') {
    clearTimer(entry.fadeTimer); entry.fadeTimer = 0; entry.fadeCbs = [];
    entry.wrap.style.transition = `opacity ${ms}ms ${ease}`;
    // When the clips are cached everything up to here can happen between two frames, and a style that was never computed at opacity 0 does not
    // transition at all: the patch would pop in. Flushing style first registers 0 as the start value.
    safe(() => { if (typeof entry.wrap.getBoundingClientRect === 'function') entry.wrap.getBoundingClientRect(); });
    entry.wrap.style.opacity = '1';
    if (entry.hand) entry.hand.style.opacity = '1'; // the hand layer is pixel-identical to the poster, so it may show at once
    entry.visible = true;
  }
  function finishFadeOut(entry) {
    entry.fadeTimer = 0; entry.fadeRequested = false;
    const cbs = entry.fadeCbs; entry.fadeCbs = [];
    cleanup(entry);
    for (const fn of cbs) safe(fn);
    if (entry.sc) notifyFollow();
    // The pointer came back to this world while its patch was fading out: the rewind of cleanup() has just thrown away the frame that was being sought, and nothing else will ask for it.
    if (entry.sc && entry === scrubOwner && entry.sc.want > 1) scrubStep(entry);
  }
  function fadeOut(entry, cb, ms = entry.fadeOutMs, ease = 'ease-out') {
    if (entry.fadeTimer && !entry.visible) { if (cb) entry.fadeCbs.push(cb); return; } // already fading out: just wait for it
    clearTimer(entry.fadeTimer);
    entry.fadeCbs = cb ? [cb] : [];
    entry.visible = false;
    if (entry.earlyFade) { // the patch is already on its way out (the turn back started its fade before the clip ended): wait only for the rest of that fade
      entry.fadeRequested = true;
      entry.fadeTimer = entry.earlyDone ? setTimer(() => finishFadeOut(entry), 0) : entry.earlyTimer;
      return;
    }
    entry.wrap.style.transition = `opacity ${ms}ms ${ease}`;
    entry.wrap.style.opacity = '0';
    entry.fadeTimer = setTimer(() => finishFadeOut(entry), ms);
  }
  // The turn back ends with the patch already gone: its fade-out starts when the back clip has fadeOutMs of playing time left (media time, so a pause, a hold and a
  // faster hop return all stay right), and the poster head is back exactly when she reaches neutral. rec.fadeAt is that media time. A late frame callback only starts
  // the fade later; without any the ordinary fade after the clip applies.
  function maybeEarlyFade(rec, t) {
    const entry = rec.entry;
    if (rec.fadeAt === null || rec.kind !== 'back' || entry.earlyFade || !entry.visible || entry.live !== rec || t < rec.fadeAt) return;
    entry.earlyFade = true; entry.earlyDone = false;
    entry.wrap.style.transition = `opacity ${entry.fadeOutMs}ms ease-out`;
    entry.wrap.style.opacity = '0';
    if (entry.hand) entry.hand.style.opacity = '0';
    entry.earlyTimer = setTimer(() => { entry.earlyTimer = 0; entry.earlyDone = true; if (entry.fadeRequested) finishFadeOut(entry); }, entry.fadeOutMs);
  }
  // A new clip takes over while the patch is fading out early: bring it back from where the fade has got to.
  function cancelEarlyFade(entry) {
    if (!entry.earlyFade) return;
    clearTimer(entry.earlyTimer); entry.earlyTimer = 0; entry.earlyFade = false; entry.earlyDone = false; entry.fadeRequested = false;
    if (entry.fadeTimer) { clearTimer(entry.fadeTimer); entry.fadeTimer = 0; entry.fadeCbs = []; }
    entry.wrap.style.transition = `opacity ${entry.fadeInMs}ms ease-out`;
    entry.wrap.style.opacity = '1';
    if (entry.hand) entry.hand.style.opacity = '1';
  }
  function setRate(entry, rec, rate) {
    safe(() => { rec.video.playbackRate = rate; });
    // fadeOutMs of MEDIA time before the end, whatever the rate: that is where the pose is within about 15 percent of neutral, so the patch dissolves into the poster head when the two
    // look alike. (Scaling it by the rate started the fade of a hop return at half the turn, a half-turned head dissolving into the neutral one: a visible double head.)
    rec.fadeAt = rec.kind === 'back' ? Math.max(0, entry.def.durationSec - entry.fadeOutMs / 1000) : null;
  }
  // A new request for this world takes over the element: a fade-out that is still pending must not run its cleanup() underneath it
  // (it would pause the clips and hide them while the new look waits for a frame it can never get).
  function cancelFade(entry) { clearTimer(entry.fadeTimer); entry.fadeTimer = 0; entry.fadeCbs = []; cancelEarlyFade(entry); }
  // Back to the plain poster: both clips paused and hidden, the look clip rewound for the next turn.
  function cleanup(entry) {
    clearTimer(entry.overlapTimer); entry.overlapTimer = 0;
    clearTimer(entry.earlyTimer); entry.earlyTimer = 0; entry.earlyFade = false; entry.earlyDone = false; entry.fadeRequested = false;
    for (const rec of Object.values(entry.recs)) { stopRec(rec); rec.retired = false; rec.needed = false; rec.fadeAt = null; safe(() => { rec.video.playbackRate = 1; }); rec.video.style.opacity = '0'; rec.presented = null; }
    entry.live = null; entry.visible = false;
    entry.wrap.style.opacity = '0';
    if (entry.hand) entry.hand.style.opacity = '0';
    const look = entry.recs.look;
    if (look.srcApplied && look.video.readyState >= 1) safe(() => { look.video.currentTime = 0; });
    entry.shownFrame = null; // the next turn announces its first frame again
    if (entry.sc) { clearTimer(entry.sc.guard); entry.sc.guard = 0; entry.sc.shown = -1; entry.sc.seeking = false; } // the clip was rewound: the next scrub seeks again (sc.from is kept: it belongs to a dissolve that is still to come)
    if (scrubPrev === entry) scrubPrev = null;
  }
  // A failed, blocked or stalled world: the poster head simply stays.
  function abort(entry) {
    if (owner === entry) assume(null, NEUTRAL);
    if (motionEntry === entry) motionEntry = null;
    disarm();
    if (entry.visible) fadeOut(entry); else if (!entry.fadeTimer) cleanup(entry);
    cancelWaiters();
  }
  function fail(entry, status, reason) {
    if (destroyed) return;
    if (status === HEAD_VIDEO_STATUS.error) entry.failed = true;
    emit({ status, world: entry.id, ...(reason ? { reason } : {}) });
    abort(entry);
  }

  // ---- one step each: load+seek, frame after seek, play (+first frame), reach the end ----
  async function prepare(entry, rec, target, req) {
    const v = rec.video;
    if (!rec.srcApplied && !applySource(rec)) { fail(entry, HEAD_VIDEO_STATUS.error, 'no-source'); return false; }
    let r = await wait((w) => {
      const ready = () => { if (v.readyState >= 2) w.done('ok'); };
      if (v.readyState >= 2) { w.done('ok'); return; }
      listen(w, v, 'loadeddata', ready); listen(w, v, 'canplay', ready);
    });
    if (r !== 'ok' || !alive(req)) return false;
    if (Math.abs((v.currentTime || 0) - target) > 1e-3 || v.seeking) {
      r = await wait((w) => {
        listen(w, v, 'seeked', () => { if (v.readyState >= 2) w.done('ok'); });
        v.currentTime = target;
      });
      if (r !== 'ok' || !alive(req)) return false;
    }
    rec.presented = null;
    return true;
  }

  async function frameAfterSeek(rec, req) {
    const v = rec.video;
    const r = await wait((w) => {
      const done = () => w.done('ok');
      if (typeof v.requestVideoFrameCallback === 'function') { const id = v.requestVideoFrameCallback(done); w.cleanups.push(() => safe(() => v.cancelVideoFrameCallback && v.cancelVideoFrameCallback(id))); }
      const id = setTimer(done, T.frameFallbackMs); w.cleanups.push(() => clearTimer(id));
    });
    return r === 'ok' && alive(req);
  }

  async function play(entry, rec, req, frameStart) {
    const v = rec.video;
    let aborts = 0;
    for (;;) {
      if (holding && (await wait((w) => { resumeWaiters.add(w); w.cleanups.push(() => resumeWaiters.delete(w)); })) !== 'ok') return false;
      if (!alive(req)) return false;
      const r = await wait((w) => {
        let playOk = false, frame = frameStart == null;
        const check = () => { if (playOk && frame) w.done('ok'); };
        if (frameStart != null) {
          if (typeof v.requestVideoFrameCallback === 'function') { const id = v.requestVideoFrameCallback(() => { frame = true; check(); }); w.cleanups.push(() => safe(() => v.cancelVideoFrameCallback && v.cancelVideoFrameCallback(id))); }
          const poll = () => { if (!frame && !v.paused && v.readyState >= 2 && v.currentTime !== frameStart) { frame = true; check(); } };
          listen(w, v, 'playing', poll); listen(w, v, 'timeupdate', poll);
        }
        let p;
        try { p = v.play(); } catch (error) { w.done({ error }); return; }
        if (p && typeof p.then === 'function') p.then(() => { playOk = true; check(); }, (error) => w.done({ error }));
        else { playOk = true; check(); }
      });
      if (r === 'cancel' || !alive(req)) return false;
      if (r === 'ok') { rec.wantPlay = false; trackFrames(rec); return true; }
      const name = r.error && r.error.name;
      if (name === 'NotAllowedError') { entry.blocked = true; entry.blockedAt = nowMs(); emit({ status: HEAD_VIDEO_STATUS.blocked, world: entry.id }); abort(entry); return false; }
      // An interrupted request (a hold pauses the clip while play() is pending, or a source switch): try again. While holding the loop waits
      // for the resume first, so every Pause or tab-hide cycle during one play() attempt gets its own retry; otherwise at most twice.
      if (name === 'AbortError' && (holding || aborts++ < 2)) continue;
      fail(entry, HEAD_VIDEO_STATUS.error, name || 'play-rejected');
      return false;
    }
  }

  async function endOf(rec, req) {
    const v = rec.video;
    const r = await wait((w) => {
      if (v.ended) { w.done('ok'); return; }
      listen(w, v, 'ended', () => w.done('ok'));
      listen(w, v, 'timeupdate', () => { if (v.ended) w.done('ok'); });
    });
    return r === 'ok' && alive(req);
  }

  // Make `entry` show the `kind` clip (look: neutral -> held look; back: held look -> neutral) and play it to its last frame.
  // rate: playback rate of this clip (1, or hopReturnRate for the turn back that hands over to another world).
  async function pose(entry, kind, req, rate = 1) {
    const rec = entry.recs[kind], from = entry.live;
    rec.retired = false;
    for (const other of Object.values(entry.recs)) other.needed = other === rec && kind === 'back';
    if (from === rec) { // continuing the clip already on screen (a repeated or re-asked request)
      setRate(entry, rec, rate);
      if (rec.video.ended) return true;
      if (rec.video.paused && !holding) { if (!(await play(entry, rec, req, null))) return false; }
      else if (rec.video.paused) rec.wantPlay = true;
      return endOf(rec, req);
    }
    let target = 0;
    // Freeze the current pose, then mirror it. The frozen clip stays `live` until the new one is revealed, so it is marked retired:
    // a hold/resume in between must never play it again underneath the incoming clip.
    if (from) { stopRec(from); from.retired = true; from.fadeAt = null; cancelEarlyFade(entry); target = mirrorTime(entry.def, presentedTime(from)); }
    if (!(await prepare(entry, rec, target, req))) return false;
    if (from && !(await frameAfterSeek(rec, req))) return false;
    if (!alive(req)) return false;
    // Reveal. The new clip goes on top of the frozen old one; the old one is hidden once the overlap has passed.
    setRate(entry, rec, rate);
    rec.video.style.zIndex = '2'; rec.video.style.opacity = '1';
    if (from) {
      from.video.style.zIndex = '1';
      clearTimer(entry.overlapTimer);
      entry.overlapTimer = setTimer(() => { entry.overlapTimer = 0; if (entry.live === rec) from.video.style.opacity = '0'; }, T.overlapMs);
    }
    entry.live = rec;
    announce(entry, rec, rec.video.currentTime);
    const needFrame = !(from && entry.visible); // from a hidden patch, fade in only once a real frame has been presented
    if (!(await play(entry, rec, req, needFrame ? rec.video.currentTime : null))) return false;
    if (!alive(req)) return false;
    if (!entry.visible) fadeIn(entry);
    return endOf(rec, req);
  }

  // The back clip is primed when the look starts, in parallel with it but at low priority: metadata only, so it cannot compete with the look for
  // bandwidth. A quick leave on a slow link then still has something to turn back with. promote() upgrades it to a full download once the
  // look is playable through (or held, or released), so it is also ready when she leaves after a hold.
  function prime(entry) {
    const back = entry.recs.back;
    if (entry.failed || entry.backFailed || back.srcApplied) return;
    applySource(back, 'metadata');
  }
  function promote(entry) {
    const back = entry.recs.back;
    if (entry.sc) return; // a head that follows the pointer is scrubbed on its look clip: the turn back is never needed, so it is never downloaded
    if (entry.failed || entry.backFailed || back.failed) return;
    if (!back.srcApplied) { applySource(back, 'auto'); return; }
    if (back.video.preload !== 'auto') safe(() => { back.video.preload = 'auto'; });
  }

  // ---- requests ----
  function dead(opts) { return !!(opts && ((opts.signal && opts.signal.aborted) || (typeof opts.isCurrent === 'function' && safe(opts.isCurrent) === false))); }
  // False when superseded. A look request whose signal aborted or whose isCurrent() went false is turned into a release.
  function alive(req) {
    if (destroyed || req.gen !== gen) return false;
    if (req.kind === 'look' && dead(req.opts)) { start('release', null, {}); return false; }
    return true;
  }
  function pollAlive() { if (active && !active.finished) alive(active); }

  // One head dissolves into another at the same pose. Whichever patch is painted on top dissolves over the other one, which stays opaque underneath, so the poster head never
  // shows through the middle of the dissolve; the old patch is stood down once the new one covers it (unless it has become the owner again in the meantime).
  function crossfade(prev, entry, ms) {
    const above = !prev.wrap.compareDocumentPosition || (prev.wrap.compareDocumentPosition(entry.wrap) & 4) !== 0;
    if (above) {
      fadeIn(entry, ms, 'ease-in-out');
      setTimer(() => { if (owner !== prev && scrubOwner !== prev) { if (prev.visible) fadeOut(prev); if (scrubPrev === prev) scrubPrev = null; } }, ms);
    } else {
      entry.wrap.style.transition = 'none'; entry.wrap.style.opacity = '1'; entry.visible = true;
      fadeOut(prev, null, ms, 'ease-in-out');
    }
  }

  // ---- scrub: the head follows a continuous input (the pointer) instead of playing on a clock (27 Oct 2026, head-follow.js) ----
  // scrub(world, pose): the head of `world` shows the look-clip frame of `pose` (0 = the poster head, 1 = the held look). Only the look clip is fetched (the turn back is the same clip
  // read backwards), and only once the pointer is on that world's side. Nothing plays: every change of the wanted frame is one seek of the paused clip, the latest request wins.
  // The patch fades in once the frame on screen is past the first ones (they are the poster head) and fades out when it is back at them. A world on the same side takes over by
  // dissolving in over the old head, which keeps following the same pose until it is gone; a world on the other side is shown only after the caller has brought the old one to neutral.
  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  // The clips are re-timed so that frame k of N shows the pose 0.5 - 0.5 cos(pi k / (N - 1)); this is its inverse.
  const poseFrame = (def, pose) => Math.round((def.frames - 1) * Math.acos(1 - 2 * clamp01(finite(pose) ? pose : 0)) / Math.PI);
  function scrub(world, pose) {
    try {
      if (destroyed || holding) return false;
      const def = defs.get(world);
      if (!def || !(def.frames > 1) || !(def.fps > 0)) return false;
      let entry = entries.get(world);
      if (entry && entry.failed) { scrubRest(); return false; } // a failed clip must not leave the previous world's head frozen on screen
      if (!entry) entry = createEntry(world, def);
      const sc = entry.sc || (entry.sc = { want: 0, shown: -1, target: 0, seeking: false, from: null, guard: 0 });
      sc.want = poseFrame(def, pose);
      if (scrubOwner !== entry) {
        const prev = scrubOwner;
        scrubOwner = entry;
        // The head that is showing and is on the same side hands over by dissolving: this head comes in over it and it keeps following the pose until it is covered. That is the
        // previous owner, or (the pointer flipped again before the dissolve was done) the head that was already dissolving away. Only a head that is not showing yet can dissolve
        // in; one that is showing already (the pointer flipped back to it) simply takes over, and every other head that is on screen is faded out by strayHeads() below.
        const sameSide = (other) => !!other && other !== entry && other.visible && !!other.def.side && other.def.side === def.side;
        const from = !entry.visible ? (sameSide(prev) ? prev : sameSide(scrubPrev) ? scrubPrev : null) : null;
        if (prev && prev !== entry && prev.visible && prev.sc && !(prev.def.side && prev.def.side === def.side)) prev.sc.want = 0; // another side: the caller brought it to neutral, it just fades
        sc.from = from; scrubPrev = from;
      }
      strayHeads(entry);   // before the head that is dissolving away is stepped: one that has stood down must not be stepped (and shown) again
      if (scrubPrev && scrubPrev !== entry && scrubPrev.sc) { scrubPrev.sc.want = poseFrame(scrubPrev.def, pose); scrubStep(scrubPrev); }
      scrubStep(entry);
      return true;
    } catch { emit({ status: HEAD_VIDEO_STATUS.error, world, reason: 'exception' }); return false; }
  }
  // Fast pointer moves between worlds used to leave heads behind: a patch that was neither the one that follows the pointer nor the one dissolving away stayed on screen frozen at
  // whatever frame it had (found by probe-random.mjs, 28 Oct 2026: three heads showing at once, one stuck half turned). Whatever is showing and has no owner now fades out.
  function strayHeads(except) {
    for (const other of entries.values()) if (other.sc && other !== except && other !== scrubPrev && other.visible) fadeOut(other);
    if (scrubPrev && !scrubPrev.visible) scrubPrev = null;
  }
  const seekableEnd = (v) => { try { const s = v.seekable; return s && s.length ? s.end(s.length - 1) : 0; } catch { return 0; } };
  function scrubBlob(entry) {
    const sc = entry.sc, rec = entry.recs.look;
    sc.blob = 'loading';
    if (typeof fetch !== 'function') { fail(entry, HEAD_VIDEO_STATUS.error, 'not-seekable'); return; }
    fetch(rec.video.currentSrc || rec.sources[rec.sourceIndex]).then((r) => { if (!r.ok) throw new Error('http ' + r.status); return r.blob(); }).then((blob) => {
      if (destroyed || entry.failed) return;
      sc.blob = URL.createObjectURL(blob); sc.shown = -1; sc.seeking = false;
      rec.video.src = sc.blob; // 'loadeddata' calls scrubStep again, now on a clip that can be sought
    }).catch(() => { if (!destroyed) fail(entry, HEAD_VIDEO_STATUS.error, 'not-seekable'); });
  }
  function scrubStep(entry) {
    const sc = entry.sc;
    if (!sc || destroyed || entry.failed) return;
    const rec = entry.recs.look, v = rec.video;
    if (!rec.srcApplied && !applySource(rec, 'auto')) { fail(entry, HEAD_VIDEO_STATUS.error, 'no-source'); return; }
    if (sc.seeking) return; // 'seeked' calls back in, and the guard asks again if it never comes
    if (v.readyState < 2) { if ((sc.tries = (sc.tries || 0) + 1) <= 260) scrubGuard(entry, sc.tries <= 60 ? 100 : 500); return; } // 'loadeddata' and 'canplay' call back in; the guard covers an event that never comes
    sc.tries = 0;
    // A server without HTTP Range support delivers the clip as a stream that cannot be sought (seekable is empty, every seek snaps to 0): she would never turn (found on the owner's old
    // preview server, 27 Oct 2026). The clip is then fetched whole and played from memory, which is always seekable.
    if (!sc.blob && v.seekable && seekableEnd(v) < entry.def.durationSec * 0.9) { scrubBlob(entry); return; }
    if (sc.shown === sc.want) { scrubVisibility(entry); return; }
    sc.seeking = true; sc.target = sc.want; rec.presented = null;
    v.currentTime = (sc.target + 0.5) / entry.def.fps;
    scrubGuard(entry, 400);
  }
  // The scrub only moves on an event ('seeked', 'loadeddata'), and the follower goes to sleep once the pose has settled, so one event that never comes (a seek the browser dropped,
  // one answered for a frame that has since been rewound) would leave her stuck at a half turn for good. The guard asks again: while the browser reports that it is still seeking it
  // only waits (a slow machine is not a lost seek), otherwise the seek is issued once more. It is cleared by the event, so nothing is pending while she is settled.
  function scrubGuard(entry, ms) {
    const sc = entry.sc; if (!sc) return;
    clearTimer(sc.guard);
    sc.guard = setTimer(() => {
      sc.guard = 0;
      if (destroyed || entry.failed) return;
      if (sc.seeking && entry.recs.look.video.seeking === true && (sc.waits = (sc.waits || 0) + 1) <= 8) { scrubGuard(entry, 400); return; }
      sc.seeking = false; sc.shown = -1; sc.waits = 0; scrubStep(entry); // the frame on screen is unknown now, so the wanted one is sought even if it equals the one believed shown
    }, ms);
  }
  function scrubSeeked(entry) {
    const sc = entry.sc;
    if (!sc || destroyed) return;
    if (entry.recs.look.video.seeking === true) return; // another seek is already on its way: its own 'seeked' follows
    clearTimer(sc.guard); sc.guard = 0; sc.waits = 0;
    if (!sc.seeking) { scrubStep(entry); return; } // a seek the scrub did not ask for (the rewind of cleanup()): nothing is known about the frame on screen, so look again
    sc.seeking = false; sc.shown = sc.target;
    entry.live = entry.recs.look;
    announce(entry, entry.recs.look, (sc.shown + 0.5) / entry.def.fps);
    scrubVisibility(entry);
    if (sc.want !== sc.shown) scrubStep(entry);
  }
  function scrubVisibility(entry) {
    const sc = entry.sc, rec = entry.recs.look;
    // Only the head that follows the pointer may fade in. The head dissolving away behind it (scrubPrev) keeps following the pose until it is gone but never comes back, and any other head
    // that is showing has no owner and fades out. A head that lost the pointer while its seek was in flight used to fade itself in when the seek landed and stay on screen at that frame, and
    // a head that had just been stood down was shown again by the next pose (probe-random.mjs and the independent review, 28 Oct 2026).
    if (entry !== scrubOwner) {
      if (entry.visible && (entry !== scrubPrev || (sc.shown <= 1 && sc.want <= 1))) fadeOut(entry);
      return;
    }
    if (!entry.visible && sc.shown >= 2) {
      rec.video.style.zIndex = '2'; rec.video.style.opacity = '1';
      cancelFade(entry); // a fade-out that is still running is reversed, not finished
      const from = sc.from; sc.from = null;
      if (from && from.visible) crossfade(from, entry, T.directHopMs);
      else { fadeIn(entry); if (scrubPrev && scrubPrev !== entry && scrubPrev.visible) fadeOut(scrubPrev); } // no head to dissolve from: whatever was dissolving away is stood down now
      notifyFollow();
    } else if (entry.visible && sc.shown <= 1 && sc.want <= 1) {
      // Frame 1 is the poster head to the eye, and a pose resting just outside the dead zone wants exactly that frame for good: the patch used to stay on screen at neutral (probe-random.mjs).
      fadeOut(entry);
    }
  }
  // Paused, hidden, reduced motion or no clip: whatever head is showing fades out to the poster head. The pose is not kept.
  function scrubRest() {
    for (const entry of entries.values()) if (entry.sc) { if (entry === scrubOwner || entry === scrubPrev) entry.sc.want = 0; if (entry.visible) fadeOut(entry); }
    scrubPrev = null;
  }

  // A hop between two worlds on the same side, from a fully held head: she stays turned. The new world's look clip is parked on its last frame (its held pose) and its patch
  // dissolves in over the held old one; the old patch is stood down once the new one covers it. Resolves true when done, false when superseded, and null when the new
  // clip could not be shown (the caller then falls back to the plain turn back through neutral).
  async function directHop(prev, entry, req) {
    if (!(entry.def.durationSec > 0)) return null;
    cancelFade(entry); // a stale fade-out of this very element must not clean it up under the new head
    motionEntry = entry; arm();
    const rec = entry.recs.look;
    rec.retired = false;
    for (const other of Object.values(entry.recs)) other.needed = false;
    const last = Math.max(0, entry.def.durationSec - 0.5 / (entry.def.fps || 60));
    const ready = (await prepare(entry, rec, last, req)) && (await frameAfterSeek(rec, req));
    if (!alive(req)) return false;
    if (!ready) return null;
    setRate(entry, rec, 1);
    rec.video.style.zIndex = '2'; rec.video.style.opacity = '1';
    entry.live = rec;
    announce(entry, rec, rec.video.currentTime);
    crossfade(prev, entry, T.directHopMs);
    assume(entry, HELD); disarm(); prime(entry); promote(entry);
    return true;
  }

  async function run(req) {
    if (req.kind === 'look') {
      const entry = req.entry;
      if (owner && owner !== entry && state === HELD && owner.visible && owner.live && owner.live.kind === 'look' && owner.def.side && owner.def.side === entry.def.side) {
        const direct = await directHop(owner, entry, req);
        if (direct !== null) return direct;
        if (entry.failed) { releaseCurrent(); return false; } // the new clip is unusable: let go of the old head the plain way
      }
      if (owner && owner !== entry) { // release the world that is looking, then turn to the new one
        const prev = owner;
        motionEntry = prev; assume(prev, TURNING_BACK); arm();
        promote(prev);
        if (prev.visible && !prev.backFailed && (!(await pose(prev, 'back', req, T.hopReturnRate)) || !alive(req))) return false;
        if (prev.visible) fadeOut(prev); // it fades away behind the new patch; both show the neutral pose
        else if (!prev.fadeTimer) cleanup(prev); // it never showed anything: just stand it down
        assume(null, NEUTRAL);
      }
      cancelFade(entry); // a stale fade-out of this very element must not clean it up under the new look
      motionEntry = entry; assume(entry, TURNING_IN); arm();
      const posing = pose(entry, 'look', req); // its synchronous part starts the look download first ...
      prime(entry);                            // ... and only then is the back clip primed beside it
      if (!(await posing) || !alive(req)) return false;
      assume(entry, HELD); disarm(); promote(entry);
      return true;
    }
    const entry = owner;
    if (!entry) return true;
    motionEntry = entry; assume(entry, TURNING_BACK); arm();
    if (!entry.visible && !entry.fadeTimer) { cleanup(entry); assume(null, NEUTRAL); return true; } // never faded in: nothing to undo
    promote(entry);
    // No usable back clip (it failed in the background): the held head simply fades out instead of turning back.
    if (entry.visible && !entry.backFailed && (!(await pose(entry, 'back', req)) || !alive(req))) return false;
    disarm();
    const r = await wait((w) => { fadeOut(entry, () => w.done('ok')); });
    if (r !== 'ok' || !alive(req)) return false;
    if (owner === entry) assume(null, NEUTRAL);
    return true;
  }

  async function drive(req) {
    let result = false;
    try { result = await run(req); }
    catch (error) {
      result = false;
      if (!destroyed && req.gen === gen && req.entry) fail(req.entry, HEAD_VIDEO_STATUS.error, 'exception');
    } finally {
      if (active === req) disarm();
      req.settle(result);
    }
  }

  function start(kind, entry, opts) {
    gen += 1;
    const prev = active;
    cancelWaiters();
    if (prev) prev.settle(false);
    const req = { gen, kind, entry, opts, finished: false, onAbort: null };
    req.promise = new Promise((resolve) => { req.resolve = resolve; });
    req.settle = (value) => {
      if (req.finished) return;
      req.finished = true;
      if (req.onAbort && opts.signal && typeof opts.signal.removeEventListener === 'function') opts.signal.removeEventListener('abort', req.onAbort);
      req.resolve(value);
    };
    active = req;
    if (opts.signal && typeof opts.signal.addEventListener === 'function') {
      req.onAbort = () => { if (req.finished) return; if (kind === 'release') req.settle(false); else alive(req); }; // an aborted release still finishes the turn back
      opts.signal.addEventListener('abort', req.onAbort, { once: true });
    }
    drive(req);
    return req.promise;
  }

  function releaseCurrent() { if (owner && !(active && active.kind === 'release' && !active.finished)) start('release', null, {}); }

  function lookAt(world, opts) {
    try {
      if (destroyed) return Promise.resolve(false);
      const options = opts || {};
      if (dead(options)) return Promise.resolve(false);
      const def = defs.get(world);
      let entry = entries.get(world);
      if (!def || (entry && entry.failed)) { releaseCurrent(); return Promise.resolve(false); }
      if (entry && entry.blocked) {
        // Never hammer play() without a new gesture: hasUserActivation(sinceMs) says whether one happened after the refusal.
        if (!safe(() => hasUserActivation(entry.blockedAt))) { releaseCurrent(); return Promise.resolve(false); }
        entry.blocked = false;
      }
      if (entry && owner === entry && state === HELD && !(active && !active.finished)) return Promise.resolve(true);
      if (!entry) entry = createEntry(world, def);
      return start('look', entry, options);
    } catch {
      emit({ status: HEAD_VIDEO_STATUS.error, world, reason: 'exception' });
      return Promise.resolve(false);
    }
  }

  function release(opts) {
    try {
      if (destroyed) return Promise.resolve(false);
      if (!owner) return Promise.resolve(true);
      return start('release', null, opts || {});
    } catch { return Promise.resolve(false); }
  }

  // Drop the head back to the poster WITHOUT a turn back, with a plain fade-out: used while paused, when the selection was released but a
  // turn back must not play. Whatever was in flight is superseded; a later resume has nothing left to play.
  function settle() {
    try {
      if (destroyed || !owner) return Promise.resolve(true);
      const entry = owner;
      gen += 1; cancelWaiters();
      if (active) { active.settle(false); active = null; }
      assume(null, NEUTRAL);
      if (motionEntry === entry) motionEntry = null;
      disarm();
      if (entry.visible) fadeOut(entry); else if (!entry.fadeTimer) cleanup(entry);
      return Promise.resolve(true);
    } catch { return Promise.resolve(false); }
  }

  function hold() {
    try {
      if (destroyed || holding) return;
      holding = true;
      // A clip that is mid-turn must come back on resume even if something else paused it first: the retained page's own "Pause ambient motion"
      // handler pauses every <video> in the document, and the renderer's sync with it runs just before this hold. A retired clip (frozen on purpose
      // while another clip takes over) is never revived.
      for (const entry of entries.values()) for (const rec of Object.values(entry.recs)) {
        const midTurn = !rec.retired && owner === entry && entry.live === rec && (state === TURNING_IN || state === TURNING_BACK) && !rec.video.ended;
        if ((!rec.video.paused && !rec.video.ended) || midTurn) { rec.wantPlay = true; safe(() => rec.video.pause()); }
      }
    } catch { /* never throw into the page */ }
  }

  function resume() {
    try {
      if (destroyed || !holding) return;
      holding = false;
      for (const entry of entries.values()) for (const rec of Object.values(entry.recs)) {
        if (!rec.wantPlay) continue;
        rec.wantPlay = false;
        const result = safe(() => rec.video.play());
        if (result && typeof result.then === 'function') result.then(undefined, (error) => { if (!destroyed && error && error.name === 'NotAllowedError') { entry.blocked = true; entry.blockedAt = nowMs(); emit({ status: HEAD_VIDEO_STATUS.blocked, world: entry.id }); abort(entry); } });
        trackFrames(rec);
      }
      for (const w of [...resumeWaiters]) w.done('ok');
      if (active && !active.finished) arm();
    } catch { /* never throw into the page */ }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true; gen += 1; holding = false;
    cancelWaiters();
    for (const w of [...resumeWaiters]) w.done('cancel');
    if (active) active.settle(false);
    active = null; owner = null; motionEntry = null; state = NEUTRAL; scrubOwner = scrubPrev = null;
    try { onState({ state: NEUTRAL, world: null }); } catch { /* a listener must not break playback */ }
    disarm();
    for (const entry of entries.values()) {
      if (entry.sc && typeof entry.sc.blob === 'string' && entry.sc.blob.startsWith('blob:')) safe(() => URL.revokeObjectURL(entry.sc.blob));
      clearTimer(entry.fadeTimer); clearTimer(entry.overlapTimer); entry.fadeTimer = entry.overlapTimer = 0; entry.fadeCbs = [];
      for (const rec of Object.values(entry.recs)) {
        const v = rec.video;
        if (rec.rvfc && typeof v.cancelVideoFrameCallback === 'function') safe(() => v.cancelVideoFrameCallback(rec.rvfc));
        rec.rvfc = 0;
        for (const [type, handler] of rec.listeners) safe(() => v.removeEventListener(type, handler));
        rec.listeners = [];
        safe(() => v.pause());
        safe(() => { v.removeAttribute('src'); v.load(); });
      }
      for (const node of [entry.hand, entry.wrap]) if (node) safe(() => { if (typeof node.remove === 'function') node.remove(); else if (node.parentNode) node.parentNode.removeChild(node); });
    }
    entries.clear();
    for (const id of [...timerIds]) clearTimer(id);
  }

  return {
    has: (world) => defs.has(world),
    lookAt, release, settle, hold, resume, destroy, scrub, scrubRest,
    // The world whose head is showing because it follows the pointer, or null.
    following: () => (destroyed || !scrubOwner || !(scrubOwner.visible || scrubOwner.fadeTimer) ? null : scrubOwner.id),
    current: () => (destroyed ? null : (owner ? owner.id : null)),
    state: () => (destroyed ? NEUTRAL : state),
    // Inspection helpers for harnesses and tests.
    element: (world) => { const entry = entries.get(world); return entry ? entry.wrap : null; },
    videos: (world) => { const entry = entries.get(world); return entry ? { look: entry.recs.look.video, back: entry.recs.back.video, hand: entry.hand } : null; },
    scrubDebug: () => [...entries.values()].filter((e) => e.sc).map((e) => { const v = e.recs.look.video; return { id: e.id, owner: e === scrubOwner, prev: e === scrubPrev, visible: e.visible, fading: !!e.fadeTimer, sc: { want: e.sc.want, shown: e.sc.shown, target: e.sc.target, seeking: e.sc.seeking, hasFrom: !!e.sc.from }, ct: +v.currentTime.toFixed(4), seeking: v.seeking, ready: v.readyState, op: e.wrap.style.opacity }; }),
    holding: () => holding
  };
}
