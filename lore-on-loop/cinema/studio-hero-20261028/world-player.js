// World player: one lazy, masked, independent loop per world, laid over the poster inside .studio-art.
// Nothing is created or downloaded until playOnly() asks for it. Latest activation wins. Never throws into the page.
// easing: the CSS timing function of the opacity fade (the page passes the shared ease of the choreography, scene.js TIMING.ease).
export const WORLD_PLAYER_TIMING = Object.freeze({ fadeMs: 220, pauseAfterFadeMs: 260, stallMs: 4000, easing: 'ease-out' });
export const WORLD_PLAYER_STATUS = Object.freeze({
  idle: 'idle', loading: 'loading', playing: 'playing', held: 'held', unavailable: 'unavailable',
  autoplayBlocked: 'autoplay-blocked', mediaError: 'media-error', stalled: 'stalled'
});

const pct = (value, total) => `${Math.round((value / total) * 1e6) / 1e4}%`;
const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const pair = (value) => Array.isArray(value) && value.length === 2 && value.every(finite);
const quote = (url) => `url("${String(url).replace(/"/g, '%22')}")`;

// Accepts the C3 clip shape and the metadata shape ({ sources:{mp4,webm}, posterWebp }). Returns null when unusable.
export function normaliseClip(clip) {
  if (!clip || typeof clip !== 'object') return null;
  const sources = clip.sources && typeof clip.sources === 'object' ? clip.sources : {};
  const mp4 = clip.mp4 || sources.mp4 || null;
  const webm = clip.webm || sources.webm || null;
  const plate = clip.plate || [1672, 941];
  if ((!mp4 && !webm) || !pair(clip.origin) || !pair(clip.size) || !pair(plate)) return null;
  if (clip.size[0] <= 0 || clip.size[1] <= 0 || plate[0] <= 0 || plate[1] <= 0) return null;
  return {
    mp4, webm, origin: clip.origin, size: clip.size, plate,
    maskUrl: clip.maskUrl || null,
    maskOrigin: pair(clip.maskOrigin) ? clip.maskOrigin : null,
    maskSize: pair(clip.maskSize) ? clip.maskSize : null,
    poster: clip.posterWebp || clip.poster || null,
    durationSec: finite(clip.durationSec) ? clip.durationSec : null
  };
}

// Percent box of a clip inside the plate box.
export function clipBox(clip) {
  return { left: pct(clip.origin[0], clip.plate[0]), top: pct(clip.origin[1], clip.plate[1]), width: pct(clip.size[0], clip.plate[0]), height: pct(clip.size[1], clip.plate[1]) };
}

// Mask geometry relative to the video box. The traced masks share the video rect, so the default is 100% 100%.
export function maskGeometry(clip) {
  const [w, h] = clip.size, [mw, mh] = clip.maskSize || clip.size;
  const [dx, dy] = clip.maskOrigin ? [clip.maskOrigin[0] - clip.origin[0], clip.maskOrigin[1] - clip.origin[1]] : [0, 0];
  const size = `${pct(mw, w)} ${pct(mh, h)}`;
  // A percentage position resolves against (box - mask), so a mask the same size as the box cannot be shifted.
  const posX = w === mw ? '0%' : pct(dx, w - mw), posY = h === mh ? '0%' : pct(dy, h - mh);
  return { size, position: `${posX} ${posY}` };
}

const isSafariUa = (ua) => /Safari\//.test(ua) && !/Chrome\/|Chromium\/|CriOS|Edg\/|EdgiOS|Android|OPR\//.test(ua);
const defaultUa = () => (typeof navigator === 'object' && navigator && navigator.userAgent) || '';
// Transient activation (a gesture in roughly the last five seconds), not the sticky "has ever been active" flag, which stays true for the whole page
// life after the first click. The renderer passes a real gesture tracker instead: hasUserActivation(sinceMs) = was there a gesture after sinceMs.
const defaultHasActivation = () => (typeof navigator === 'object' && navigator && navigator.userActivation ? navigator.userActivation.isActive : true);
const nowMs = () => (typeof performance === 'object' && performance && typeof performance.now === 'function' ? performance.now() : Date.now());

