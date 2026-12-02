import { motionReadiness } from './motion-assets.js';

// The coordinator runs two independent lifecycles. The head follows the pointer through its own gaze channel and is only
// held or resumed here, from motionAllowed. The selected world's loop starts, stops and fails without ever waiting on the head.
// Adapters are supplied only after their assets are accepted:
//   head:   { hold(), resume(), destroy() }
//   worlds: { has(id), holdAll(), playOnly(id, { signal, isCurrent, activationToken }) -> Promise, destroy() }
// playOnly must check signal/isCurrent before revealing a decoded frame and may reject silently when superseded.
// Statuses: poster-not-ready, poster-fallback, static-policy, poster-only (nothing selected), waiting-for-assets (selected world has no
// loop), starting, playing, autoplay-blocked, media-error.
export function createMotionCoordinator({ assets, head = null, worlds = null, onStatus = () => {} }) {
  let generation = 0, run = null, headKey = null, worldKey = null, destroyed = false, blocked = false, last = null;
  let pending = Promise.resolve();
  // An adapter failure, sync or async, never reaches the page or the other lifecycle.
  function guard(call) {
    try { const result = call(); if (result && typeof result.then === 'function') result.then(undefined, () => {}); } catch { /* adapter failure is isolated */ }
  }
  function report(status, details = {}) { onStatus({ status, ...details }); }
  function stopWorlds() {
    run?.abort(); run = null; generation++;
    if (worlds) guard(() => worlds.holdAll());
  }

  function update(state, context) {
    if (destroyed) return Promise.resolve();
    last = [state, context];
    const { layout, compositionSha256 } = context;
    const readiness = motionReadiness(assets, { layout, compositionSha256, world: state.loopWorld || state.committedWorld });
    const posterOk = !!state.assetReady && !state.assetError;

    const headWanted = posterOk && !!state.motionAllowed && readiness.headReady;
    const nextHeadKey = JSON.stringify([assets.revision, layout, compositionSha256, headWanted]);
    if (nextHeadKey !== headKey) {
      headKey = nextHeadKey;
      if (head) guard(() => headWanted ? head.resume() : head.hold());
    }

    const nextWorldKey = JSON.stringify([assets.revision, layout, compositionSha256, state.committedWorld, state.loopWorld, state.activationToken, !!state.playbackAllowed, !!state.motionAllowed, posterOk, state.assetError || null, readiness.worldReady]);
    if (nextWorldKey === worldKey) return pending;
    worldKey = nextWorldKey; blocked = false;
    const world = state.loopWorld;
    const details = { world: world || state.committedWorld, grade: readiness.grade, headReady: readiness.headReady };
    // Supersede whatever was running; a stale completion can no longer reveal anything.
    if (!posterOk) {
      stopWorlds(); report(state.assetError ? 'poster-fallback' : 'poster-not-ready', details); return pending = Promise.resolve();
    }
    if (world && world !== state.committedWorld) {
      stopWorlds(); report('poster-fallback', { ...details, reason: 'inconsistent-committed-targets' }); return pending = Promise.resolve();
    }
    if (!state.motionAllowed) { stopWorlds(); report('static-policy', details); return pending = Promise.resolve(); }
    if (!state.playbackAllowed || !world) { stopWorlds(); report('poster-only', { ...details, reason: 'no-selection' }); return pending = Promise.resolve(); }
    if (!readiness.worldReady || !worlds || worlds.has?.(world) === false) {
      stopWorlds(); report('waiting-for-assets', { ...details, missing: readiness.missing }); return pending = Promise.resolve();
    }
    // playOnly itself holds every other world, so a hover from one loop to another does not flash the poster in between.
    run?.abort();
    const cancellation = new AbortController();
    run = cancellation;
    const mine = ++generation;
    const isCurrent = () => !destroyed && !cancellation.signal.aborted && generation === mine;
    report('starting', details);
    return pending = (async () => {
      try {
        await worlds.playOnly(world, { signal: cancellation.signal, isCurrent, activationToken: state.activationToken });
        if (isCurrent()) report('playing', details);
      } catch (error) {
        if (!isCurrent()) return;
        guard(() => worlds.holdAll());
        if (error?.name === 'NotAllowedError') { blocked = true; report('autoplay-blocked', details); }
        else report('media-error', { ...details, reason: error?.name || 'error' });
      }
    })();
  }

  return {
    update,
    // After autoplay-blocked, the next user gesture may try the current world once more.
    retry() {
      if (destroyed || !blocked || !last) return Promise.resolve();
      blocked = false; worldKey = null;
      return update(...last);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      run?.abort(); run = null; generation++;
      if (head) guard(() => head.destroy());
      if (worlds) guard(() => worlds.destroy());
    }
  };
}
