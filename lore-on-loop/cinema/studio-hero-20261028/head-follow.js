// The head follows the pointer (27 Oct 2026, owner: "we need the head to fully follow the mouse, we have enough frames to create that effect").
// No clock of its own: the pointer position decides a POSE (0 = the poster head, 1 = held look at a world) and WHICH world's clip shows it, a critically damped spring
// smooths the pose, and the head-video player seeks the look clip to the frame of that pose (head-video.js scrub()). Pure logic here, no DOM, so it can be unit tested.
//
//   pose  = smoothstep of the pointer's SIDEWAYS distance from her head, between a dead zone and a reach: straight above or below her she stays neutral, far to a side she is
//           fully turned. (A turn is mostly yaw, and this makes the pose pass through neutral where the pointer crosses her vertical axis, so a left-to-right sweep needs no jump.)
//   world = on the pointer's side, the world whose direction from her head is closest to the pointer's direction (cosine), sticky for the world she already looks at.
//   over  = the world the pointer is ON (inside its hit region): she looks at it fully (pose 1). Between the worlds, and at partial
//           poses, the head clips are soft (they were generated turning fast, and the middle frames carry that motion blur): resting the pointer on a world used to leave her on one of
//           those (28 Oct 2026, owner: "the head isn't behaving right on the microdrama shot"), so on a world she gets the sharp, held look.
//   Switching: from neutral at once; between two worlds on the same side at once (the player dissolves one head into the other at the same pose); across sides she first
//   comes back to neutral (the spring), then turns to the new side.
import { WORLD_IDS } from './scene.js';

export const FOLLOW = Object.freeze({ dead: 70, reach: 470, response: 0.2, switchBelow: 0.03, stick: 0.04 });
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const smooth = (x) => x * x * (3 - 2 * x);

// The clips are re-timed so that frame k of N shows the pose E(k / (N - 1)), E = ease-in-out sine (head-clips/tools/retime_head_clip.py). This is its inverse.
export function frameOfPose(frames, pose) { return Math.round((frames - 1) * Math.acos(1 - 2 * clamp(pose, 0, 1)) / Math.PI); }

// [{ world, dx, dy, side }] direction from her head to each world's gaze target, plate px; side -1 left, +1 right.
export function worldDirections(scene) {
  const pivot = scene && scene.headPivot;
  if (!pivot || !Array.isArray(scene.gazeTargets)) return [];
  const [w, h] = scene.dimensions;
  return WORLD_IDS.map((world, i) => {
    const target = scene.gazeTargets[i];
    if (!target) return null;
    const dx = target[0] * w - pivot[0], dy = target[1] * h - pivot[1];
    return { world, dx, dy, len: Math.hypot(dx, dy) || 1, side: dx < 0 ? -1 : 1 };
  }).filter(Boolean);
}
export const sameSide = (scene, a, b) => { const d = worldDirections(scene); const da = d.find((x) => x.world === a), db = d.find((x) => x.world === b); return !!da && !!db && da.side === db.side; };

export function followTarget(plate, scene, current = null, over = null) {
  const pivot = scene && scene.headPivot;
  if (!pivot || !Array.isArray(plate) || !Number.isFinite(plate[0]) || !Number.isFinite(plate[1])) return { world: null, pose: 0 };
  const vx = plate[0] - pivot[0], vy = plate[1] - pivot[1];
  const dirs = worldDirections(scene);
  // On a world: she looks at it fully, whichever side of her head the pointer is on (a world's hit region can reach past her head's axis; the loop that plays and the dimming already say
  // that world is the one, so a head that looked at another world there contradicted them: independent review, 28 Oct 2026).
  if (over && dirs.some((d) => d.world === over)) return { world: over, pose: 1 };
  const pose = smooth(clamp((Math.abs(vx) - FOLLOW.dead) / (FOLLOW.reach - FOLLOW.dead), 0, 1));
  const currentDir = current ? dirs.find((d) => d.world === current) : null;
  const side = vx === 0 ? (currentDir ? currentDir.side : 1) : (vx < 0 ? -1 : 1);
  const len = Math.hypot(vx, vy) || 1;
  let best = null, bestScore = -Infinity;
  for (const d of dirs) {
    if (d.side !== side) continue;
    const score = (vx * d.dx + vy * d.dy) / (len * d.len) + (d.world === current ? FOLLOW.stick : 0);
    if (score > bestScore) { best = d.world; bestScore = score; }
  }
  return { world: best, pose };
}

