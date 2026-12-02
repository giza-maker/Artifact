import { WORLD_IDS, TIMING, worldAt } from './scene.js';

// Selection model: hovering a world for TIMING.dwell selects it (plays its loop, dims the others). Click, tap and Enter/Space
// also select and additionally PIN it. A pinned selection ignores hover. An unpinned hover selection is released TIMING.releaseGrace
// after the pointer is no longer over a world: off the stage, or on any part of the stage that is not a world (desk, chair, creator,
// copy, call to action, letterbox, stage background). Gaze samples never render and never touch the selection.
//
// "Not over a world" is one condition (pointerIdle) with two ways in: idle() when the pointer leaves the stage, away() when it is on
// the stage over nothing selectable. Both arm the same release timer. Arming never restarts a timer that is already running, so
// continued movement over non-world areas does not postpone the release. Only a world (candidate/hover over a world, or a
// selection) cancels it; a gaze sample or entering the stage over a non-world part does not.
const PINNING_SOURCES = ['pointer-click', 'tap', 'keyboard'];

export function createController({ render, onGaze = () => {}, reducedMotion = false, userPaused = false, initialPlaybackRequested = false, schedule = setTimeout, cancel = clearTimeout, dwell = TIMING.dwell }) {
  const state = {
    activeWorld: WORLD_IDS[0], committedWorld: WORLD_IDS[0], attentionWorld: WORLD_IDS[0], attentionPoint: null, attentionInputSource: 'initial',
    gazeMode: 'neutral', playbackRequested: initialPlaybackRequested, commitRevision: 0, candidateWorld: null, inputSource: 'initial',
    selectionSource: initialPlaybackRequested ? 'initial' : null, pinned: false, pointerIdle: false,
    userPaused, reducedMotion, documentVisible: true, heroVisible: true, explicitOverride: null, assetReady: false, assetError: null
  };
  let dwellTimer = null, graceTimer = null, destroyed = false;
  const motionAllowed = () => !state.userPaused && !state.reducedMotion && state.documentVisible && state.heroVisible;
  const snapshot = () => {
    const allowed = motionAllowed(), selectedWorld = state.playbackRequested ? state.committedWorld : null;
    return {
      ...state, selectedWorld, gazeWorld: state.attentionWorld, gazePoint: state.attentionPoint, lightWorld: state.committedWorld, loopWorld: selectedWorld,
      activationToken: state.commitRevision, motionAllowed: allowed, playbackAllowed: allowed && state.playbackRequested
    };
  };
  const emit = () => { if (!destroyed) render(snapshot()); };
  const clear = () => { if (dwellTimer !== null) cancel(dwellTimer); dwellTimer = null; state.candidateWorld = null; };
  const disarm = () => { if (graceTimer !== null) cancel(graceTimer); graceTimer = null; };
  // Only an unpinned selection that hover made, with no keyboard or tap focus, is released when the pointer is not over a world.
  const releasable = () => state.playbackRequested && state.selectionSource === 'hover' && !state.pinned && state.explicitOverride === null;
  const arm = () => {
    if (graceTimer !== null || destroyed || !state.pointerIdle || !releasable()) return;
    graceTimer = schedule(() => { graceTimer = null; if (!destroyed && state.pointerIdle && releasable()) release(); }, TIMING.releaseGrace);
  };
  // The pointer is over a world (or a selection was just made): cancel any pending release.
  const overWorld = () => { state.pointerIdle = false; disarm(); };
  const gaze = sample => { if (!destroyed) onGaze(sample); };
  function select(world, source, override = null) {
    if (destroyed || !WORLD_IDS.includes(world)) return;
    clear(); overWorld();
    const again = state.playbackRequested && state.committedWorld === world;
    state.activeWorld = state.committedWorld = state.attentionWorld = world;
    state.inputSource = state.attentionInputSource = source; state.explicitOverride = override;
    state.pinned = override !== null || PINNING_SOURCES.includes(source);
    // Re-selecting the world that is already playing pins it but does not restart its loop.
    if (!again) { state.playbackRequested = true; state.commitRevision++; state.selectionSource = source; }
    else if (state.pinned) state.selectionSource = source;
    if (source === 'tap' || source === 'keyboard' || source === 'scroll') gaze({ kind: 'world', world, source });
    emit();
  }
  function attend(world, source, override = null) {
    if (destroyed || !WORLD_IDS.includes(world)) return;
    clear(); state.attentionWorld = world; state.attentionInputSource = source; state.explicitOverride = override;
    if (source === 'keyboard' || source === 'tap' || source === 'scroll') gaze({ kind: 'world', world, source });
    emit();
  }
  function release() {
    if (destroyed) return;
    clear(); disarm();
    if (!state.playbackRequested && !state.pinned) return;
    state.playbackRequested = false; state.pinned = false; state.selectionSource = null; state.explicitOverride = null; state.inputSource = 'release';
    emit();
  }
  // The pointer is on the stage over nothing selectable: a pending dwell is dropped and the release grace starts (once).
  function away() {
    if (destroyed) return;
    clear(); state.pointerIdle = true;
    arm();
  }
  // Drops a pending dwell only. Kept for callers that must not touch the release timer (page hide).
  const leave = () => clear();
  function candidate(world) {
    if (destroyed) return;
    if (!WORLD_IDS.includes(world)) { away(); return; }
    overWorld();
    if (state.explicitOverride === 'keyboard' || state.pinned || !state.assetReady || (state.playbackRequested && world === state.committedWorld)) { clear(); return; }
    if (state.candidateWorld === world) return;
    clear(); state.candidateWorld = world;
    dwellTimer = schedule(() => { dwellTimer = null; select(world, 'hover'); }, dwell);
  }
  emit();
  return {
    getState: snapshot,
    select,
    attend,
    candidate,
    release,
    // Gaze sample in normalised artboard coordinates. Cheap: no render. Ignored while motion is not allowed. It says nothing about
    // whether the pointer is over a world, so it never touches the release timer.
    point(point) {
      if (destroyed) return false;
      if (!motionAllowed() || !Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return false;
      state.attentionPoint = point; state.gazeMode = 'pointer';
      gaze({ kind: 'point', point, source: 'pointer' });
      return true;
    },
    // Hit test a normalised point with hysteresis and feed the dwell. Over a world: cancel any release. Over nothing: away().
    hover(point, scene) {
      if (destroyed) return null;
      const world = worldAt(point, scene, { current: state.candidateWorld ?? (state.playbackRequested ? state.committedWorld : null) });
      if (world) candidate(world); else away();
      return world;
    },
    // The pointer is back on the stage. Nothing to do: a world cancels the release, a non-world part does not.
    enter() {},
    away,
    leave,
    // The pointer left the stage: the head eases to neutral and an unpinned hover selection is released after the grace.
    idle() {
      if (destroyed) return;
      clear(); state.pointerIdle = true; state.gazeMode = 'neutral'; state.attentionPoint = null;
      gaze({ kind: 'neutral', source: 'idle' });
      arm();
    },
    patch(values) {
      if (destroyed) return;
      Object.assign(state, values);
      if (!state.heroVisible || !state.documentVisible) clear();
      emit(); arm();
    },
    destroy() { if (destroyed) return; clear(); disarm(); destroyed = true; }
  };
}
