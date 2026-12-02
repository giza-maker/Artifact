// Pure decision logic between the controller's state and the head-video player. No DOM, no timers, no player calls: it only says
// which call the renderer should make next. Everything the renderer must remember between calls lives in `memory`, which this
// module returns fresh each time (never mutated), so the logic can be tested with plain objects.
//
//   input  { enabled, world, token, hasClip(world), motionAllowed, reducedMotion }
//   output { actions: [ { type: 'look', world, token } | { type: 'release' } | { type: 'hold' } | { type: 'resume' }
//                       | { type: 'settle' } | { type: 'static' } | { type: 'dispose' } ], memory }
//
// enabled      video head mode, desktop layout, poster loaded and not failed. When it turns false everything is disposed.
// world        the selected world (hover, click, keyboard, tap or scroll), or null. Not the pointer position.
// token        the controller's activation token: a new selection of any world is a new activation ("latest activation wins").
// hasClip      does this world have a head clip. A world without one means "go back to neutral" (release), never an error.
// motionAllowed false for user Pause, hidden document, offscreen hero (reduced motion is handled first and separately).
// static       reduced motion: no head video at all. The renderer tears the player down so the poster head is all there is.
// Held means "hold() was sent and resume() has not been". While held no look or release is sent: the wanted state is applied on resume. One exception:
// a selection that is released while held settles the head (a plain fade-out, no turn back) so nothing stays frozen half-turned.
export const HEAD_MODES = Object.freeze(['video', 'rig']);
export const HEAD_GLUE_IDLE = Object.freeze({ applied: 'idle', held: false, static: false });

// The head mode comes from the page address only: video unless the page was opened with ?head=rig.
export function headModeFromSearch(search) {
  try { return new URLSearchParams(String(search || '')).get('head') === 'rig' ? 'rig' : 'video'; } catch { return 'video'; }
}

const lookKey = (world, token) => 'look:' + world + ':' + token;

export function decideHeadVideo(memory, input) {
  const mem = { ...HEAD_GLUE_IDLE, ...(memory || {}) };
  const i = input || {};
  if (!i.enabled) return { actions: mem.applied === 'idle' && !mem.held && !mem.static ? [] : [{ type: 'dispose' }], memory: { ...HEAD_GLUE_IDLE } };
  if (i.reducedMotion) return { actions: mem.static ? [] : [{ type: 'static' }], memory: { ...HEAD_GLUE_IDLE, static: true } };
  const wanted = i.world && typeof i.hasClip === 'function' && i.hasClip(i.world) ? lookKey(i.world, i.token) : 'release';
  const next = { applied: mem.applied, held: mem.held, static: false };
  if (!i.motionAllowed) {
    // Paused (or hidden, or offscreen) and the selection is gone: no turn back plays while paused. A head that is still turned (or turning)
    // fades out to the poster head instead of staying frozen half-turned on an otherwise still poster. Any other wish waits for the resume.
    const settle = wanted === 'release' && /^look:/.test(mem.applied);
    const actions = [];
    if (!mem.held) { actions.push({ type: 'hold' }); next.held = true; }
    if (settle) { actions.push({ type: 'settle' }); next.applied = 'release'; }
    return { actions, memory: next };
  }
  const actions = [];
  if (mem.held) { actions.push({ type: 'resume' }); next.held = false; }
  if (wanted !== mem.applied && !(wanted === 'release' && mem.applied === 'idle')) {
    actions.push(wanted === 'release' ? { type: 'release' } : { type: 'look', world: i.world, token: i.token });
    next.applied = wanted;
  }
  return { actions, memory: next };
}