// Order the sources: Safari takes mp4 first; elsewhere webm leads only when it is a probable VP9 match.
export function orderSources(clip, probe, { userAgent = defaultUa(), preferWebm } = {}) {
  const can = (type) => { try { return typeof probe === 'function' ? probe(type) : 'maybe'; } catch { return ''; } };
  const list = [];
  const mp4Ok = clip.mp4 && can('video/mp4') !== '';
  const webmOk = clip.webm && can('video/webm; codecs="vp9"') === 'probably';
  const webmFirst = preferWebm === undefined ? !isSafariUa(userAgent) : !!preferWebm;
  if (webmFirst && webmOk) list.push(clip.webm);
  if (mp4Ok) list.push(clip.mp4);
  if (!webmFirst && webmOk) list.push(clip.webm);
  // Last resort: anything left, in case canPlayType under-reports.
  for (const url of [clip.mp4, clip.webm]) if (url && !list.includes(url)) list.push(url);
  return list;
}

export function createWorldPlayer({ host, worlds = {}, onStatus = () => {}, timers, createVideo, userAgent, preferWebm, hasUserActivation = defaultHasActivation, timing } = {}) {
  const T = { ...WORLD_PLAYER_TIMING, ...(timing || {}) };
  const clock = timers || { setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms), clearTimeout: (id) => globalThis.clearTimeout(id) };
  const clips = new Map();
  for (const [id, world] of Object.entries(worlds || {})) { const clip = normaliseClip(world && world.clip); if (clip) clips.set(id, clip); }
  const entries = new Map();
  let activation = 0, activeId = null, destroyed = false;

  const emit = (event) => { try { onStatus({ source: 'world-player', ...event }); } catch { /* a listener must not break playback */ } };
  const setStatus = (entry, status, extra) => { if (entry.status === status && !extra) return; entry.status = status; emit({ status, world: entry.id, ...(extra || {}) }); };
  const safe = (fn) => { try { return fn(); } catch { return undefined; } };
  const setTimer = (fn, ms) => clock.setTimeout(fn, ms);
  const clearTimer = (id) => { if (id) clock.clearTimeout(id); };

  function on(entry, type, handler) { entry.video.addEventListener(type, handler); entry.listeners.push([type, handler]); }

  function insert(video) {
    const poster = Array.from(host.children || []).find((child) => /^(PICTURE|IMG)$/i.test(child.tagName || ''));
    if (poster) host.insertBefore(video, poster.nextSibling || null);
    else host.appendChild(video);
  }

  function createEntry(id, clip) {
    const doc = host.ownerDocument || globalThis.document;
    const video = createVideo ? createVideo() : doc.createElement('video');
    const probe = typeof video.canPlayType === 'function' ? (type) => video.canPlayType(type) : null;
    const entry = {
      id, clip, video, sources: orderSources(clip, probe, { userAgent, preferWebm }), sourceIndex: 0, srcApplied: false,
      listeners: [], status: WORLD_PLAYER_STATUS.idle, wanted: false, shown: false, awaiting: false, playOk: false, frameSeen: false,
      attempt: 0, rvfc: 0, startTime: 0, pauseTimer: 0, stallTimer: 0, pending: null, alive: () => false, opts: {},
      failed: false, stalled: false, retries: 0, stallRef: 0, blockedAt: 0
    };
    video.muted = true; video.defaultMuted = true; video.loop = true; video.playsInline = true; video.autoplay = false; video.preload = 'none';
    for (const [name, value] of [['muted', ''], ['playsinline', ''], ['webkit-playsinline', ''], ['aria-hidden', 'true'], ['tabindex', '-1'], ['disablepictureinpicture', ''], ['disableremoteplayback', ''], ['data-world', id], ['class', 'studio-world-video']]) video.setAttribute(name, value);
    const box = clipBox(clip), s = video.style;
    Object.assign(s, { position: 'absolute', left: box.left, top: box.top, width: box.width, height: box.height, objectFit: 'fill', opacity: '0', pointerEvents: 'none', willChange: 'opacity', transition: `opacity ${T.fadeMs}ms ${T.easing}` });
    if (clip.maskUrl) {
      const mask = maskGeometry(clip), image = quote(clip.maskUrl);
      for (const prefix of ['mask', 'webkitMask']) {
        s[`${prefix}Image`] = image; s[`${prefix}Size`] = mask.size; s[`${prefix}Position`] = mask.position; s[`${prefix}Repeat`] = 'no-repeat';
      }
    }
    on(entry, 'error', () => { if (entry.video.error) onVideoError(entry, entry.sourceIndex); });
    on(entry, 'playing', () => progress(entry));
    on(entry, 'timeupdate', () => progress(entry));
    on(entry, 'canplay', () => recoverIfBuffered(entry));
    on(entry, 'waiting', () => maybeStall(entry));
    on(entry, 'stalled', () => maybeStall(entry));
    insert(video);
    entries.set(id, entry);
    return entry;
  }

  function applySource(entry) {
    const url = entry.sources[entry.sourceIndex];
    if (!url) return false;
    entry.video.preload = 'auto';
    entry.video.src = url;
    entry.srcApplied = true;
    return true;
  }

  function pausePlayback(entry) { safe(() => entry.video.pause()); }

  function cancelFrameWait(entry) {
    if (entry.rvfc && typeof entry.video.cancelVideoFrameCallback === 'function') safe(() => entry.video.cancelVideoFrameCallback(entry.rvfc));
    entry.rvfc = 0;
  }

  function armFrameWait(entry) {
    cancelFrameWait(entry);
    entry.frameSeen = false;
    entry.startTime = entry.video.currentTime || 0;
    if (typeof entry.video.requestVideoFrameCallback === 'function') {
      entry.rvfc = safe(() => entry.video.requestVideoFrameCallback(() => { entry.rvfc = 0; entry.frameSeen = true; tryReveal(entry); })) || 0;
    }
  }

  // Fallback for engines without requestVideoFrameCallback, and a second opinion where it is quiet.
  function progress(entry) {
    recoverIfBuffered(entry);
    if (!entry.awaiting || entry.frameSeen) return;
    const v = entry.video;
    if (!v.paused && v.readyState >= 2 && v.currentTime !== entry.startTime) { entry.frameSeen = true; tryReveal(entry); }
  }

  function tryReveal(entry) {
    if (!entry.awaiting || !entry.playOk || !entry.frameSeen) return;
    if (!entry.alive()) return;
    entry.awaiting = false;
    clearTimer(entry.stallTimer); entry.stallTimer = 0;
    clearTimer(entry.pauseTimer); entry.pauseTimer = 0;
    entry.stalled = false;
    entry.shown = true;
    entry.video.style.opacity = '1';
    setStatus(entry, WORLD_PLAYER_STATUS.playing);
    settle(entry, true);
  }

  function settle(entry, value) {
    const pending = entry.pending;
    if (!pending) return;
    entry.pending = null;
    pending.done(value);
  }

  function armStall(entry) {
    clearTimer(entry.stallTimer);
    entry.stallRef = entry.video.currentTime || 0;
    entry.stallTimer = setTimer(() => stallFired(entry), T.stallMs);
  }

  function stallFired(entry) {
    entry.stallTimer = 0;
    if (destroyed || !entry.wanted || entry.failed) return;
    const v = entry.video;
    if (entry.shown && !v.paused && v.readyState >= 3 && v.currentTime !== entry.stallRef) return;
    entry.stalled = true;
    setStatus(entry, WORLD_PLAYER_STATUS.stalled);
    if (entry.shown) { // do not leave a frozen frame over the poster
      entry.shown = false; entry.video.style.opacity = '0';
      entry.awaiting = true; entry.playOk = true; armFrameWait(entry);
    }
    // A slow start-up is a status, not a failure: the request stays open until the first frame, a release or abort, or a real error.
    // (Settling false here made the coordinator hold the world, so the frame that arrived a few seconds later could never reveal.)
  }

  function maybeStall(entry) {
    if (destroyed || !entry.wanted || entry.stallTimer || entry.video.readyState >= 3) return;
    if (entry.shown || entry.awaiting) armStall(entry);
  }

  // A mid-play stall timer is dropped once data flows again; the start-up timer ends only on reveal.
  function recoverIfBuffered(entry) {
    if (entry.stallTimer && entry.shown && entry.video.readyState >= 3) { clearTimer(entry.stallTimer); entry.stallTimer = 0; }
  }

  function playResolved(entry, attempt) {
    if (destroyed || attempt !== entry.attempt) return;
    if (!entry.wanted) { if (!entry.shown && !entry.pauseTimer) pausePlayback(entry); return; } // stale resolution never keeps a held world playing
    entry.playOk = true;
    progress(entry);
    tryReveal(entry);
  }

  function playFailed(entry, attempt, error) {
    if (destroyed || attempt !== entry.attempt) return;
    if (!entry.wanted || !entry.alive()) return; // superseded: stay silent
    const name = error && error.name;
    if (name === 'NotAllowedError') {
      entry.blockedAt = nowMs();
      entry.awaiting = false; cancelFrameWait(entry); clearTimer(entry.stallTimer); entry.stallTimer = 0;
      setStatus(entry, WORLD_PLAYER_STATUS.autoplayBlocked);
      settle(entry, false);
      return;
    }
    if (name === 'AbortError') return; // an interrupted request; a newer attempt or the error event decides
    sourceFailed(entry, entry.sourceIndex, name || 'play-rejected');
  }

  function onVideoError(entry, index) {
    if (destroyed || (!entry.wanted && !entry.shown)) return;
    const code = entry.video.error && entry.video.error.code;
    sourceFailed(entry, index, code ? `MEDIA_ERR_${code}` : 'error');
  }

  // Try the next source once; otherwise fail the world and leave the poster.
  function sourceFailed(entry, index, reason) {
    if (destroyed || index !== entry.sourceIndex || entry.failed) return;
    if (entry.sourceIndex + 1 < entry.sources.length && entry.wanted) {
      entry.sourceIndex += 1;
      applySource(entry);
      entry.playOk = false;
      if (entry.awaiting) armFrameWait(entry);
      startPlay(entry);
      return;
    }
    entry.failed = true; entry.awaiting = false;
    cancelFrameWait(entry); clearTimer(entry.stallTimer); entry.stallTimer = 0;
    if (entry.shown) { entry.shown = false; entry.video.style.opacity = '0'; }
    pausePlayback(entry);
    setStatus(entry, WORLD_PLAYER_STATUS.mediaError, { reason });
    settle(entry, false);
  }

  function startPlay(entry) {
    const attempt = ++entry.attempt;
    let result;
    try { result = entry.video.play(); } catch (error) { playFailed(entry, attempt, error); return; }
    if (result && typeof result.then === 'function') result.then(() => playResolved(entry, attempt), (error) => playFailed(entry, attempt, error));
    else playResolved(entry, attempt);
  }

  // Fade to the poster, then pause once the fade is done. A new request during the fade cancels the pause.
  function release(entry) {
    entry.wanted = false; entry.awaiting = false; entry.playOk = false; entry.stalled = false;
    settle(entry, false);
    cancelFrameWait(entry);
    clearTimer(entry.stallTimer); entry.stallTimer = 0;
    clearTimer(entry.pauseTimer); entry.pauseTimer = 0;
    if (!entry.srcApplied) { if (entry.status !== WORLD_PLAYER_STATUS.mediaError) entry.status = WORLD_PLAYER_STATUS.idle; return; }
    if (entry.shown) {
      entry.shown = false;
      entry.video.style.opacity = '0';
      entry.pauseTimer = setTimer(() => { entry.pauseTimer = 0; if (!entry.wanted && !destroyed) pausePlayback(entry); }, T.pauseAfterFadeMs);
    } else {
      entry.video.style.opacity = '0';
      pausePlayback(entry);
    }
    if (!entry.failed && entry.status !== WORLD_PLAYER_STATUS.idle) setStatus(entry, WORLD_PLAYER_STATUS.held);
  }

  function begin(entry, gen, opts) {
    const signal = opts.signal, isCurrent = opts.isCurrent;
    entry.opts = opts;
    entry.wanted = true;
    clearTimer(entry.pauseTimer); entry.pauseTimer = 0;
    settle(entry, false); // an older request for this same world is superseded
    const alive = () => {
      if (destroyed || gen !== activation || !entry.wanted) return false;
      if ((signal && signal.aborted) || (typeof isCurrent === 'function' && isCurrent() === false)) {
        if (gen === activation) { activation += 1; if (activeId === entry.id) activeId = null; release(entry); }
        return false;
      }
      return true;
    };
    entry.alive = alive;
    // Already visibly playing (hover repeated on the same world): nothing to redo.
    if (entry.shown && !entry.awaiting && !entry.video.paused) {
      if (signal && typeof signal.addEventListener === 'function') signal.addEventListener('abort', () => { alive(); }, { once: true });
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      let finished = false;
      const onAbort = () => { alive(); };
      const done = (value) => {
        if (finished) return; finished = true;
        if (signal && typeof signal.removeEventListener === 'function') signal.removeEventListener('abort', onAbort);
        resolve(value);
      };
      entry.pending = { done };
      if (signal && typeof signal.addEventListener === 'function') signal.addEventListener('abort', onAbort, { once: true });
      if (!entry.srcApplied && !applySource(entry)) { entry.failed = true; setStatus(entry, WORLD_PLAYER_STATUS.mediaError, { reason: 'no-source' }); settle(entry, false); return; }
      entry.awaiting = true; entry.playOk = false;
      setStatus(entry, WORLD_PLAYER_STATUS.loading);
      armFrameWait(entry);
      armStall(entry);
      startPlay(entry);
    });
  }

  function playOnly(id, opts) {
    try {
      if (destroyed) return Promise.resolve(false);
      const options = opts || {};
      const clip = clips.get(id);
      const gen = ++activation;
      activeId = clip ? id : null;
      for (const other of entries.values()) if (other.id !== id) release(other);
      if (!clip) { emit({ status: WORLD_PLAYER_STATUS.unavailable, world: id }); return Promise.resolve(false); }
      const entry = entries.get(id) || createEntry(id, clip);
      if (entry.failed) { entry.wanted = true; return Promise.resolve(false); }
      if (entry.status === WORLD_PLAYER_STATUS.autoplayBlocked && !safe(() => hasUserActivation(entry.blockedAt))) { entry.wanted = true; return Promise.resolve(false); } // never hammer play() without a new gesture
      return begin(entry, gen, options);
    } catch (error) {
      emit({ status: WORLD_PLAYER_STATUS.mediaError, world: id, reason: 'exception' });
      return Promise.resolve(false);
    }
  }

  // Start fetching a world's loop before it is wanted (the pointer is near it): the element is made and its source set, so the first frame is already decoded when the hover selects
  // it. Nothing plays and nothing shows. One world at a time and only on approach, never all four (the page downloads only what the visitor is about to see).
  function warm(id) {
    try {
      if (destroyed) return;
      const clip = clips.get(id);
      if (!clip) return;
      const entry = entries.get(id) || createEntry(id, clip);
      if (entry.failed || entry.srcApplied) return;
      applySource(entry);
    } catch { /* never throw into the page */ }
  }

  function hold(id) {
    try {
      const entry = entries.get(id);
      if (destroyed || !entry) return;
      if (activeId === id) { activation += 1; activeId = null; }
      release(entry);
    } catch { /* never throw into the page */ }
  }

  function holdAll() {
    try {
      if (destroyed) return;
      activation += 1; activeId = null;
      for (const entry of entries.values()) release(entry);
    } catch { /* never throw into the page */ }
  }

  // One retry after a media error or stall; blocked autoplay may retry on every user gesture.
  function retry(id = activeId) {
    try {
      const entry = id && entries.get(id);
      if (destroyed || !entry) return Promise.resolve(false);
      if (entry.failed) {
        if (entry.retries >= 1) return Promise.resolve(false);
        entry.retries += 1; entry.failed = false; entry.sourceIndex = 0; entry.srcApplied = false;
        entry.status = WORLD_PLAYER_STATUS.idle;
      }
      return playOnly(id, {});
    } catch { return Promise.resolve(false); }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true; activation += 1; activeId = null;
    for (const entry of entries.values()) {
      safe(() => { entry.wanted = false; entry.awaiting = false; settle(entry, false); });
      clearTimer(entry.pauseTimer); clearTimer(entry.stallTimer); entry.pauseTimer = entry.stallTimer = 0;
      cancelFrameWait(entry);
      for (const [type, handler] of entry.listeners) safe(() => entry.video.removeEventListener(type, handler));
      entry.listeners = [];
      safe(() => entry.video.pause());
      safe(() => { entry.video.removeAttribute('src'); entry.video.load(); });
      safe(() => { if (typeof entry.video.remove === 'function') entry.video.remove(); else if (entry.video.parentNode) entry.video.parentNode.removeChild(entry.video); });
    }
    entries.clear();
  }

  return {
    has: (id) => clips.has(id),
    poster: (id) => { const clip = clips.get(id); return clip && clip.poster ? clip.poster : (worlds && worlds[id] && worlds[id].poster) || null; },
    playOnly, warm, hold, holdAll, retry, destroy,
    status: (id) => { const entry = entries.get(id); return entry ? entry.status : (clips.has(id) ? WORLD_PLAYER_STATUS.idle : WORLD_PLAYER_STATUS.unavailable); },
    active: () => activeId,
    element: (id) => { const entry = entries.get(id); return entry ? entry.video : null; }
  };
}
