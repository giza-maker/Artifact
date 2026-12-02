// WebGL1 head rig: the plate patch, a hair texture that slides under a held silhouette, and the hand,
// drawn into one canvas that sits over the poster at rig.rect. The field is rig.json fieldSpec exactly.
// Nothing here throws into the page: every failure reports onStatus({status:"head-unavailable", reason}) and returns null.
import { GAZE_LIMITS, createGazeSpring } from './gaze.js';

// Pinned to rig.json fieldSpec.glsl by head-rig.test.mjs (headOffset and ss, verbatim).
export const FIELD_GLSL = 'float ss(float e0,float e1,float t){float s=clamp((t-e0)/(e1-e0),0.,1.);return s*s*(3.-2.*s);}\nvec2 headOffset(vec2 p,float core01,float yawDeg,float pitchDeg){\n  float sy=sin(radians(yawDeg)),sp=sin(radians(pitchDeg));\n  vec2 u=(p-u_skullC)/u_skullR; float ps=pow(max(0.,1.-dot(u,u)),u_skullP);\n  vec2 ub=(p-u_bunC)/u_bunR;   float pb=pow(max(0.,1.-dot(ub,ub)),u_bunP);\n  float w=(1.-ss(u_topY,u_baseY,p.y))*ss(u_coreLo,u_coreHi,core01);\n  vec2 R=u_gain*u_skullR;\n  return vec2(R.x*(ps+u_bunExtra.x*pb)*sy*w, -R.y*(ps+u_bunExtra.y*pb)*sp*w);\n}';

// v_p = position in rect pixels (330x330) of the centre of every canvas pixel. The canvas is snapped to the
// device-pixel grid at device offset u_origin from the poster origin, so v_p = (origin + pixel) / scale - rect origin.
export const VERTEX_SRC = [
  'attribute vec2 a_pos;',
  'uniform vec2 u_rectOrigin; uniform vec2 u_origin; uniform vec2 u_canvas; uniform vec2 u_scale;',
  'varying vec2 v_p;',
  'void main(){',
  '  vec2 t=vec2(a_pos.x*0.5+0.5,0.5-a_pos.y*0.5);',
  '  v_p=(u_origin+t*u_canvas)/u_scale-u_rectOrigin;',
  '  gl_Position=vec4(a_pos,0.,1.);',
  '}'
].join('\n');

export const FRAGMENT_SRC = [
  '#ifdef GL_FRAGMENT_PRECISION_HIGH',
  'precision highp float;',
  '#else',
  'precision mediump float;',
  '#endif',
  'varying vec2 v_p;',
  'uniform sampler2D u_plate; uniform sampler2D u_headC; uniform sampler2D u_headA; uniform sampler2D u_core; uniform sampler2D u_hand; uniform sampler2D u_mask;',
  'uniform vec2 u_rectSize; uniform vec2 u_headOrigin; uniform vec2 u_headSize; uniform vec2 u_handOrigin; uniform vec2 u_handSize;',
  'uniform vec4 u_alphaSel; uniform float u_yaw; uniform float u_pitch; uniform float u_useMask;',
  'uniform vec2 u_skullC; uniform vec2 u_skullR; uniform float u_skullP; uniform vec2 u_bunC; uniform float u_bunR; uniform float u_bunP;',
  'uniform float u_topY; uniform float u_baseY; uniform float u_coreLo; uniform float u_coreHi; uniform vec2 u_gain; uniform vec2 u_bunExtra;',
  FIELD_GLSL,
  'float inside(vec2 q, vec2 size){ return step(0.,q.x)*step(0.,q.y)*(1.-step(size.x,q.x))*(1.-step(size.y,q.y)); }',
  'void main(){',
  '  vec3 plate=texture2D(u_plate,v_p/u_rectSize).rgb;',
  '  vec2 ph=v_p-u_headOrigin;',
  '  float core01=texture2D(u_core,ph/u_headSize).r;',
  '  vec2 off=headOffset(ph,core01,u_yaw,u_pitch);',
  '  vec3 F=texture2D(u_headC,(ph+off)/u_headSize).rgb;',
  '  float A=dot(texture2D(u_headA,ph/u_headSize),u_alphaSel)*inside(ph,u_headSize);',
  '  vec3 stack=F*A+plate*(1.-A);',
  '  vec2 pg=v_p-u_handOrigin;',
  '  vec4 hand=texture2D(u_hand,pg/u_handSize);',
  '  float Ah=hand.a*inside(pg,u_handSize);',
  '  stack=hand.rgb*Ah+stack*(1.-Ah);',
  '  float M=mix(1.,texture2D(u_mask,v_p/u_rectSize).r,u_useMask);',
  '  gl_FragColor=vec4(stack*M,M);',
  '}'
].join('\n');

