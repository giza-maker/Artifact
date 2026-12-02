import { DESKTOP_SCENE_DATA } from './worlds/desktop/scene-data.generated.js';

export const WORLD_IDS = ['microdrama', 'beta-baby', 'anime', 'sitcom'];
// dwell: hover time before a world is selected. releaseGrace: time after the pointer leaves the stage before an unpinned hover selection is released.
// hysteresisPx: plate pixels around the current world's border inside which the current world is kept. hysteresis is the legacy normalised value.
// THE SHARED CHOREOGRAPHY (27 Oct 2026): one turn duration and one symmetric ease-in-out for everything that moves when a world is selected or released: the head turn
// (every head package is re-timed to it: 60 fps, 33 frames, pose = easeInOutSine), the world loop fade, the dim ramp. They start together (the select, the release) and
// arrive together. light is the dim ramp duration (= turn). hopReturnRate is how much faster the old head turns back when the selection moves straight to another world:
// the new world lights at once, so she comes back through neutral at this rate before she turns to it.
// FOLLOW MODE (the default since 27 Oct 2026; the head follows the pointer on a spring, nothing is a clip that has to be turned on a clock): the loop and the dims no longer have a head
// turn to match, so they answer the pointer at once (28 Oct 2026, owner: "there's a delay when videos get played"). followDwell is the hover time before a world is selected (it only
// has to ignore a pointer that is merely crossing the world), followFade the loop fade and the dim ramp, which stay equal to each other, followEase an ease-out so the first frames
// already show something.
export const TIMING = { dwell: 120, releaseGrace: 600, turn: 550, light: 550, ease: 'cubic-bezier(0.445, 0.05, 0.55, 0.95)', followDwell: 40, followFade: 280, followEase: 'cubic-bezier(0.2, 0.7, 0.3, 1)', hopReturnRate: 2, hysteresis: .018, hysteresisPx: 14, scrollHysteresis: .035, meaningfulScroll: 56 };
// Desktop regions, gaze targets and head pivot are generated from worlds/desktop/panels.json by worlds/tools/export_scene.mjs.
// All bounds use source-normalized coordinates; projection is already baked into the references.
export const SCENES = {
  desktop: {
    dimensions: DESKTOP_SCENE_DATA.dimensions, copySafeZone: [ .29, .17, .27, .34 ], creatorBounds: [.36, .55, .28, .45],
    regions: DESKTOP_SCENE_DATA.regions, gazeTargets: DESKTOP_SCENE_DATA.gazeTargets,
    headPivot: DESKTOP_SCENE_DATA.headPivot,
    geometryStatus: 'MEASURED by ridge tracing (worlds/desktop/panels.json): ribbon edges about +-3 px, soft fade and seam edges +-8..15 px; gaze targets are a proposed reading of the art; NOT owner-approved production calibration'
  },
  portrait: {
    // Hand traces against the supplied portrait composite. These are PROVISIONAL, not approved production masks. No head rig exists for portrait.
    dimensions: [941, 1672], copySafeZone: null, creatorBounds: [.23,.65,.49,.35],
    regions: [
      [[0,0],[.50,.11],[.48,.34],[.32,.37],[0,.27]],
      [[.56,.09],[1,.02],[1,.39],[.55,.33],[.49,.25]],
      [[0,.32],[.31,.37],[.43,.52],[.53,.63],[.26,.68],[0,.61]],
      [[.75,.52],[1,.46],[1,.76],[.66,.77],[.59,.65]]
    ], gazeTargets: [[.18,.19],[.79,.23],[.20,.48],[.81,.62]],
    headPivot: null,
    geometryStatus: 'PROVISIONAL; flattened-reference hit regions and gaze targets are not accepted production calibration'
  }
};
export function fitTransform(width, height, scene) {
  const scale = Math.min(width / scene.dimensions[0], height / scene.dimensions[1]);
  return { scale, x: (width - scene.dimensions[0] * scale) / 2, y: (height - scene.dimensions[1] * scale) / 2, width: scene.dimensions[0] * scale, height: scene.dimensions[1] * scale };
}
export function inside([x, y], polygon) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) hit = !hit;
  }
  return hit;
}
const finite = point => Array.isArray(point) && point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]);
// Viewport (client) point to plate pixels through the inverse of the contain fit. box = { left, top, width, height } of the art element.
// The result may lie outside the plate (letterbox, copy, nav); null for a bad point or an empty box.
export function plateFromViewportPoint(point, box, scene) {
  if (!finite(point) || !box || !(box.width > 0) || !(box.height > 0)) return null;
  const fit = fitTransform(box.width, box.height, scene);
  return [(point[0] - box.left - fit.x) / fit.scale, (point[1] - box.top - fit.y) / fit.scale];
}
export const normalizedFromPlate = (point, scene) => [point[0] / scene.dimensions[0], point[1] / scene.dimensions[1]];
export const plateFromNormalized = (point, scene) => [point[0] * scene.dimensions[0], point[1] * scene.dimensions[1]];
// Distance in plate pixels from a normalised point to the border of a normalised polygon.
export function distanceToPolygon(point, polygon, scene) {
  const [w, h] = scene.dimensions, px = point[0] * w, py = point[1] * h;
  let best = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const ax = polygon[j][0] * w, ay = polygon[j][1] * h, bx = polygon[i][0] * w, by = polygon[i][1] * h;
    const dx = bx - ax, dy = by - ay, length2 = dx * dx + dy * dy;
    const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length2));
    best = Math.min(best, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)));
  }
  return best;
}
// Which world is under a normalised point, or null. With `current`, that world is kept while the point is inside it
// or within `margin` plate px of its border, so a pointer jittering on a shared border never flaps.
export function worldAt(point, scene, { current = null, margin = TIMING.hysteresisPx } = {}) {
  if (!finite(point)) return null;
  const currentIndex = current === null ? -1 : WORLD_IDS.indexOf(current);
  if (currentIndex >= 0) {
    const region = scene.regions[currentIndex];
    if (inside(point, region) || distanceToPolygon(point, region, scene) <= margin) return current;
  }
  const hit = scene.regions.findIndex(region => inside(point, region));
  return hit < 0 ? null : WORLD_IDS[hit];
}