// Critically damped spring, exact step (no overshoot, no instability for any dt).
export function springStep(x, v, target, omega, dt) {
  const delta = x - target, e = Math.exp(-omega * dt), k = v + omega * delta;
  return { x: target + (delta + k * dt) * e, v: (v - k * omega * dt) * e };
}

// The driver. apply(world, pose) is called after every step with the world whose head is shown and its smoothed pose.
//   pointer(plate | null, over)  pointer position in plate px (null when it left the stage), and the world it is on (inside its hit region) or null
//   select(world | null)   a pinned selection (click, tap, keyboard): she holds that world at pose 1 whatever the pointer does
//   aim(world | null)      the pointer is on a bar button of that world: she looks at it while it is there (hover), pinned selections win
//   enable(boolean)        false while paused, hidden, reduced motion or no clip: the head is told to rest (apply(null, 0)) and nothing runs
export function createHeadFollow({ scene, apply, schedule = (fn) => requestAnimationFrame(fn), cancel = (id) => cancelAnimationFrame(id), now = () => performance.now() }) {
  let plate = null, over = null, pinned = null, aimed = null, enabled = true, raf = 0, last = 0, pose = 0, vel = 0, shown = null, destroyed = false;
  const omega = 2 * Math.PI / FOLLOW.response;
  const getScene = () => (typeof scene === 'function' ? scene() : scene);
  const kick = () => { if (!raf && enabled && !destroyed) { last = now(); raf = schedule(tick); } };
  function tick() {
    raf = 0;
    if (!enabled || destroyed) return;
    const sc = getScene(), t = now();
    const dt = clamp((t - last) / 1000, 0.001, 0.05); last = t;
    const want = pinned ? { world: pinned, pose: 1 } : aimed ? { world: aimed, pose: 1 } : plate ? followTarget(plate, sc, shown, over) : { world: shown, pose: 0 };
    let target = want.pose;
    if (want.world && want.world !== shown) {
      if (!shown || pose <= FOLLOW.switchBelow || sameSide(sc, shown, want.world)) shown = want.world;
      else target = 0; // across sides: come back to neutral first
    }
    const next = springStep(pose, vel, target, omega, dt);
    pose = clamp(next.x, 0, 1); vel = next.v;
    // A spring only approaches its target: the last 0.4 percent of a return to neutral would rest on a clip frame that is not the poster head (and, a pose just outside the dead zone, so would the pointer).
    if (target === 0 && pose < 0.004 && Math.abs(vel) < 0.05) { pose = 0; vel = 0; }
    if (shown) apply(shown, pose);
    const moving = Math.abs(pose - target) > 0.0015 || Math.abs(vel) > 0.01 || (want.world && want.world !== shown);
    if (moving) raf = schedule(tick); // otherwise it sleeps until the next pointer sample
  }
  return {
    pointer(point, onWorld = null) { plate = Array.isArray(point) ? point : null; over = plate && onWorld ? onWorld : null; kick(); },
    select(world) { pinned = world || null; kick(); },
    // The pointer is on a control that stands for a world (a bar button): she looks at that world while it is, whatever the pointer's position says; null lets the pointer lead again.
    aim(world) { const next = world || null; if (next !== aimed) { aimed = next; kick(); } },
    enable(on) {
      const was = enabled; enabled = !!on;
      if (!enabled) { if (raf) { cancel(raf); raf = 0; } pose = 0; vel = 0; shown = null; if (was) apply(null, 0); } else if (!was) kick();
    },
    get pose() { return pose; },
    get world() { return shown; },
    destroy() { destroyed = true; if (raf) cancel(raf); raf = 0; }
  };
}