const UNIFORMS = ['u_rectOrigin', 'u_origin', 'u_canvas', 'u_scale', 'u_plate', 'u_headC', 'u_headA', 'u_core', 'u_hand', 'u_mask', 'u_rectSize', 'u_headOrigin', 'u_headSize', 'u_handOrigin', 'u_handSize',
  'u_alphaSel', 'u_yaw', 'u_pitch', 'u_useMask', 'u_skullC', 'u_skullR', 'u_skullP', 'u_bunC', 'u_bunR', 'u_bunP', 'u_topY', 'u_baseY', 'u_coreLo', 'u_coreHi', 'u_gain', 'u_bunExtra'];

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const finite = Number.isFinite;

async function loadBitmap(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + url);
  const blob = await res.blob();
  // premultiplyAlpha none keeps the colour under zero alpha (the head is sampled outside its own alpha)
  return createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' });
}

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error('shader: ' + log);
  }
  return sh;
}

export async function createHeadRig({ host, rigUrl, baseUrl, layout = 'desktop', onStatus = () => {}, maskFile = 'patch-mask.webp', forceSplit = false, limits, insertBefore = null } = {}) {
  const report = (o) => { try { onStatus(o); } catch { /* a status listener must never break the rig */ } };
  const fail = (reason) => { report({ status: 'head-unavailable', reason: String(reason && reason.message ? reason.message : reason) }); return null; };
  let destroyed = false;
  let cleanup = () => {};
  try {
    if (typeof document === 'undefined' || !host || typeof host.appendChild !== 'function') return fail('no-host');
    if (layout !== 'desktop') return fail('no-rig-for-layout:' + layout);
    // Relative urls resolve against this module (the prototype folder), like motion-assets paths.
    const base = new URL(baseUrl || 'rig/desktop/', import.meta.url).href;
    const rigHref = new URL(rigUrl || 'rig/desktop/rig.json', import.meta.url).href;
    const rigRes = await fetch(rigHref);
    if (!rigRes.ok) return fail('rig.json HTTP ' + rigRes.status);
    const rigJson = await rigRes.json();
    const fs = rigJson.fieldSpec;
    if (!fs || !fs.params || !rigJson.rect || !rigJson.headLayer || !rigJson.handLayer || !rigJson.plate) return fail('rig.json incomplete');
    if ((fs.params.alphaMode || 'dst') !== 'dst') return fail('alphaMode ' + fs.params.alphaMode + ' unsupported');
    const plateCanvas = rigJson.source.canvas; // [1672, 941]
    const rect = rigJson.rect;
    const lim = limits || { yaw: GAZE_LIMITS.yaw, pitch: GAZE_LIMITS.pitch };
    const file = (name) => new URL(name, base).href;

    const canvas = document.createElement('canvas');
    const attrs = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false };
    let gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
    if (!gl) return fail('webgl-unavailable');
    let renderer = '';
    try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); if (ext) renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)); } catch { /* optional */ }

    // Decode everything first so nothing half-built is ever shown.
    const sources = {};
    const loads = {
      plate: loadBitmap(file(rigJson.plate.file)),
      hand: loadBitmap(file(rigJson.handLayer.file)),
      core: loadBitmap(file(rigJson.headLayer.coreMap)),
      mask: loadBitmap(file(maskFile))
    };
    loads.head = forceSplit ? null : loadBitmap(file(rigJson.headLayer.file));
    await Promise.all(Object.entries(loads).map(async ([k, p]) => { if (p) sources[k] = await p; }));

    const res = { prog: null, buf: null, tex: {}, u: {} };
    const makeTex = (bmp, filter) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const readTexture = (tex, w, h) => {
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      let out = null;
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
        out = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      return out;
    };
    const colourSurvives = (tex, w, h) => {
      const px = readTexture(tex, w, h);
      if (!px) return true; // cannot tell: trust the unpremultiplied path (the pose check in the tests would catch a loss)
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] === 0 && (px[i] | px[i + 1] | px[i + 2]) !== 0) return true;
      return false;
    };
    let decodePath = 'rgba-unpremultiplied';
    let alphaSel = [0, 0, 0, 1];

    const buildGL = async () => {
      const prog = gl.createProgram();
      const vs = compile(gl, gl.VERTEX_SHADER, VERTEX_SRC);
      const fsh = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SRC);
      gl.attachShader(prog, vs); gl.attachShader(prog, fsh);
      gl.bindAttribLocation(prog, 0, 'a_pos');
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(prog));
      gl.deleteShader(vs); gl.deleteShader(fsh);
      res.prog = prog;
      res.u = {};
      for (const n of UNIFORMS) res.u[n] = gl.getUniformLocation(prog, n);
      res.buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, res.buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      res.tex.plate = makeTex(sources.plate, gl.LINEAR);
      res.tex.hand = makeTex(sources.hand, gl.LINEAR);
      res.tex.core = makeTex(sources.core, gl.NEAREST);
      res.tex.mask = makeTex(sources.mask, gl.LINEAR);
      const hw = rigJson.headLayer.size[0], hh = rigJson.headLayer.size[1];
      if (sources.head) {
        res.tex.headC = makeTex(sources.head, gl.LINEAR);
        res.tex.headA = res.tex.headC;
        if (!colourSurvives(res.tex.headC, hw, hh)) {
          gl.deleteTexture(res.tex.headC);
          res.tex.headC = res.tex.headA = null;
          sources.head.close && sources.head.close();
          sources.head = null;
          report({ status: 'head-decode-fallback', reason: 'premultiplied decode lost colour under zero alpha' });
        }
      }
      if (!sources.head) {
        if (!sources.headRgb) {
          sources.headRgb = await loadBitmap(file(rigJson.headLayer.split[0]));
          sources.headAlpha = await loadBitmap(file(rigJson.headLayer.split[1]));
        }
        res.tex.headC = makeTex(sources.headRgb, gl.LINEAR);
        res.tex.headA = makeTex(sources.headAlpha, gl.LINEAR);
        decodePath = 'split-rgb-alpha';
        alphaSel = [1, 0, 0, 0];
      } else {
        decodePath = 'rgba-unpremultiplied';
        alphaSel = [0, 0, 0, 1];
      }
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.DITHER);
      gl.useProgram(prog);
      const P = fs.params, u = res.u;
      gl.uniform2f(u.u_rectSize, rect.w, rect.h);
      gl.uniform2f(u.u_rectOrigin, rect.x0, rect.y0);
      gl.uniform2f(u.u_headOrigin, rigJson.headLayer.origin[0] - rect.x0, rigJson.headLayer.origin[1] - rect.y0);
      gl.uniform2f(u.u_headSize, hw, hh);
      gl.uniform2f(u.u_handOrigin, rigJson.handLayer.origin[0] - rect.x0, rigJson.handLayer.origin[1] - rect.y0);
      gl.uniform2f(u.u_handSize, rigJson.handLayer.size[0], rigJson.handLayer.size[1]);
      gl.uniform4f(u.u_alphaSel, alphaSel[0], alphaSel[1], alphaSel[2], alphaSel[3]);
      gl.uniform2f(u.u_skullC, P.skull.cx, P.skull.cy);
      gl.uniform2f(u.u_skullR, P.skull.rx, P.skull.ry);
      gl.uniform1f(u.u_skullP, P.skull.p);
      gl.uniform2f(u.u_bunC, P.bun.cx, P.bun.cy);
      gl.uniform1f(u.u_bunR, P.bun.r);
      gl.uniform1f(u.u_bunP, P.bun.p);
      gl.uniform1f(u.u_topY, P.window.topY);
      gl.uniform1f(u.u_baseY, P.window.baseY);
      gl.uniform1f(u.u_coreLo, P.core.lo);
      gl.uniform1f(u.u_coreHi, P.core.hi);
      gl.uniform2f(u.u_gain, P.gain.x, P.gain.y);
      gl.uniform2f(u.u_bunExtra, P.bun.extraX, P.bun.extraY);
      const units = ['u_plate', 'u_headC', 'u_headA', 'u_core', 'u_hand', 'u_mask'];
      const order = [res.tex.plate, res.tex.headC, res.tex.headA, res.tex.core, res.tex.hand, res.tex.mask];
      units.forEach((n, i) => { gl.uniform1i(u[n], i); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, order[i]); });
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    };
    await buildGL();

    // ---- state
    const spring = createGazeSpring({ limits: lim });
    let lost = false, held = false, raf = 0, last = 0, draws = 0, frames = 0, canvasW = 0, canvasH = 0, ro = null, mq = null, dprListener = null;
    const pose = () => spring.get();

    const s = canvas.style;
    s.position = 'absolute';
    s.pointerEvents = 'none'; s.display = 'block'; s.margin = '0'; s.padding = '0'; s.border = '0';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.dataset.layer = 'head-rig';

    const dpr = () => { const d = (typeof window !== 'undefined' && window.devicePixelRatio) || 1; return finite(d) && d > 0 ? Math.min(d, 2) : 1; };
    // The canvas is a whole number of device pixels, placed on the device-pixel grid at an integer offset from
    // the poster origin, so the compositor never resamples it and its pixels line up with the poster behind it.
    let geo = { sx: 1, sy: 1, ox: 0, oy: 0 };
    let dpcb = null; // latest device-pixel-content-box size of the host (Chrome), the browser's own snapped size
    const sizeCanvas = () => {
      const d = dpr();
      const br = host.getBoundingClientRect();
      let cw = br.width, ch = br.height;
      if (!(cw > 0) || Math.abs(cw - host.offsetWidth) > 0.02 * host.offsetWidth) { cw = host.offsetWidth; ch = host.offsetHeight; } // transformed host: use layout size
      // g = device pixels per snapping unit of the browser (equals d; an emulated device scale factor snaps in css px, g = 1)
      let g = dpcb && cw > 0 ? dpcb[0] / cw : d;
      if (!(g >= 0.9 && g <= 4)) g = d;
      const unit = d / g;
      const Wd = Math.max(1, Math.round(cw * g) * unit), Hd = Math.max(1, Math.round(ch * g) * unit);
      const sx = Wd / plateCanvas[0], sy = Hd / plateCanvas[1];
      const ox = Math.floor(rect.x0 * sx / unit) * unit, oy = Math.floor(rect.y0 * sy / unit) * unit;
      const w = Math.max(unit, Math.ceil(rect.x1 * sx / unit) * unit - ox), h = Math.max(unit, Math.ceil(rect.y1 * sy / unit) * unit - oy);
      geo = { sx, sy, ox, oy };
      s.left = (ox / d) + 'px'; s.top = (oy / d) + 'px'; s.width = (w / d) + 'px'; s.height = (h / d) + 'px';
      if (w !== canvasW || h !== canvasH) { canvasW = w; canvasH = h; canvas.width = w; canvas.height = h; return true; }
      return false;
    };

    const draw = (unmasked = false) => {
      if (destroyed || lost || !res.prog) return false;
      const p = pose();
      gl.viewport(0, 0, canvasW, canvasH);
      gl.useProgram(res.prog);
      gl.uniform2f(res.u.u_origin, geo.ox, geo.oy);
      gl.uniform2f(res.u.u_canvas, canvasW, canvasH);
      gl.uniform2f(res.u.u_scale, geo.sx, geo.sy);
      gl.uniform1f(res.u.u_yaw, p.yaw);
      gl.uniform1f(res.u.u_pitch, p.pitch);
      gl.uniform1f(res.u.u_useMask, unmasked ? 0 : 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      draws++;
      return true;
    };

    const cancel = () => { if (raf) { globalThis.cancelAnimationFrame(raf); raf = 0; } };
    const schedule = () => {
      if (raf || destroyed || held || lost || document.hidden || spring.settled()) return;
      raf = globalThis.requestAnimationFrame(frame);
    };
    function frame(ts) {
      raf = 0;
      if (destroyed || held || lost || document.hidden) { last = 0; return; }
      frames++;
      const dt = last ? Math.min(Math.max((ts - last) / 1000, 0), 0.05) : 1 / 60;
      last = ts;
      spring.step(dt);
      draw();
      if (spring.settled()) last = 0; else schedule();
    }
    const resize = () => { if (destroyed) return; sizeCanvas(); draw(); };

    // ---- listeners
    const onLost = (e) => { e.preventDefault(); lost = true; cancel(); last = 0; report({ status: 'head-context-lost' }); };
    const onRestored = async () => {
      try {
        res.tex = {};
        await buildGL();
        lost = false;
        sizeCanvas(); draw();
        schedule();
        report({ status: 'head-context-restored' });
      } catch (err) { report({ status: 'head-unavailable', reason: 'restore failed: ' + (err && err.message || err) }); }
    };
    const onVisibility = () => { if (document.hidden) { cancel(); last = 0; } else { schedule(); } };
    canvas.addEventListener('webglcontextlost', onLost, false);
    canvas.addEventListener('webglcontextrestored', onRestored, false);
    document.addEventListener('visibilitychange', onVisibility);
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver((entries) => {
        const e = entries[entries.length - 1];
        const b = e && e.devicePixelContentBoxSize && e.devicePixelContentBoxSize[0];
        if (b) dpcb = [b.inlineSize, b.blockSize];
        resize();
      });
      try { ro.observe(host, { box: 'device-pixel-content-box' }); } catch { ro.observe(host); }
    }
    const watchDpr = () => {
      if (typeof matchMedia !== 'function' || destroyed) return;
      try {
        mq = matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
        dprListener = () => { resize(); watchDpr(); };
        mq.addEventListener('change', dprListener, { once: true });
      } catch { /* optional */ }
    };
    watchDpr();

    const hostPos = getComputedStyle(host).position;
    const restorePos = hostPos === 'static' ? host.style.position : null;
    if (hostPos === 'static') host.style.position = 'relative';

    sizeCanvas();
    if (!draw()) throw new Error('first draw failed');
    if (insertBefore && insertBefore.parentNode === host) host.insertBefore(canvas, insertBefore); else host.appendChild(canvas);

    cleanup = () => {
      destroyed = true;
      cancel();
      if (ro) ro.disconnect();
      if (mq && dprListener) mq.removeEventListener('change', dprListener);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost, false);
      canvas.removeEventListener('webglcontextrestored', onRestored, false);
      try { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch { /* already gone */ }
      canvas.remove();
      if (restorePos !== null) host.style.position = restorePos;
      for (const k of Object.keys(sources)) { try { sources[k] && sources[k].close && sources[k].close(); } catch { /* closed */ } }
    };

    const rig = {
      canvas,
      ready: true,
      rect: { x: rect.x0, y: rect.y0, w: rect.w, h: rect.h, plate: plateCanvas.slice() },
      get decodePath() { return decodePath; },
      renderer,
      setTarget(yaw, pitch) { if (destroyed) return; spring.setTarget(yaw, pitch); schedule(); },
      setPose(yaw, pitch) {
        if (destroyed) return;
        spring.reset(finite(yaw) ? yaw : spring.get().yaw, finite(pitch) ? pitch : spring.get().pitch);
        cancel(); last = 0;
        draw();
      },
      neutral() { if (destroyed) return; spring.setTarget(0, 0); schedule(); },
      hold() { if (destroyed) return; held = true; cancel(); last = 0; spring.halt(); },
      resume() { if (destroyed) return; held = false; schedule(); },
      getPose() { return pose(); },
      getTarget() { return spring.getTarget(); },
      resize,
      // Test hook. Renders now and reads the canvas back as top-down RGBA. unmasked:true draws the full
      // stack with alpha 1 (the numpy reference) and then redraws the real masked frame.
      readPixels({ unmasked = false } = {}) {
        if (destroyed || lost) return null;
        sizeCanvas();
        draw(unmasked);
        const w = canvasW, h = canvasH;
        const raw = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, raw);
        const data = new Uint8Array(w * h * 4);
        for (let y = 0; y < h; y++) data.set(raw.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
        if (unmasked) draw();
        return { width: w, height: h, data, pose: pose() };
      },
      stats() { return { draws, frames, rafPending: !!raf, held, lost, settled: spring.settled(), width: canvasW, height: canvasH, decodePath }; },
      get gl() { return gl; },
      destroy() { if (destroyed) return; cleanup(); }
    };
    report({ status: 'head-ready', decodePath, renderer });
    return rig;
  } catch (err) {
    try { cleanup(); } catch { /* ignore */ }
    return fail(err);
  }
}
