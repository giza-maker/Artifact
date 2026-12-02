// Pointer -> head pose mapping and a critically damped spring. Pure, no DOM.
//
// Conventions: points are plate pixels (1672x941 desktop plate), +yaw = she looks toward screen RIGHT,
// +pitch = she looks UP. Angles in degrees.
//
// Mapping (per axis, soft saturation): angle = limit * tanh(distance / S), where the distance is the
// pointer offset from the head pivot divided by `scale` and the limit is the envelope edge on that side.
//   S_X = 664 plate px: pointer at the far left art edge (834 px from the pivot) reaches tanh(1.256) = 85 percent.
//   S_Y = 483 plate px: pointer at the top art edge (607 px up) reaches 85 percent; straight below at the
//   bottom art edge (334 px) gives tanh(0.69) = 60 percent of the 6 degree look-down (300 px below: -3.3).
// The asymptote is the envelope itself (never exceeded), the slope at the pivot is limit / S.
// With the pivot (834.09, 606.59) the four proposed gaze targets in worlds/desktop/panels.json give:
//   microdrama (255,225) yaw -9.8 pitch +5.3    beta-baby (1295,300) yaw +8.4 pitch +4.5
//   anime (278,548) yaw -9.6 pitch +1.0         sitcom (1315,592) yaw +8.7 pitch +0.2
export const GAZE_LIMITS = Object.freeze({ yaw: Object.freeze([-14, 14]), pitch: Object.freeze([-6, 8]) });
export const GAZE_SATURATION = Object.freeze({ x: 664, y: 483 });
export const GAZE_PIVOT = Object.freeze([834.09, 606.59]);
export const GAZE_RESPONSE = 0.3;

const finite = Number.isFinite;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function readLimits(limits) {
  const l = limits || GAZE_LIMITS;
  const ok = (r, d) => (Array.isArray(r) && r.length === 2 && finite(r[0]) && finite(r[1]) && r[0] <= r[1] ? r : d);
  return { yaw: ok(l.yaw, GAZE_LIMITS.yaw), pitch: ok(l.pitch, GAZE_LIMITS.pitch) };
}

// scale = layout size relative to the reference plate (distances are divided by it); default 1.
export function gazeFromPoint(point, { pivot = GAZE_PIVOT, scale = 1, limits } = {}) {
  const none = { yaw: 0, pitch: 0 };
  if (!point || !pivot) return none;
  const px = Array.isArray(point) ? point[0] : point.x;
  const py = Array.isArray(point) ? point[1] : point.y;
  const cx = Array.isArray(pivot) ? pivot[0] : pivot.x;
  const cy = Array.isArray(pivot) ? pivot[1] : pivot.y;
  if (![px, py, cx, cy].every((v) => typeof v === 'number' && finite(v))) return none;
  const k = typeof scale === 'number' && finite(scale) && scale > 0 ? scale : 1;
  const L = readLimits(limits);
  const dx = (px - cx) / k;
  const dy = (cy - py) / k; // screen y grows downward; up is positive pitch
  const tx = Math.tanh(dx / GAZE_SATURATION.x);
  const ty = Math.tanh(dy / GAZE_SATURATION.y);
  const yaw = tx >= 0 ? tx * L.yaw[1] : -tx * L.yaw[0];
  const pitch = ty >= 0 ? ty * L.pitch[1] : -ty * L.pitch[0];
  return { yaw: clamp(yaw, L.yaw[0], L.yaw[1]) + 0, pitch: clamp(pitch, L.pitch[0], L.pitch[1]) + 0 };
}

// One axis of a critically damped spring, closed form, so a step of any size is exact for a fixed target.
// omega = 2 pi / response (SwiftUI-style response); the step response is within 1 percent after about
// 1.06 x response (0.32 s for 0.3 s) and never overshoots when started at rest.
function axis(lo, hi, omega) {
  let x = 0, v = 0, target = 0;
  const api = {
    get x() { return x; },
    get v() { return v; },
    get target() { return target; },
    setTarget(t) { if (finite(t)) target = clamp(t, lo, hi); },
    reset(p) { x = finite(p) ? clamp(p, lo, hi) : 0; v = 0; target = x; },
    freeze() { v = 0; target = x; },
    halt() { v = 0; },
    step(dt) {
      const c1 = x - target;
      const c2 = v + omega * c1;
      const e = Math.exp(-omega * dt);
      let nx = target + (c1 + c2 * dt) * e;
      let nv = (c2 - omega * (c1 + c2 * dt)) * e;
      if (nx < lo) { nx = lo; nv = 0; } else if (nx > hi) { nx = hi; nv = 0; }
      x = nx; v = nv;
    },
    settled(ex, ev) { return Math.abs(x - target) < ex && Math.abs(v) < ev; },
    snap() { x = target; v = 0; }
  };
  return api;
}

export function createGazeSpring({ response = GAZE_RESPONSE, limits } = {}) {
  const L = readLimits(limits);
  const r = finite(response) && response > 0 ? response : GAZE_RESPONSE;
  const omega = (2 * Math.PI) / r;
  const yaw = axis(L.yaw[0], L.yaw[1], omega);
  const pitch = axis(L.pitch[0], L.pitch[1], omega);
  const EPS_X = 0.004; // degrees
  const EPS_V = 0.02; // degrees per second
  const get = () => ({ yaw: yaw.x, pitch: pitch.x });
  return {
    response: r,
    // A non-finite component is ignored (the previous target of that axis stays).
    setTarget(y, p) { yaw.setTarget(y); pitch.setTarget(p); },
    getTarget() { return { yaw: yaw.target, pitch: pitch.target }; },
    step(dt) {
      if (typeof dt === 'number' && finite(dt) && dt > 0) {
        const d = Math.min(dt, 1);
        yaw.step(d); pitch.step(d);
        if (yaw.settled(EPS_X, EPS_V)) yaw.snap();
        if (pitch.settled(EPS_X, EPS_V)) pitch.snap();
      }
      return get();
    },
    get,
    velocity() { return { yaw: yaw.v, pitch: pitch.v }; },
    settled() { return yaw.settled(EPS_X, EPS_V) && pitch.settled(EPS_X, EPS_V); },
    // Freeze in place: zero velocity, target = current position (used by hold()).
    freeze() { yaw.freeze(); pitch.freeze(); },
    // Zero the velocity only; the target stays (a held head resumes toward it).
    halt() { yaw.halt(); pitch.halt(); },
    reset(y = 0, p = 0) { yaw.reset(y); pitch.reset(p); }
  };
}
