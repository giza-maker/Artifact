// Head-video director: the orchestration between the page's selection state and the head-video player, with no DOM of its own so every race
// guard in it can be unit tested (head-video-director.test.mjs). renderer.js only supplies the pieces that touch the page:
//   createPlayer(callbacks)  builds the real player (head-video.js); callbacks = { onStatus, onState }
//   checkMask(world)         resolves true when the world's CSS mask image loads (never rejects); a CSS mask that fails to load would show the
//                            patch as an unmasked rectangle, so no mask means no look
//   hasClip(world)           does this world have a head clip
//   onChange({ status, videoState, holding })   called after anything changed that the page shows in data attributes
//
// What it guarantees:
//   - the player is created lazily, on the first look that passes the mask check, never before;
//   - latest activation wins: every look, release, settle, dispose and static call bumps a token, so a mask check that finishes late for
//     an activation that is no longer current does nothing (it neither creates the player nor looks);
//   - a player created while paused is held at once (hold-on-create), so nothing plays until the resume;
//   - a mask that failed to load is not remembered forever: the next look retries it (bounded: see MASK_RETRY), a success is cached;
//   - a blocked autoplay gets one more try on the next real gesture (retryBlocked);
//   - reduced motion tears the player down (no head video at all); turning it off again looks fresh.
import { decideHeadVideo, HEAD_GLUE_IDLE } from './head-video-glue.js';

// After the first failed check the next look retries at once, after the second one only 1.5 s later, after the third the world is given up for
// the rest of the page life (a missing mask is a deployment fault, not something to hammer).
export const MASK_RETRY = Object.freeze({ max: 3, backoffMs: Object.freeze([0, 1500]) });

export function createHeadVideoDirector({ createPlayer, checkMask, hasClip, onChange = () => {}, now = () => Date.now(), maskRetry = MASK_RETRY }) {
  const abort = new AbortController();
  let player = null, glue = { ...HEAD_GLUE_IDLE }, token = 0, blocked = false, destroyed = false, lastInput = null, status = 'idle', statusWorld = null, followWant = null, followSeq = 0, lastFollowState = '';
  const masks = new Map(), pending = new Map();

  const videoState = () => {
    if (!player) return 'none';
    const following = typeof player.following === 'function' ? player.following() : null;
    return following ? 'following:' + following : player.state() + ':' + (player.current() || '-');
  };
  function changed() { try { onChange({ status, videoState: videoState(), holding: !!(player && player.holding()) }); } catch { /* the page's listener must not break the director */ } }
  function setStatus(value) { status = value; changed(); }

  // One mask check per world at a time. A success is cached for good; a failure schedules a bounded retry.
  function gate(world) {
    const known = masks.get(world);
    if (known && known.ok) return Promise.resolve(true);
    if (known && (known.fails >= maskRetry.max || now() < known.retryAt)) return Promise.resolve(false);
    if (pending.has(world)) return pending.get(world);
    let answer; try { answer = checkMask(world); } catch { answer = false; }
    const run = Promise.resolve(answer).then((ok) => !!ok, () => false).then((ok) => {
      pending.delete(world);
      if (ok) masks.set(world, { ok: true });
      else {
        const fails = ((known && known.fails) || 0) + 1;
        const wait = maskRetry.backoffMs[Math.min(fails - 1, maskRetry.backoffMs.length - 1)] || 0;
        masks.set(world, { ok: false, fails, retryAt: now() + wait });
      }
      return ok;
    });
    pending.set(world, run);
    return run;
  }

  function ensurePlayer() {
    if (player || destroyed) return player;
    player = createPlayer({
      onStatus(event) {
        if (event.status === 'head-video-blocked') blocked = true;
        status = event.status + (event.reason ? ':' + event.reason : ''); statusWorld = event.world || null;
        changed();
      },
      onState: changed
    });
    if (glue.held) player.hold(); // paused while the mask was loading: it stays paused
    return player;
  }
  function drop() {
    token += 1; blocked = false;
    if (player) { player.destroy(); player = null; }
    status = 'idle'; statusWorld = null;
    changed();
  }

  // input = { enabled, world, token, motionAllowed, reducedMotion }: what the page wants right now (see head-video-glue.js).
  function apply(input) {
    if (destroyed) return;
    lastInput = input;
    const result = decideHeadVideo(glue, { ...input, hasClip });
    glue = result.memory;
    for (const action of result.actions) {
      if (action.type === 'dispose' || action.type === 'static') drop();
      else if (action.type === 'hold') { if (player) player.hold(); }
      else if (action.type === 'resume') { if (player) player.resume(); }
      else if (action.type === 'settle') { token += 1; if (player) void Promise.resolve(player.settle()).then(changed); }
      else if (action.type === 'release') { token += 1; if (player) void player.release({ signal: abort.signal }).then(changed); }
      else if (action.type === 'look') {
        token += 1; const mine = token;
        void gate(action.world).then((maskOk) => {
          if (destroyed || token !== mine) return;
          if (!maskOk) { setStatus('head-video-error:mask'); return; }
          const live = ensurePlayer(); if (!live) return;
          void live.lookAt(action.world, { signal: abort.signal, isCurrent: () => !destroyed && token === mine }).then((ok) => {
            // A transient status (blocked, stalled) belongs to the attempt that has just succeeded; a failed back clip is still true and stays,
            // but only while it is about the world that is on screen: the status is one line for the whole page, so a back clip that failed for
            // another world must not outlive a successful look at this one.
            if (ok && token === mine && /^head-video-/.test(status) && (!/:back:/.test(status) || (statusWorld && statusWorld !== action.world))) { status = 'idle'; statusWorld = null; }
            changed();
          });
          changed();
        });
      }
    }
    changed();
  }

  return {
    apply,
    // The head follows a continuous pose (head-follow.js) through player.scrub(): the same mask check and the same lazily created player as a look. world null, or a world
    // without a clip, rests the head. Called once per frame while she moves, so the page's data attributes are only rewritten when the state string changes.
    follow(world, pose) {
      if (destroyed) return;
      const seq = ++followSeq; // only the latest call is applied when a mask check ends
      followWant = world ? { world, pose } : null;
      const settled = () => { const now = videoState(); if (now !== lastFollowState) { lastFollowState = now; changed(); } };
      if (!world || !hasClip(world)) { if (player) { player.scrubRest(); settled(); } return; }
      const known = masks.get(world);
      if (known && known.ok) { const live = ensurePlayer(); if (live) live.scrub(world, pose); settled(); return; }
      void gate(world).then((maskOk) => {
        if (destroyed || seq !== followSeq || !followWant) return;
        if (!maskOk) { if (player) player.scrubRest(); setStatus('head-video-error:mask'); return; } // a head of another world that is still on screen must not stay frozen
        const live = ensurePlayer(); if (live) live.scrub(world, followWant.pose);
        settled();
      });
    },
    // A blocked head video gets one more try on the next real gesture.
    retryBlocked() {
      if (destroyed || !blocked || !lastInput) return;
      blocked = false; glue = { ...glue, applied: 'idle' };
      apply(lastInput);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true; token += 1; abort.abort();
      if (player) { player.destroy(); player = null; }
      glue = { ...HEAD_GLUE_IDLE }; blocked = false; status = 'idle'; statusWorld = null;
      changed();
    },
    get player() { return player; },
    get glue() { return glue; },
    get status() { return status; },
    get token() { return token; }
  };
}
