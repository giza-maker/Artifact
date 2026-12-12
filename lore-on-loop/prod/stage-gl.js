/* Lore on Loop — "Loop Stage": one persistent raw-WebGL1 scene for the scroll story.
   The episodes are panels laid out by arc length along ONE strip whose curvature k is animated:
   k = 0 is a straight film strip (a linear chat), k = 1 closes it into the loop.
   Everything the story needs is a field of a plain "director" object (ctl.state) that GSAP tweens:
     curvature, strip travel, camera rig (pivot / yaw / pitch / distance / lens-shift framing),
     drift (identity drift along the line), Canon lock, in-panel lens wipe, film-track light,
     gold particles (dust → track → feeding every episode from the Canon core), palette.
   The hero keeps its interactive loop: drag / swipe / wheel spin, picking, autoplay "on loop".
   Render-on-demand, adaptive resolution, context-loss recovery, reduced motion and pause aware.
   window.LoopStage.create(canvas, items, opts) -> controller | null */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ math */
  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function lookAt(e, c, up) {
    var zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
    var l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    var xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1];
  }
  function mul(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function project(m, p) {
    var x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    var y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    var w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [x / w, y / w, w];
  }
  var TAU = Math.PI * 2, DEG = Math.PI / 180;
  function wrapL(a, L) { a = (a + L / 2) % L; if (a < 0) a += L; return a - L / 2; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }

  /* --------------------------------------------------------------- shaders */
  var HP = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
  var QUAD_VS = 'attribute vec2 a_p; varying vec2 v_uv; void main(){ v_uv = a_p * 0.5 + 0.5; gl_Position = vec4(a_p, 0.0, 1.0); }';

  // Backdrop: domain-warped fbm "liquid tungsten"; warm (gold) or cold (steel blue) palette, energy, exposure
  var BG_FS = HP + [
    'varying vec2 v_uv;',
    'uniform vec2 u_res; uniform float u_time; uniform vec2 u_mouse; uniform float u_energy; uniform float u_warm; uniform float u_cold; uniform float u_exp; uniform float u_core;',
    'float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
    'float noise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);',
    '  return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), u.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), u.x), u.y); }',
    'float fbm(vec2 p){ float v = 0.0; float a = 0.5; for(int i = 0; i < 4; i++){ v += a*noise(p); p = p*2.03 + 17.1; a *= 0.5; } return v; }',
    'void main(){',
    '  vec2 uv = (v_uv - 0.5) * u_res / min(u_res.x, u_res.y);',
    '  vec2 m = (u_mouse - 0.5) * 0.6;',
    '  float t = u_time * 0.16 + u_energy * 0.5;',
    '  vec2 q = vec2(fbm(uv*2.1 + vec2(t, -t*0.6)), fbm(uv*2.1 + vec2(-t*0.5, t)));',
    '  vec2 r = vec2(fbm(uv*2.7 + 1.8*q + m), fbm(uv*2.7 + 1.6*q - m));',
    '  float f = fbm(uv*2.0 + 1.9*r);',
    '  float core = smoothstep(1.05, 0.05, length(uv - vec2(m.x*0.4, 0.12 + m.y*0.3)));',
    '  vec3 base = mix(vec3(0.026, 0.029, 0.042), vec3(0.020, 0.028, 0.040), u_cold);',
    '  vec3 indigo = mix(vec3(0.10, 0.14, 0.27), vec3(0.19, 0.12, 0.09), u_warm);',
    '  indigo = mix(indigo, vec3(0.055, 0.12, 0.17), u_cold);',
    '  vec3 gold = vec3(0.95, 0.69, 0.26);',
    '  vec3 col = mix(base, indigo, clamp(f*0.82, 0.0, 1.0));',
    '  col += gold * pow(clamp(f*core*1.45, 0.0, 1.0), 2.15) * (0.5 + 0.5*u_energy) * (1.0 - 0.8*u_cold);',
    '  col += vec3(0.25, 0.55, 0.7) * pow(clamp(f*core*1.3, 0.0, 1.0), 3.0) * 0.35 * u_cold;',
    '  col += gold * u_core * 0.22 * exp(-dot(uv - vec2(0.0, 0.1), uv - vec2(0.0, 0.1)) * 5.0);',
    '  col *= 1.0 - 0.5*smoothstep(0.35, 1.3, length(uv*vec2(0.8, 1.0)));',
    '  gl_FragColor = vec4(col * u_exp, 1.0);',
    '}'
  ].join('\n');

  var BLIT_FS = [
    'precision mediump float;',
    'varying vec2 v_uv; uniform sampler2D u_tex; uniform float u_seedT; uniform float u_vig;',
    'float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
    'void main(){',
    '  vec3 c = texture2D(u_tex, v_uv).rgb;',
    '  vec2 d = v_uv - 0.5; c *= 1.0 - u_vig * smoothstep(0.25, 0.9, dot(d, d) * 2.2);',
    '  c += (hash(gl_FragCoord.xy + u_seedT) - 0.5) * (2.0/255.0);',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'
  ].join('\n');

  // Panels along a strip of curvature u_k (per unit length). Arc coordinate of the panel centre: u_uc.
  // Vertex-stage uniform names differ from fragment-stage ones (precisions must match across stages).
  var PANEL_VS = [
    'attribute vec2 a_p;',
    'uniform mat4 u_vp; uniform vec3 u_eye;',
    'uniform float u_k; uniform float u_R; uniform float u_uc; uniform float u_vw; uniform float u_vh; uniform float u_y0;',
    'uniform float u_bend; uniform float u_pad; uniform float u_vmirror; uniform float u_pop; uniform float u_billow; uniform float u_scale; uniform float u_lean;',
    'varying vec2 v_local; varying float v_depth;',
    'vec3 curveP(float u){ if (abs(u_k) < 1e-5) return vec3(u, 0.0, u_R); float a = u_k*u; float sh = sin(0.5*a); return vec3(sin(a)/u_k, 0.0, u_R - 2.0*sh*sh/u_k); }',
    'void main(){',
    '  float lx = mix(-u_pad, u_vw + u_pad, a_p.x);',
    '  float ly = mix(-u_pad, u_vh + u_pad, a_p.y);',
    '  float s = (lx - 0.5*u_vw) * u_scale;',
    '  float yy = ly * u_scale;',
    '  float pop = u_pop + u_billow*sin(3.14159*clamp(ly/u_vh, 0.0, 1.0));',
    '  float a0 = u_k*u_uc;',
    '  vec3 Nc = vec3(sin(a0), 0.0, cos(a0));',
    '  vec3 Tc = vec3(cos(a0), 0.0, -sin(a0));',
    '  float a1 = u_k*(u_uc + s);',
    '  vec3 curved = curveP(u_uc + s) + vec3(sin(a1), 0.0, cos(a1)) * pop;',
    '  vec3 flatP = curveP(u_uc) + Tc*s + Nc*pop;',
    '  vec3 p = mix(flatP, curved, u_bend);',
    '  float cl = cos(u_lean), sl = sin(u_lean);',
    '  vec3 n = mix(Nc, vec3(sin(a1), 0.0, cos(a1)), u_bend);',
    '  p -= n * yy * sl;',
    '  p.y = u_y0 + yy * cl;',
    '  if (u_vmirror > 0.5) p.y = -p.y;',
    '  v_local = vec2(lx, ly);',
    '  v_depth = distance(p, u_eye);',
    '  gl_Position = u_vp * vec4(p, 1.0);',
    '}'
  ].join('\n');

  var PANEL_FS = [
    'precision mediump float;',
    'float sq(float x) { return x * x; }',
    'varying vec2 v_local; varying float v_depth;',
    'uniform sampler2D u_tex; uniform sampler2D u_tex2; uniform sampler2D u_alt; uniform sampler2D u_bgTex;',
    'uniform float u_w; uniform float u_h; uniform float u_corner; uniform float u_aa;',
    'uniform float u_focus; uniform float u_vel; uniform float u_mirror; uniform float u_mix;',
    'uniform float u_ready; uniform vec4 u_tA; uniform vec4 u_tB; uniform vec4 u_tC; uniform float u_altReady; uniform vec2 u_screen;',
    'uniform float u_fogNear; uniform float u_fogFar; uniform float u_time; uniform float u_glowAmt;',
    'uniform float u_drift; uniform float u_seed; uniform float u_wipe; uniform float u_alpha; uniform float u_lock; uniform float u_altMix; uniform float u_sweep; uniform float u_heal;',
    'uniform float u_altOn; uniform float u_dim;',
    'float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }',
    'float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
    'float noise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);',
    '  return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), u.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), u.x), u.y); }',
    'vec3 samp(sampler2D t, vec2 uv, float ca, float blur){',
    '  uv.y = 1.0 - uv.y;',
    '  if (blur > 0.0) {',
    '    vec3 c = texture2D(t, uv + vec2(blur, 0.0)).rgb + texture2D(t, uv - vec2(blur, 0.0)).rgb;',
    '    c += texture2D(t, uv + vec2(0.0, blur)).rgb + texture2D(t, uv - vec2(0.0, blur)).rgb;',
    '    return c * 0.25;',
    '  }',
    '  return vec3(texture2D(t, uv + vec2(ca, 0.0)).r, texture2D(t, uv).g, texture2D(t, uv - vec2(ca, 0.0)).b);',
    '}',
    'vec3 hueRot(vec3 c, float a){ const vec3 k = vec3(0.57735); float ca = cos(a); return c*ca + cross(k, c)*sin(a) + k*dot(k, c)*(1.0 - ca); }',
    'void main(){',
    '  vec2 half_ = 0.5*vec2(u_w, u_h);',
    '  float d = sdRR(v_local - half_, half_, u_corner);',
    '  float inside = 1.0 - smoothstep(-u_aa, u_aa, d);',
    '  bool mir = u_mirror > 0.5;',
    '  bool front = mir ? !gl_FrontFacing : gl_FrontFacing;',
    '  vec2 uv = clamp(v_local / vec2(u_w, u_h), 0.0, 1.0);',
    '  if (!front) uv.x = 1.0 - uv.x;',
    /* heal: a gold develop front sweeps left to right; behind it the drift is gone and the drifted alternate gives way */
    '  float hx = u_heal * 1.16 - 0.08;',
    '  float hm = u_heal >= 0.999 ? 1.0 : (u_heal > 0.0 ? 1.0 - smoothstep(hx - 0.035, hx + 0.005, uv.x) : 0.0);',
    '  float dr = u_drift * (1.0 - hm);',
    '  float dev = (u_heal > 0.0 && u_heal < 0.999) ? exp(-sq((uv.x - hx) * 34.0)) * (1.0 - u_heal * u_heal) : 0.0;',
    '  vec2 duv = uv;',
    '  if (dr > 0.002) {',
    '    float tt = floor(u_time * 2.5);',
    '    float band = floor(uv.y * 13.0 + u_seed * 7.0);',
    '    float g = hash(vec2(band, tt + u_seed * 13.0));',
    '    duv.x += (g - 0.5) * 0.09 * dr * step(0.72, g);',
    '    duv += (vec2(noise(uv*3.5 + u_seed*11.0 + u_time*0.15), noise(uv*3.5 + 7.3 - u_time*0.15)) - 0.5) * 0.06 * dr;',
    '    duv = clamp(duv, 0.0, 1.0);',
    '  }',
    '  float ca = mir ? 0.0 : (u_vel * 0.010 * (uv.x - 0.5) * 2.0 + dr * 0.011);',
    '  float blur = mir ? 0.012 : 0.0;',
    '  vec3 tex = samp(u_tex, duv*u_tA.xy + u_tA.zw, ca, blur);',
    '  if (u_mix > 0.0) {',
    '    float m = u_mix;',
    '    if (u_sweep > 0.5) { float x = u_mix * 1.16 - 0.08; m = 1.0 - smoothstep(x - 0.035, x + 0.005, uv.x); dev = exp(-sq((uv.x - x) * 34.0)) * (1.0 - u_mix * u_mix); }',
    '    tex = mix(tex, samp(u_tex2, duv*u_tB.xy + u_tB.zw, ca, blur), m);',
    '  }',
    '  if (u_altReady > 0.5 && (u_wipe >= 0.0 || u_altMix > 0.0 || u_altOn > 0.0)) {',
    '    vec3 alt = samp(u_alt, duv*u_tC.xy + u_tC.zw, ca, blur);',
    '    float m = u_altMix;',
    '    if (u_wipe >= 0.0) m = max(m, 1.0 - smoothstep(u_wipe - 0.002, u_wipe + 0.002, uv.x));',
    '    m = max(m, u_altOn * (1.0 - hm));',
    '    tex = mix(tex, alt, m);',
    '  }',
    '  if (dr > 0.002) {',
    '    tex = hueRot(tex, dr * (0.9 + 1.4 * u_seed) * (u_seed > 0.5 ? 1.0 : -1.0));',
    '    float l = dot(tex, vec3(0.299, 0.587, 0.114));',
    '    tex = mix(tex, vec3(l) * vec3(0.82, 0.92, 1.06), dr * 0.5);',
    '    tex *= 1.0 - 0.18 * dr * step(0.5, fract(uv.y * 90.0));',
    '  }',
    '  vec3 ph = vec3(0.05, 0.055, 0.075) + vec3(0.05, 0.04, 0.02)*uv.y;',
    '  vec3 col = mix(ph, tex, u_ready);',
    '  col = col*0.95 + vec3(0.010, 0.010, 0.016);',
    '  col = mix(col, col * vec3(1.06, 1.0, 0.9) + vec3(0.02, 0.012, 0.0), u_lock * 0.6);',
    '  col *= 1.0 - u_dim;',
    '  col += vec3(1.0, 0.78, 0.38) * dev * 0.9;',
    '  float inner = smoothstep(0.0, -0.28*min(u_w, u_h), d);',
    '  col *= mix(0.74, 1.0, inner);',
    '  if (!front) { float l2 = dot(col, vec3(0.299, 0.587, 0.114)); col = vec3(l2)*vec3(0.30, 0.27, 0.22); }',
    '  vec3 bgc = texture2D(u_bgTex, gl_FragCoord.xy / u_screen).rgb * 1.15;',
    '  float fog = smoothstep(u_fogNear, u_fogFar, v_depth) * 0.82;',
    '  col = mix(col, bgc, fog);',
    '  vec3 gold = vec3(0.949, 0.722, 0.294);',
    '  float rimW = mix(1.0, 1.8, u_lock);',
    '  float rim = (1.0 - smoothstep(u_aa*0.5*rimW, u_aa*1.7*rimW + 0.002, abs(d + u_aa*1.2))) * max(mix(0.10, 0.95, u_focus), u_lock * 0.9) * (1.0 - fog);',
    '  col = mix(col, gold, rim);',
    '  if (front && !mir && u_wipe >= 0.0 && u_altReady > 0.5) {',
    '    float lw = abs(uv.x - u_wipe) * u_w;',
    '    float line = (1.0 - smoothstep(u_aa*0.6, u_aa*2.2, lw)) * inside;',
    '    col = mix(col, vec3(1.0, 0.86, 0.55), line);',
    '    col += gold * exp(-lw * 60.0) * 0.35 * inside;',
    '  }',
    '  float glowA = max(u_focus * u_glowAmt, u_lock * 0.8);',
    '  float glow = (d > 0.0) ? exp(-d*20.0) * smoothstep(0.118, 0.03, d) * glowA * (0.34 + 0.06*sin(u_time*1.6)) : 0.0;',
    '  float a = max(inside, rim);',
    '  float ghost = front ? 1.0 : 0.7;',
    '  float fade = u_alpha;',
    '  if (mir) { fade *= 0.30 * exp(-v_local.y * 3.2 / u_h); glow *= 0.35; }',
    '  vec3 rgb = col*a*fade*ghost + gold*glow*fade;',
    '  gl_FragColor = vec4(rgb, a*fade*ghost);',
    '}'
  ].join('\n');

  var FLOOR_VS = [
    'attribute vec2 a_p;',
    'uniform mat4 u_vp; uniform float u_vsize; uniform vec2 u_vc;',
    'varying vec2 v_xz;',
    'void main(){ v_xz = u_vc + a_p * u_vsize; gl_Position = u_vp * vec4(v_xz.x, 0.0, v_xz.y, 1.0); }'
  ].join('\n');

  // Lacquer floor + 35mm film track that follows the strip at any curvature, with a travelling light.
  var FLOOR_FS = HP + [
    'float sq(float x) { return x * x; }',
    'varying vec2 v_xz;',
    'uniform float u_R; uniform float u_k; uniform float u_shift; uniform float u_len; uniform float u_track; uniform float u_poolW;',
    'uniform vec2 u_pool; uniform vec2 u_fc; uniform float u_size; uniform float u_lightU; uniform float u_lightA; uniform float u_floorA;',
    'void main(){',
    '  vec2 c = v_xz - u_fc;',
    '  float r = length(c);',
    '  vec3 gold = vec3(0.949, 0.722, 0.294);',
    '  float edge = smoothstep(u_size, u_size*0.42, r);',
    '  float a = mix(0.5, 0.86, smoothstep(0.4*u_R, 2.4*u_R, r)) * edge;',
    /* signed distance to the strip curve (stable for k -> 0) and arc coordinate along it */
    '  vec2 q = vec2(v_xz.x, v_xz.y - u_R);',
    '  float k = u_k;',
    '  float den = sqrt(k*k*q.x*q.x + (k*q.y + 1.0)*(k*q.y + 1.0)) + 1.0;',
    '  float dd = (k*(q.x*q.x + q.y*q.y) + 2.0*q.y) / den;',
    '  float ang = atan(k*q.x, 1.0 + k*q.y);',
    '  float arc = abs(k) > 1e-4 ? ang / k : q.x;',
    '  float closed = smoothstep(0.86, 1.0, k*u_R);',
    '  float ext = mix(smoothstep(u_len*0.5 + 0.35, u_len*0.5 - 0.15, abs(arc)), 1.0, closed);',
    '  a = min(1.0, a + 0.26*exp(-dd*dd*60.0) * edge * ext);',
    '  vec3 base = vec3(0.027, 0.031, 0.043);',
    '  float r1 = 0.13; float r2 = 0.29;',
    '  float t = (dd - r1) / (r2 - r1);',
    '  float sArc = arc * (1.0 + k*0.21) - u_shift;',
    '  float rails = exp(-sq((dd - r1)*150.0)) + exp(-sq((dd - r2)*150.0));',
    '  float cell = fract(sArc / 0.075);',
    '  float holeX = smoothstep(0.18, 0.27, cell) * smoothstep(0.63, 0.54, cell);',
    '  float holeY = smoothstep(0.06, 0.12, t) * smoothstep(0.25, 0.19, t) + smoothstep(0.75, 0.81, t) * smoothstep(0.94, 0.88, t);',
    '  float holes = holeX * holeY;',
    '  float frontness = smoothstep(-0.6*u_R, u_R, v_xz.y);',
    '  float trackI = u_track * mix(0.35, 1.0, frontness) * ext;',
    /* travelling light: a comet of gold running along the rails, wrapping when the strip is closed */
    '  float du = arc - u_lightU;',
    '  du = mix(du, mod(du + 0.5*u_len, u_len) - 0.5*u_len, closed);',
    '  float comet = exp(-du*du*3.0) + 0.5*exp(-max(-du, 0.0)*1.4) * step(du, 0.0) * exp(-du*du*0.08);',
    '  float band = smoothstep(r2 + 0.06, r2, dd) * smoothstep(r1 - 0.06, r1, dd);',
    '  float light = u_lightA * comet * (band*0.55 + rails*1.2 + holes*0.8) * ext;',
    '  float pool = exp(-(sq((v_xz.x - u_pool.x)/u_poolW) + sq((v_xz.y - u_pool.y)*2.4)));',
    '  vec3 rgb = base*a + (gold*(rails*0.85 + holes*0.5)*trackI + gold*pool*0.16 + gold*light)*edge;',
    '  gl_FragColor = vec4(rgb, a) * u_floorA;',
    '}'
  ].join('\n');

  // Gold particles: ambient dust, light running along the strip's rails, and streams feeding every panel from the Canon core.
  var PART_VS = [
    'attribute vec4 a_s;',
    'uniform mat4 u_vp; uniform float u_t; uniform float u_k; uniform float u_R; uniform float u_shiftP; uniform float u_lenP;',
    'uniform vec3 u_wts; uniform vec3 u_core; uniform vec3 u_pc[12]; uniform float u_np; uniform float u_ps; uniform float u_sz; uniform float u_maxPt;',
    'varying float v_a; varying float v_hot;',
    'vec3 curveP(float u){ if (abs(u_k) < 1e-5) return vec3(u, 0.0, u_R); float a = u_k*u; float sh = sin(0.5*a); return vec3(sin(a)/u_k, 0.0, u_R - 2.0*sh*sh/u_k); }',
    'void main(){',
    '  float ph = a_s.w * 6.2831;',
    '  vec3 dust = vec3((a_s.x - 0.5) * 5.2 * u_R, 0.12 + a_s.y * 1.9, (a_s.z - 0.5) * 3.6 * u_R);',
    '  dust += vec3(sin(u_t*0.13 + ph)*0.14, sin(u_t*0.21 + a_s.x*6.28)*0.09, cos(u_t*0.11 + a_s.y*6.28)*0.14);',
    '  float uu = mod(a_s.x * u_lenP + u_shiftP + u_t * (0.22 + a_s.y * 0.3), u_lenP) - 0.5 * u_lenP;',
    '  vec3 tp = curveP(uu);',
    '  float an = u_k * uu;',
    '  tp += vec3(sin(an), 0.0, cos(an)) * (a_s.z < 0.5 ? 0.13 : 0.29);',
    '  tp.y = 0.006 + a_s.w * 0.02;',
    '  int j = int(floor(a_s.w * u_np));',
    '  vec3 pc = u_pc[0];',
    '  for (int i = 1; i < 12; i++) { if (i == j) pc = u_pc[i]; }',
    '  float tt = fract(u_t * (0.16 + 0.08*a_s.y) + a_s.x);',
    '  vec3 mid = mix(u_core, pc, 0.5) + vec3((a_s.z - 0.5)*0.3, 0.35 + a_s.y*0.25, 0.0);',
    '  vec3 fp = mix(mix(u_core, mid, tt), mix(mid, pc, tt), tt);',
    '  float wsum = max(1e-3, u_wts.x + u_wts.y + u_wts.z);',
    '  vec3 p = (dust*u_wts.x + tp*u_wts.y + fp*u_wts.z) / wsum;',
    '  vec4 cp = u_vp * vec4(p, 1.0);',
    '  gl_Position = cp;',
    '  float fadeFeed = sin(3.14159 * tt);',
    '  float tw = 0.6 + 0.4*sin(u_t*(1.3 + a_s.z) + ph);',
    '  v_a = clamp(u_wts.x*0.45*tw + u_wts.y*0.9 + u_wts.z*fadeFeed, 0.0, 1.0);',
    '  v_hot = u_wts.z * fadeFeed;',
    '  float sz = u_sz * (0.55 + a_s.z) * (1.0 + 0.6*u_wts.y);',
    '  gl_PointSize = clamp(sz * u_ps / max(0.2, cp.w), 1.0, u_maxPt);',
    '}'
  ].join('\n');
  var PART_FS = [
    'precision mediump float;',
    'varying float v_a; varying float v_hot;',
    'uniform float u_amt;',
    'void main(){',
    '  vec2 d = gl_PointCoord - 0.5;',
    '  float r = length(d) * 2.0;',
    '  float a = smoothstep(1.0, 0.0, r); a *= a;',
    '  vec3 col = mix(vec3(0.95, 0.70, 0.30), vec3(1.0, 0.93, 0.75), v_hot);',
    '  float k = a * v_a * u_amt;',
    '  gl_FragColor = vec4(col * k, 0.0);',
    '}'
  ].join('\n');

  // Camera-facing sprites: the Canon core (a gold loop emblem) and the three Canon tokens.
  var SPRITE_VS = [
    'attribute vec2 a_p;',
    'uniform mat4 u_vp; uniform vec3 u_c; uniform vec2 u_sc; uniform float u_sz;',
    'varying vec2 v_q;',
    'void main(){ vec4 c = u_vp * vec4(u_c, 1.0); v_q = a_p; gl_Position = c + vec4(a_p.x*u_sz*u_sc.x, a_p.y*u_sz*u_sc.y, 0.0, 0.0); }'
  ].join('\n');
  var SPRITE_FS = [
    'precision mediump float;',
    'float sq(float x) { return x * x; }',
    'varying vec2 v_q;',
    'uniform float u_mode; uniform float u_amt; uniform float u_spin;',
    'void main(){',
    '  float r = length(v_q);',
    '  vec3 gold = vec3(0.95, 0.72, 0.30);',
    '  vec3 hot = vec3(1.0, 0.92, 0.72);',
    '  vec3 col; float a;',
    '  if (u_mode < 0.5) {',
    '    float core = smoothstep(0.32, 0.0, r);',
    '    float halo = exp(-r*4.5) * 0.55;',
    '    col = hot*core + gold*halo; a = 0.0;',
    '  } else if (u_mode > 1.5) {',
    '    float ring = exp(-sq((r - 0.3)/0.05));',
    '    col = vec3(0.55, 0.75, 0.95) * ring * 0.9 + vec3(0.4, 0.6, 0.9) * exp(-r*5.0) * 0.12; a = 0.0;',
    '  } else {',
    '    float ang = atan(v_q.y, v_q.x);',
    '    float ring = exp(-sq((r - 0.52)/0.045));',
    '    float ring2 = exp(-sq((r - 0.40)/0.02)) * 0.35;',
    '    float sweep = 0.35 + 0.65 * pow(0.5 + 0.5*cos(ang - u_spin), 6.0);',
    '    float halo = exp(-r*3.2) * 0.32;',
    '    col = gold*(ring*sweep*1.4 + ring2 + halo) + hot*ring*pow(0.5 + 0.5*cos(ang - u_spin), 24.0);',
    '    a = 0.0;',
    '  }',
    '  col *= u_amt * smoothstep(1.0, 0.85, r);',
    '  gl_FragColor = vec4(col, a);',
    '}'
  ].join('\n');

  /* --------------------------------------------------------------- engine */
  function create(canvas, items, opts) {
    opts = opts || {};
    var ctxOpts = { alpha: false, antialias: true, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: !!opts.preserve, failIfMajorPerformanceCaveat: !!opts.strict };
    var gl = null;
    try { gl = canvas.getContext('webgl', ctxOpts) || canvas.getContext('experimental-webgl', ctxOpts); } catch (e) { gl = null; }
    if (!gl) return null;

    var reduceMotion = !!opts.reduceMotion;
    var coarse = !!opts.coarse;
    var lite = !!opts.lite;
    var listeners = {};
    function emit(type, a, b) { var l = listeners[type]; if (!l) return; for (var i = 0; i < l.length; i++) l[i](a, b); }

    /* ---- layout: arc-length strip of mixed formats. Every slot has a presence (0 = takes no room) and an
       aspect that morphs when its content changes, so the layout is recomputed each frame (cheap). ---- */
    var GAP = 0.14, LIFT = 0.03;
    function sizeFor(asp) {
      if (asp < 1) return [asp, 1];
      var w = Math.min(1.333, 0.75 * asp);
      return [w, w / asp];
    }
    var panels = items.map(function (it, i) {
      var asp = it.aspect || 1;
      var wh = sizeFor(asp);
      return {
        item: it, base: it, i: i, w: wh[0], h: wh[1], asp: asp, aspT: asp, arc: 0, offset: 0, seed: ((i * 0.61803398875) % 1),
        tex: null, tex2: null, alt: null, texW: 1, texH: 1, tex2W: 1, tex2H: 1, altW: 1, altH: 1, ready: 0, altReady: 0,
        video: null, videoWanted: false, videoShowing: false, frameDirty: false, lastTime: -1, lastLoopT: 0,
        stills: null, stillIdx: 0, stillT: 0, mix: 0, images: [], altImg: null, hover: 0, focusAmt: 0,
        swap: null, swapMix: 0, sweep: 0, uc: 0, center: [0, 0, 0], dist: 0, alpha: 1, pres: 1
      };
    });
    var n = panels.length;
    // per-slot director fields: a alpha, lift (outward pop), y (raise), scale, drift, glow, flat (unbend), pres (presence), asp (aspect override, 0 = content)
    var P = panels.map(function (p) { return { a: 1, lift: 0, y: 0, scale: 1, drift: 0, glow: 0, flat: 0, heal: 0, alt: 0, pres: p.item.presence === undefined ? 1 : p.item.presence, asp: 0 }; });
    var R = 1, LEN = 1, R0 = 1;
    // optional insert slot (the last item): placed after slot S.insAt in the strip order (-1 = at the end)
    var INS = opts.insert ? n - 1 : -1;
    var CORE = INS < 0 ? n : n - 1;
    var S = null;
    function layoutOrder(insAt) {
      var out = [];
      for (var i = 0; i < n; i++) { if (i === INS) continue; out.push(i); if (i === insAt) out.push(INS); }
      if (out.length < n) out.push(INS);
      return out;
    }
    function layout() {
      var acc = 0;
      var order = layoutOrder(S ? Math.round(S.insAt) : -1);
      for (var o = 0; o < n; o++) {
        var i = order[o];
        var p = panels[i];
        var asp = P[i].asp > 0 ? P[i].asp : p.asp;
        var wh = sizeFor(asp);
        p.w = wh[0]; p.h = wh[1];
        p.pres = clamp(P[i].pres, 0, 1);
        p.arc = acc + p.w * p.pres / 2;
        acc += (p.w + GAP) * p.pres;
      }
      LEN = Math.max(1, acc);
      R = LEN / TAU;
    }
    layout();
    R0 = R;
    panels.forEach(function (p) { p.offset = p.arc / R0; });

    /* ---- director state (GSAP tweens these plain numbers) ---- */
    S = {
      curl: 1,
      sh: opts.start || 0,   // strip travel in slot coordinates: slot i's centre sits at the front mark when sh = i (wraps every CORE slots)
      seam: -1,         // where an open strip is cut, as a slot coordinate (i + 0.5 = after slot i); -1 = opposite the front mark
      insAt: -1,        // the insert slot sits after this slot (-1 = at the end)
      scrollback: 0,    // fade panels that slid behind the front mark (an open strip scrolling away)
      dim: 0,           // darken every panel that is not in focus
      driftK: 1,        // multiplier on per-slot drift          // 0 straight strip (linear chat) .. 1 closed loop
      spin: 0,          // story-driven travel along the strip, radians of the loop (added to the user's spin)
      hero: 1,          // 1 = interactive hero framing (fits the focused panel into opts.frame box), 0 = story rig
      px: 0, py: 0.5, pz: 0,   // story rig pivot (world)
      cc: 1,            // pivot depth: 0 = the strip's front mark (z = R + pz), 1 = the loop's centre (z = pz)
      yaw: 0, pitch: 6, dist: 4, fit: 0,  // story rig orbit (deg, deg, world units) + fit radius (adds distance so a sphere of this radius fits)
      frame: 0, fx: 0.5, fy: 0.62,  // lens shift: put the strip's front mark (bottom centre) at viewport fraction (fx, fy) by amount `frame`
      sx: 0, sy: 0,     // extra screen offset of the whole picture (viewport fractions)
      par: 1,           // pointer parallax amount
      bend: -1,         // panel bend override (-1 = automatic)
      drift: 0,         // identity drift along the line (grows with distance from the first episode)
      driftFrom: 0,     // strip index where drift starts at zero
      lock: 0,          // Canon lock: gold rim + warm grade on every panel
      wipe: -1, wipeIdx: -1,  // in-panel lens wipe position 0..1 on panel wipeIdx (-1 off)
      altMix: 0, altIdx: -1,  // crossfade a panel to its alternate texture (e.g. a drifted Take)
      core: 0, coreY: 1.05, coreSize: 0.5, // Canon core emblem at the loop's centre
      tokens: 0,        // three Canon tokens orbiting the core
      tokStrip: 0, tokU: 0, tokY: 1.25, tokGap: 0.32, // 1 = tokens hover over the strip at arc tokU instead of orbiting the core
      tokHollow: 0,     // bitmask: hollow (missing) tokens drawn as cold outlines
      dust: 0.35, trackP: 0, feed: 0, partAmt: 1, // particle mode weights
      track: 0.34, light: 0, lightU: -99, lightSpeed: 1.6, // film-track intensity, travelling light amount / arc position (-99 = auto run)
      floor: 1, refl: 1, // floor and reflection visibility
      warm: -1, cold: 0, energy: 0, exposure: 1, vig: 0.25, // palette (-1 warm = follow focused panel)
      glow: 1,          // focus glow
      media: 1,         // allow video decoding
      interactive: 1,   // drag / pick / autoplay
      lean: 0,          // panels lean back (deg); 90 lays the strip flat on the floor
      scale: 1,         // panel scale
      set: 0,           // content set index (opts.sets): slots swap content with a gold develop sweep
      blur: 1,          // motion blur / chromatic split from spin velocity
      vis: 1            // 0 = stage hidden, skip rendering
    };
    var SETS = opts.sets || [];

    /* ---- GL resources (rebuilt after context restore) ---- */
    var res = {};
    var maxPt = 64;
    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('shader: ' + gl.getShaderInfoLog(sh));
      return sh;
    }
    function program(vs, fs, uniforms, attr) {
      var p = gl.createProgram();
      gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, attr || 'a_p');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('link: ' + gl.getProgramInfoLog(p));
      var u = {};
      uniforms.forEach(function (name) { u[name] = gl.getUniformLocation(p, name); });
      return { p: p, u: u };
    }
    function makeTex() {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([14, 15, 20, 255]));
      return t;
    }
    var PART_N = lite || coarse ? 150 : 260;
    function initGL() {
      res.bg = program(QUAD_VS, BG_FS, ['u_res', 'u_time', 'u_mouse', 'u_energy', 'u_warm', 'u_cold', 'u_exp', 'u_core']);
      res.blit = program(QUAD_VS, BLIT_FS, ['u_tex', 'u_seedT', 'u_vig']);
      res.panel = program(PANEL_VS, PANEL_FS, ['u_vp', 'u_eye', 'u_k', 'u_R', 'u_uc', 'u_vw', 'u_vh', 'u_y0', 'u_bend', 'u_pad', 'u_vmirror', 'u_pop', 'u_billow', 'u_scale', 'u_lean',
        'u_tex', 'u_tex2', 'u_alt', 'u_bgTex', 'u_w', 'u_h', 'u_corner', 'u_aa', 'u_focus', 'u_vel', 'u_mirror', 'u_mix', 'u_ready', 'u_tA', 'u_tB', 'u_tC', 'u_altReady', 'u_screen',
        'u_fogNear', 'u_fogFar', 'u_time', 'u_glowAmt', 'u_drift', 'u_seed', 'u_wipe', 'u_alpha', 'u_lock', 'u_altMix', 'u_sweep', 'u_heal', 'u_altOn', 'u_dim']);
      res.floor = program(FLOOR_VS, FLOOR_FS, ['u_vp', 'u_vsize', 'u_vc', 'u_fc', 'u_size', 'u_R', 'u_k', 'u_shift', 'u_len', 'u_track', 'u_poolW', 'u_pool', 'u_lightU', 'u_lightA', 'u_floorA']);
      res.part = program(PART_VS, PART_FS, ['u_vp', 'u_t', 'u_k', 'u_R', 'u_shiftP', 'u_lenP', 'u_wts', 'u_core', 'u_pc', 'u_np', 'u_ps', 'u_sz', 'u_maxPt', 'u_amt'], 'a_s');
      res.sprite = program(SPRITE_VS, SPRITE_FS, ['u_vp', 'u_c', 'u_sc', 'u_sz', 'u_mode', 'u_amt', 'u_spin']);

      res.quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, res.quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

      var SX = 36, SY = 6, verts = [];
      for (var y = 0; y < SY; y++) for (var x = 0; x < SX; x++) {
        var a0 = x / SX, a1 = (x + 1) / SX, b0 = y / SY, b1 = (y + 1) / SY;
        verts.push(a0, b0, a1, b0, a0, b1, a0, b1, a1, b0, a1, b1);
      }
      res.mesh = gl.createBuffer();
      res.meshCount = verts.length / 2;
      gl.bindBuffer(gl.ARRAY_BUFFER, res.mesh);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);

      // deterministic particle seeds (R2 sequence) so every load looks the same
      var seeds = new Float32Array(PART_N * 4);
      for (var i = 0; i < PART_N; i++) {
        seeds[i * 4] = (0.5 + i * 0.7548776662) % 1;
        seeds[i * 4 + 1] = (0.5 + i * 0.5698402910) % 1;
        seeds[i * 4 + 2] = (0.31 + i * 0.4142135623) % 1;
        seeds[i * 4 + 3] = (0.17 + i * 0.6180339887) % 1;
      }
      res.parts = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, res.parts);
      gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
      var pr = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
      maxPt = pr && pr[1] ? Math.min(64, pr[1]) : 32;

      res.fbTex = makeTex();
      res.fb = gl.createFramebuffer();
      res.fbW = res.fbH = 0;

      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enableVertexAttribArray(0);

      panels.forEach(function (p) {
        p.tex = makeTex();
        p.tex2 = makeTex();
        p.alt = makeTex();
        p.ready = 0;
        p.altReady = 0;
        p.lastTime = -1;
        p.videoShowing = !!(p.video && !p.video.paused);
        if (p.stills) {
          var a = p.images[p.stillIdx], b = p.images[(p.stillIdx + 1) % p.images.length];
          if (a && a.complete && a.naturalWidth) uploadNow(p, a, 0);
          if (b && b.complete && b.naturalWidth) uploadNow(p, b, 1);
        } else if (p.images[0] && p.images[0].complete && p.images[0].naturalWidth) uploadNow(p, p.images[0], 0);
        if (p.altImg && p.altImg.complete && p.altImg.naturalWidth) uploadNow(p, p.altImg, 2);
        p.frameDirty = p.videoShowing;
      });
    }

    // slot 0 = main, 1 = crossfade partner, 2 = alternate (wipe / heal / Take).
    // Image uploads are queued and drained at most two per frame so a content swap never hitches;
    // video frames upload immediately and reuse the allocation (texSubImage2D) when the size is unchanged.
    var uq = [];
    function upload(p, src, slot, done) {
      for (var i = 0; i < uq.length; i++) if (uq[i].p === p && uq[i].slot === slot) { uq.splice(i, 1); break; }
      uq.push({ p: p, src: src, slot: slot, done: done });
      kick();
    }
    function drainUploads() {
      var budget = 2;
      while (uq.length && budget-- > 0) {
        var job = uq.shift();
        if (uploadNow(job.p, job.src, job.slot) && job.done) job.done();
      }
      if (uq.length) dirty = true;
    }
    function uploadNow(p, src, slot) {
      if (gl.isContextLost() || !p.tex) return false;
      var t = slot === 2 ? p.alt : slot === 1 ? p.tex2 : p.tex;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, t);
      try {
        var w = src.videoWidth || src.naturalWidth || src.width || 1;
        var h = src.videoHeight || src.naturalHeight || src.height || 1;
        if (src.videoWidth && t._w === w && t._h === h && t._src === src) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
        else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); t._w = w; t._h = h; t._src = src; }
        if (slot === 2) { p.altW = w; p.altH = h; p.altReady = 1; }
        else if (slot === 1) { p.tex2W = w; p.tex2H = h; }
        else { p.texW = w; p.texH = h; p.ready = 1; }
        dirty = true;
        return true;
      } catch (e) { return false; /* not decodable yet */ }
    }

    /* ---- media ---- */
    var startIdx = opts.start || 0;
    var readyEmitted = false;
    var criticalSet = {};
    criticalSet[startIdx] = true;
    if (CORE > 1) criticalSet[(startIdx + 1) % CORE] = true;
    if (CORE > 2) criticalSet[(startIdx + CORE - 1) % CORE] = true;
    var criticalLeft = Object.keys(criticalSet).length;
    var deferredBooted = false;
    function loadImage(src, cb, prio) {
      var img = new Image();
      img.decoding = 'async';
      if (prio && 'fetchPriority' in img) img.fetchPriority = prio;
      img.onload = function () { cb(img, true); };
      img.onerror = function () { cb(img, false); };
      img.src = src;
      return img;
    }
    function markBootDone(p) {
      if (!p.first) return;
      p.first = false;
      if (criticalSet[p.i]) {
        criticalLeft--;
        if (criticalLeft <= 0 && !readyEmitted) {
          readyEmitted = true;
          emit('ready');
          bootDeferredPanels();
        }
      }
    }
    function loadStills(p, item, firstImg, prio) {
      // (re)start a panel's content: poster or a cycling still sequence
      var list = item.stills && item.stills.length ? item.stills : [item.poster];
      p.stills = item.stills && item.stills.length > 1 ? list : null;
      p.stillIdx = 0; p.stillT = 0; p.mix = 0;
      p.images = [];
      p.booted = true;
      function loadAt(k, pr) {
        if (k === 0 && firstImg) { p.images[0] = firstImg; return; }
        p.images[k] = loadImage(list[k], function (img, ok) {
          if (p.item !== item) return;
          if (k === 0) {
            markBootDone(p);
            for (var m = 1; m < list.length; m++) loadAt(m, 'low');
          }
          if (!ok) return;
          if (p.stills) {
            if (k === p.stillIdx) upload(p, img, 0);
            else if (k === (p.stillIdx + 1) % list.length) upload(p, img, 1);
          } else if (!p.videoShowing && !p.swap) upload(p, img, 0);
          kick();
        }, pr);
      }
      loadAt(0, prio);
    }
    function bootDeferredPanels() {
      if (deferredBooted) return;
      deferredBooted = true;
      panels.forEach(function (p) {
        if (!p.booted && p.i !== INS) loadStills(p, p.item, null, 'low');
      });
    }
    panels.forEach(function (p) {
      p.first = true;
      p.booted = false;
      if (criticalSet[p.i]) {
        loadStills(p, p.item, null, p.i === startIdx ? 'high' : 'auto');
      }
    });
    setTimeout(bootDeferredPanels, 650);
    function setAlt(i, src) {
      var p = panels[i];
      if (!p || !src) return;
      if (p.altSrc === src) return;
      p.altSrc = src;
      p.altReady = 0;
      p.altImg = loadImage(src, function (img, ok) { if (ok && p.altSrc === src) { upload(p, img, 2); kick(); } });
    }

    // content swap: the new poster loads into tex2 and a gold "develop" edge sweeps it across the frame
    function swapTo(p, item) {
      if (!item) item = p.base;
      if (p.swap ? p.swap.item === item : p.item === item) return;
      if (p.swap && p.item === item) {           // scrolled back before the sweep finished: undo it
        p.swap = null; p.swapMix = 0; p.mix = 0; p.sweep = 0; p.aspT = item.aspect || 1;
        loadStills(p, item, p.images[0]);
        syncVideos();
        return;
      }
      var job = { item: item, ready: false, img: null };
      p.swap = job;
      p.swapMix = 0;
      p.stills = null; p.mix = 0;
      syncVideos();
      if (p.i === focusIdx && item.video && mediaAllowed && !videoHold && !paused && S.media > 0.5) {
        getOrCreateVideo(item);
      }
      var src = item.stills && item.stills.length ? item.stills[0] : item.poster;
      loadImage(src, function (img, ok) {
        if (p.swap !== job) return;
        if (!ok) { finishSwap(p, job); return; }
        job.img = img;
        upload(p, img, 1, function () {
          if (p.swap !== job) return;
          job.ready = true;
          p.aspT = item.aspect || 1;
        });
      }, p.i === focusIdx ? 'high' : 'low');
    }
    function finishSwap(p, job) {
      if (job.img) {
        var t = p.tex; p.tex = p.tex2; p.tex2 = t;
        var w = p.texW, h = p.texH; p.texW = p.tex2W; p.texH = p.tex2H; p.tex2W = w; p.tex2H = h;
        p.ready = 1;
      }
      p.mix = 0; p.swapMix = 0; p.sweep = 0; p.swap = null;
      if (p.video) { p.video.pause(); p.video._p = null; }
      p.video = null; p.videoShowing = false; p.lastTime = -1; p.frameDirty = false;
      p.item = job.item;
      p.aspT = job.item.aspect || 1;
      loadStills(p, job.item, job.img);
      syncVideos();
      emit('swap', p.i);
    }

    var videoCache = {};
    function getOrCreateVideo(item) {
      if (!item || !item.video) return null;
      var src = (opts.smallVideo && item.videoSm) ? item.videoSm : item.video;
      var v = videoCache[src];
      if (!v) {
        v = document.createElement('video');
        v.muted = true;
        v.defaultMuted = true;
        v.loop = true;
        v.playsInline = true;
        v.setAttribute('playsinline', '');
        v.setAttribute('webkit-playsinline', '');
        v.setAttribute('muted', '');
        v.preload = 'auto';
        v.disableRemotePlayback = true;
        v.setAttribute('aria-hidden', 'true');
        v.tabIndex = -1;
        v.src = src;
        // one frame callback in flight per video: 'playing' fires on every resume, and each would start another chain
        var armed = false;
        var arm = function () { if (!armed && v.requestVideoFrameCallback) { armed = true; v.requestVideoFrameCallback(onFrame); } };
        var onFrame = function () {
          armed = false;
          var q = v._p;
          if (!q) return;
          q.frameDirty = true;
          dirty = true;
          if (q.videoWanted) { arm(); kick(); }
        };
        v.addEventListener('canplay', function () {
          var q = v._p;
          if (q && q.i === focusIdx) syncVideos();
        });
        v.addEventListener('playing', function () {
          var q = v._p;
          if (autoplayRefused) { autoplayRefused = false; emit('autoplay-ok'); }
          if (!q) return;
          q.videoShowing = true;
          if (q.i === focusIdx) syncVideos();
          arm();
          kick();
        });
        v.addEventListener('timeupdate', function () {
          var q = v._p;
          if (!q) return;
          var t = v.currentTime;
          if (q.i === focusIdx && t + 0.25 < q.lastLoopT) emit('loop', q.i);
          q.lastLoopT = t;
        });
        if (opts.videoHost) opts.videoHost.appendChild(v);
        videoCache[src] = v;
      }
      return v;
    }
    function ensureVideo(p) {
      if (p.video || !p.item.video) return p.video;
      var v = getOrCreateVideo(p.item);
      if (!v) return null;
      if (v._p && v._p !== p) { v._p.video = null; v._p.videoShowing = false; }
      v._p = p;
      p.video = v;
      p.videoShowing = !v.paused && v.readyState >= 2;
      return v;
    }
    var mediaAllowed = !reduceMotion && !opts.postersOnly;
    var userMedia = false;   // set by setMedia (a visitor's own click); survives pause and resume
    var autoplayRefused = false;
    var videoHold = !!opts.deferVideo;
    function syncVideos() {
      var want = {};
      var warmOnly = {};
      if (mediaAllowed && !videoHold && !paused && visible && !docHidden && S.media > 0.5 && S.vis > 0.01) {
        want[focusIdx] = true;
        var fp = panels[focusIdx];
        var focusNeedsVid = !!(fp && fp.item.video && !fp.swap && fp.pres > 0.5);
        var focusReady = !focusNeedsVid || !!(fp.video && fp.video.readyState >= 3);
        if (focusReady && S.hero > 0.5) {
          var nx = nextPresent(focusIdx, 1), pv = nextPresent(focusIdx, -1);
          if (coarse || lite) warmOnly[nx] = true;
          else want[nx] = true;
          if (!coarse && !lite && focusIdx > 0 && pv !== nx) want[pv] = true;
        }
      }
      panels.forEach(function (p, i) {
        var canVid = !!p.item.video && !p.swap && p.pres > 0.5;
        var w = !!want[i] && canVid;
        var warm = !w && !!warmOnly[i] && canVid;
        p.videoWanted = w;
        if (w) {
          var v = ensureVideo(p);
          if (v.paused) {
            var pr = v.play();
            if (pr && pr.catch) pr.catch(function (err) {
              // pause() interrupting play() rejects with AbortError: that is not a refusal
              if (err && err.name === 'NotAllowedError' && !autoplayRefused) { autoplayRefused = true; emit('autoplay-refused'); }
            });
          }
        } else if (warm) {
          var wv = ensureVideo(p);
          if (!wv.paused) wv.pause();
        } else if (p.video && !p.video.paused) {
          p.video.pause();
        }
      });
    }
    function nextPresent(i, dir) {
      for (var s = 1; s <= n; s++) { var j = ((i + dir * s) % n + n) % n; if (panels[j].pres > 0.5) return j; }
      return i;
    }

    /* ---- interaction state ---- */
    var phi = 0, wasInter = true;
    var phiVel = 0;
    var target = phi;
    var focusIdx = startIdx;
    var settledIdx = -1;
    var dragging = false;
    var pointerNX = 0.5, pointerNY = 0.5, parX = 0, parY = 0, hoverIdx = -1;
    var energy = 0;
    var warm = panels[startIdx].item.warm ? 1 : 0, warmTarget = warm;
    var visible = true, docHidden = !!document.hidden;
    var running = true;
    var paused = !!opts.startPaused || reduceMotion;
    var dirty = true;
    var lost = false;
    var vp = null, eye = [0, 0, 3], camD = 3, projScale = [1, 1], anchorPt = [0, 0, 0];
    var cssW = 1, cssH = 1, dpr = 1, quality = 1;
    var dprCap = opts.dprCap || (coarse ? 1.75 : 2);
    var lastNow = performance.now(), timeSec = 0, wall = 0;
    var autoClock = 0, holdUntil = opts.idleDelay === undefined ? 4 : opts.idleDelay;
    var inspect = 0, inspectS = 0;
    var lightAuto = 0;

    function interactive() { return S.interactive > 0.5 && S.vis > 0.05; }
    function kCurv() { return clamp(S.curl, 0, 1) / R; }
    // all strip positions are arc lengths; spins (phi, S.spin) are radians of the starting loop (R0); S.sh is in slots
    function arcAt(s) {
      var w = Math.floor(s / CORE), f = s - w * CORE;
      var i = Math.min(CORE - 1, Math.floor(f)), t = f - i;
      var a0 = panels[i].arc, a1 = i + 1 >= CORE ? panels[0].arc + LEN : panels[i + 1].arc;
      return w * LEN + a0 + (a1 - a0) * t;
    }
    function shiftOf(ph) { return (ph + S.spin) * R0 - arcAt(S.sh); }
    function seamArc() { var q = panels[clamp(Math.floor(S.seam), 0, n - 1)]; return q.arc + (q.w + GAP) * q.pres / 2; }
    function ucFor(p, sa) {
      if (S.seam < 0) return wrapL(p.arc + sa, LEN);
      var sArc = seamArc();
      var x = ((sArc + sa) % LEN + LEN) % LEN;
      return x - LEN + ((p.arc - sArc) % LEN + LEN) % LEN;
    }
    // distance from the front mark along the strip (a closed loop wraps)
    function adist(uc) { return S.curl > 0.98 ? Math.abs(wrapL(uc, LEN)) : Math.abs(uc); }
    function nearestIndexAt(sa) {
      var best = 0, bestD = 1e9;
      for (var i = 0; i < n; i++) {
        if (panels[i].pres < 0.5) continue;
        var d = adist(ucFor(panels[i], sa));
        if (d < bestD) { bestD = d; best = i; }
      }
      return best;
    }
    function targetFor(i, fromPhi) {
      var d = wrapL(-panels[i].arc - shiftOf(fromPhi), LEN) / R0;
      return fromPhi + d;
    }
    function focus(i, how) {
      i = ((i % n) + n) % n;
      target = targetFor(i, phi);
      if (how === 'instant' || reduceMotion) { phi = target; phiVel = 0; }
      if (how !== 'auto') holdUntil = Math.max(holdUntil, wall + 9);
      autoClock = 0;
      dirty = true;
      kick();
    }

    /* ---- strip geometry (mirrors PANEL_VS) ---- */
    function curveP(u, k) {
      if (Math.abs(k) < 1e-5) return [u, 0, R];
      var a = k * u, sh = Math.sin(0.5 * a);
      return [Math.sin(a) / k, 0, R - 2 * sh * sh / k];
    }
    function currentBend() {
      if (S.bend >= 0) return clamp(S.bend, 0, 1);
      if (reduceMotion) return 0.25;
      return clamp(0.2 + energy * 0.75 + (1 - S.hero) * 0.5, 0, 1);
    }
    function popFor(p) { return 0.07 * p.focusAmt * S.hero + P[p.i].lift; }
    function bendFor(p) { return currentBend() * (1 - clamp(P[p.i].flat, 0, 1)); }
    function scaleFor(p) { return S.scale * P[p.i].scale * p.pres; }
    function panelPoint(p, s, yy) {
      var k = kCurv(), bend = bendFor(p), sc = scaleFor(p);
      s *= sc; yy *= sc;
      var pop = popFor(p), uc = p.uc;
      var a0 = k * uc, a1 = k * (uc + s);
      var cp = curveP(uc + s, k), c0 = curveP(uc, k);
      var curved = [cp[0] + Math.sin(a1) * pop, 0, cp[2] + Math.cos(a1) * pop];
      var flat = [c0[0] + Math.cos(a0) * s + Math.sin(a0) * pop, 0, c0[2] - Math.sin(a0) * s + Math.cos(a0) * pop];
      var x = lerp(flat[0], curved[0], bend), z = lerp(flat[2], curved[2], bend);
      var lean = S.lean * DEG, sl = Math.sin(lean), cl = Math.cos(lean);
      var nx = lerp(Math.sin(a0), Math.sin(a1), bend), nz = lerp(Math.cos(a0), Math.cos(a1), bend);
      return [x - nx * yy * sl, LIFT + P[p.i].y + yy * cl, z - nz * yy * sl];
    }

    /* ---- sizing ---- */
    function resize() {
      var r = canvas.getBoundingClientRect();
      cssW = Math.max(1, r.width);
      cssH = Math.max(1, r.height);
      dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, dprCap) * quality);
      var maxPx = lite ? 3e6 : 8e6;
      if (cssW * cssH * dpr * dpr > maxPx) dpr = Math.max(0.75, Math.sqrt(maxPx / (cssW * cssH)));
      var w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      var div = lite ? 4 : 3;
      var bw = Math.max(2, Math.round(w / div)), bh = Math.max(2, Math.round(h / div));
      if (!lost && res.fb && (bw !== res.fbW || bh !== res.fbH)) {
        res.fbW = bw; res.fbH = bh;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, res.fbTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, res.fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, res.fbTex, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        bgAge = 1e9;
      }
      dirty = true;
    }

    /* ---- camera rig ---- */
    function fov() { return (cssW / cssH < 0.8 ? 34 : 28) * DEG; }
    function frameBox() {
      return opts.frame ? opts.frame(cssW, cssH) : { cx: cssW / 2, floor: cssH * 0.64, maxW: cssW * 0.44, maxH: cssH * 0.5 };
    }
    function distFor(p, box, fv) {
      var f = (cssH / 2) / Math.tan(fv / 2);
      var pxH = Math.min(box.maxH, box.maxW / (p.w / p.h));
      return (p.h * f) / Math.max(40, pxH);
    }
    function blendedDist(box, fv) {
      var sw = 0, sd = 0;
      for (var i = 0; i < n; i++) {
        var ds = adist(panels[i].uc);
        var wgt = (Math.exp(-Math.pow(ds / 0.45, 2)) + 1e-6) * Math.max(1e-3, panels[i].pres);
        sw += wgt; sd += wgt * distFor(panels[i], box, fv);
      }
      return sd / sw;
    }
    function buildCamera() {
      var fv = fov(), asp = cssW / cssH;
      var hero = smooth(0, 1, S.hero);
      var box = frameBox();
      // hero rig: looks across the loop at the front mark, the focused panel fills opts.frame
      camD = blendedDist(box, fv) * (1 - inspectS * 0.26);
      var fp = panels[focusIdx];
      var midY = LIFT + 0.5 * fp.h;
      var e0 = [parX * 0.16 * S.par, midY + 0.08 + parY * 0.06 * S.par, R + camD];
      var c0 = [e0[0] * 0.2, e0[1] + Math.tan(-4 * DEG) * (R + camD), 0];
      // story rig: orbit around a pivot; `fit` adds distance so a sphere of that radius stays in frame
      var halfMin = Math.min(fv / 2, Math.atan(Math.tan(fv / 2) * asp));
      var D = Math.max(0.3, S.dist + (S.fit > 0 ? S.fit / Math.sin(halfMin) : 0));
      var yaw = S.yaw * DEG, pitch = S.pitch * DEG;
      var pp = S.par * (1 - hero);
      var pzc = S.pz + R * (1 - clamp(S.cc, 0, 1));
      var e1 = [S.px + D * Math.sin(yaw) * Math.cos(pitch) + parX * 0.22 * pp, S.py + D * Math.sin(pitch) + parY * 0.12 * pp, pzc + D * Math.cos(yaw) * Math.cos(pitch)];
      var c1 = [S.px, S.py, pzc];
      eye = [lerp(e1[0], e0[0], hero), lerp(e1[1], e0[1], hero), lerp(e1[2], e0[2], hero)];
      var center = [lerp(c1[0], c0[0], hero), lerp(c1[1], c0[1], hero), lerp(c1[2], c0[2], hero)];
      var view = lookAt(eye, center, [0, 1, 0]);
      var proj = perspective(fv, asp, 0.05, 120);
      projScale = [proj[0], proj[5]];
      // lens shift: the strip's front mark lands on the requested viewport point
      var m = mul(proj, view);
      var mark = curveP(0, kCurv());
      anchorPt = [mark[0], LIFT, mark[2] + 0.07];
      var bc = project(m, anchorPt);
      var fr = lerp(clamp(S.frame, 0, 1), 1, hero);
      var tx = lerp(S.fx * 2 - 1, (box.cx / cssW) * 2 - 1, hero), ty = lerp(1 - S.fy * 2, 1 - (box.floor / cssH) * 2, hero);
      if (bc[2] > 0) { proj[8] -= (tx - bc[0]) * fr; proj[9] -= (ty - bc[1]) * fr; }
      proj[8] -= S.sx * 2; proj[9] += S.sy * 2;
      vp = mul(proj, view);
    }

    /* ---- picking ---- */
    function pointInQuad(x, y, q) {
      var inside = false;
      for (var i = 0, j = 3; i < 4; j = i++) {
        var xi = q[i][0], yi = q[i][1], xj = q[j][0], yj = q[j][1];
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
      }
      return inside;
    }
    function pickAt(clientX, clientY) {
      if (!vp) return -1;
      var r = canvas.getBoundingClientRect();
      var nx = ((clientX - r.left) / r.width) * 2 - 1;
      var ny = 1 - ((clientY - r.top) / r.height) * 2;
      var best = -1, bestDepth = 1e9;
      for (var i = 0; i < n; i++) {
        var p = panels[i];
        if (p.alpha < 0.3) continue;
        var hit = false;
        for (var s = 0; s < 8 && !hit; s++) {
          var sa = (s / 8) * p.w - p.w / 2, sb = ((s + 1) / 8) * p.w - p.w / 2;
          var q = [project(vp, panelPoint(p, sa, 0)), project(vp, panelPoint(p, sb, 0)),
            project(vp, panelPoint(p, sb, p.h)), project(vp, panelPoint(p, sa, p.h))];
          if (q[0][2] <= 0 || q[1][2] <= 0 || q[2][2] <= 0 || q[3][2] <= 0) continue;
          if (pointInQuad(nx, ny, q)) hit = true;
        }
        if (hit && p.dist < bestDepth) { bestDepth = p.dist; best = i; }
      }
      return best;
    }

    /* ---- input ---- */
    var downX = 0, downY = 0, downT = 0, lastX = 0, lastMoveT = 0, samples = [], pointerId = null, axis = '';
    function pxPerRad() {
      var f = (cssH / 2) / Math.tan(fov() / 2);
      return (R0 * f) / Math.max(0.5, camD);
    }
    function onDown(e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (!interactive()) return;
      pointerId = e.pointerId;
      downX = lastX = e.clientX; downY = e.clientY; downT = lastMoveT = performance.now();
      samples = [];
      axis = e.pointerType === 'mouse' ? 'x' : '';
      dragging = false;
    }
    var hoverRaf = 0;
    function onMove(e) {
      var r = canvas.getBoundingClientRect();
      pointerNX = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
      pointerNY = clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1);
      if (e.pointerType === 'mouse' && opts.parallax) { dirty = true; kick(); }
      if (e.pointerType === 'mouse' && pointerId === null && !hoverRaf) {
        var cx = e.clientX, cy = e.clientY, tgt = e.target;
        hoverRaf = requestAnimationFrame(function () {
          hoverRaf = 0;
          var h = (tgt === canvas || (opts.hoverRoot && opts.hoverRoot.contains && tgt && opts.hoverRoot.contains(tgt) && !(opts.blockHover && opts.blockHover(cx, cy)))) && interactive() ? pickAt(cx, cy) : -1;
          if (h !== hoverIdx) { hoverIdx = h; canvas.style.cursor = h >= 0 ? 'pointer' : ''; if (opts.onHover) opts.onHover(h); dirty = true; kick(); }
        });
      }
      if (pointerId === null || e.pointerId !== pointerId || opts.scrollDriven) return;
      var dx = e.clientX - downX, dy = e.clientY - downY;
      if (!axis) {
        if (Math.abs(dx) > 6 || Math.abs(dy) > 6) axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        else return;
      }
      if (axis !== 'x') { pointerId = null; return; }
      if (!dragging && Math.abs(dx) > 4) {
        dragging = true;
        canvas.classList.add('is-dragging');
        if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ } }
        holdUntil = Math.max(holdUntil, wall + 9);
        emit('drag', true);
      }
      if (!dragging) return;
      var now = performance.now();
      var d = (e.clientX - lastX) / pxPerRad();
      phi += d;
      target = phi;
      samples.push([now, d]);
      while (samples.length && now - samples[0][0] > 80) samples.shift();
      lastX = e.clientX; lastMoveT = now;
      dirty = true;
      kick();
    }
    function endPointer(e, cancelled) {
      if (pointerId === null || e.pointerId !== pointerId) return;
      pointerId = null;
      canvas.classList.remove('is-dragging');
      var now = performance.now();
      if (dragging) {
        dragging = false;
        var sum = 0, span = 0;
        if (samples.length && now - lastMoveT < 60) {
          samples.forEach(function (s) { sum += s[1]; });
          span = Math.max(16, now - samples[0][0]);
        }
        phiVel = cancelled ? 0 : clamp(span ? (sum / span) * 1000 : 0, -9, 9);
        var rest = phi + phiVel * 0.28;
        target = targetFor(nearestIndexAt(rest + S.spin), rest);
        holdUntil = Math.max(holdUntil, wall + 9);
        autoClock = 0;
        emit('drag', false);
      } else if (!cancelled && Math.abs(e.clientX - downX) < 8 && Math.abs(e.clientY - downY) < 8 && now - downT < 600) {
        var hit = pickAt(e.clientX, e.clientY);
        if (hit >= 0) {
          if (hit === focusIdx) emit('activate', hit);
          else if (opts.scrollDriven) emit('pick', hit);
          else focus(hit);
        }
      }
      dirty = true;
      kick();
    }
    function onUp(e) { endPointer(e, false); }
    function onCancel(e) { endPointer(e, true); }
    var wheelT = 0;
    function onWheel(e) {
      if (opts.scrollDriven || !interactive() || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 1.5) return;
      e.preventDefault();
      phi -= e.deltaX / pxPerRad();
      target = phi;
      holdUntil = Math.max(holdUntil, wall + 9);
      clearTimeout(wheelT);
      wheelT = setTimeout(function () { target = targetFor(nearestIndexAt(shiftOf(phi)), phi); dirty = true; kick(); }, 140);
      dirty = true;
      kick();
    }
    function onLeave() { if (hoverIdx !== -1) { hoverIdx = -1; canvas.style.cursor = ''; if (opts.onHover) opts.onHover(-1); dirty = true; kick(); } }
    var inputEl = opts.inputEl || canvas;
    inputEl.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    inputEl.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('pointerleave', onLeave);

    /* ---- visibility ---- */
    function onVis() { docHidden = document.hidden; syncVideos(); if (!docHidden) { lastNow = performance.now(); kick(); } }
    document.addEventListener('visibilitychange', onVis);

    /* ---- adaptive quality: steps down on sustained slow frames, back up after a long good stretch ---- */
    var frameAvg = 16, frames = 0, goodFrames = 0;
    function adapt(dt) {
      frameAvg = frameAvg * 0.95 + dt * 1000 * 0.05;
      frames++;
      if (frames > 90 && frameAvg > 38 && quality > 0.6) {
        quality = Math.max(0.6, quality - 0.15);
        frames = 0;
        goodFrames = 0;
        if (quality <= 0.75 && !lite) { lite = true; syncVideos(); }
        resize();
        emit('quality', quality);
      } else if (frameAvg < 20 && quality < 1) {
        if (++goodFrames > 300) { goodFrames = 0; frames = 0; quality = Math.min(1, quality + 0.15); resize(); emit('quality', quality); }
      } else goodFrames = 0;
    }

    /* ---- frame loop ---- */
    var rafId = 0;
    function kick() { if (!rafId && running && !lost) rafId = requestAnimationFrame(frame); }
    var drawOrder = panels.slice();
    var bgAge = 1e9;
    var stateSig = '';
    function sig() {
      var s = '';
      for (var key in S) s += S[key] + ',';
      for (var i = 0; i < n; i++) { var q = P[i]; s += q.a + ',' + q.lift + ',' + q.y + ',' + q.scale + ',' + q.drift + ',' + q.glow + ',' + q.flat + ',' + q.heal + ',' + q.alt + ',' + q.pres + ',' + q.asp + ';'; }
      return s;
    }
    var lastVisFlag = true, lastMediaFlag = true, lastHeroFlag = true;
    var curSet = 0, lastSpin = NaN, spinVel = 0;

    function frame(now) {
      rafId = 0;
      if (!running || lost) return;
      var raw = now - lastNow;
      var dt = Math.min(0.05, Math.max(0.001, raw / 1000));
      lastNow = now;
      if (!visible || docHidden) return;
      if (needResize) { needResize = false; resize(); }
      wall += dt;
      var sg = sig();
      if (sg !== stateSig) { stateSig = sg; dirty = true; }
      var visFlag = S.vis > 0.01, mediaFlag = S.media > 0.5, heroFlag = S.hero > 0.5;
      if (visFlag !== lastVisFlag || mediaFlag !== lastMediaFlag || heroFlag !== lastHeroFlag) {
        lastVisFlag = visFlag; lastMediaFlag = mediaFlag; lastHeroFlag = heroFlag; syncVideos();
      }
      if (!visFlag) { dirty = false; return; }
      if (!paused) timeSec += dt;
      inspectS += (inspect - inspectS) * Math.min(1, dt * 5);
      var inter = interactive();

      // autoplay "on loop": advance after the focused clip completes a loop, else after its dwell
      if (inter && opts.autoAdvance !== false && !paused && !dragging && pointerId === null && wall > holdUntil && !inspect && S.hero > 0.95) {
        autoClock += dt;
        var fp0 = panels[focusIdx];
        var dwell = fp0.item.dwell || 6.2;
        var videoDriven = fp0.video && fp0.videoShowing && !fp0.video.paused;
        if ((!videoDriven && autoClock > dwell) || autoClock > dwell + 3.5) { autoClock = 0; focus(nextPresent(focusIdx, 1), 'auto'); }
      }

      // strip physics (user spin); the story's travel (S.sh, S.spin) is added on top. Outside the
      // interactive hero the user's spin springs home along the shortest way round.
      if (!inter) {
        if (wasInter) { phi = wrapL(phi * R0, LEN) / R0; dragging = false; }
        target = 0;
      }
      wasInter = inter;
      if (!dragging) {
        if (reduceMotion) { phi = target; phiVel = 0; }
        else {
          var w = 8.5;
          var a = w * w * (target - phi) - 2 * w * phiVel;
          phiVel += a * dt;
          phi += phiVel * dt;
          if (Math.abs(target - phi) < 2e-4 && Math.abs(phiVel) < 2e-3) { phi = target; phiVel = 0; }
          // a long autoplay keeps adding turns: fold them away while at rest so float precision never erodes
          if (phi === target && Math.abs(phi) > 64) { var turns = Math.round(phi / (LEN / R0)) * (LEN / R0); phi -= turns; target -= turns; }
        }
      } else {
        var sNow = 0;
        samples.forEach(function (sm) { sNow += sm[1]; });
        phiVel = samples.length ? sNow / Math.max(0.016, (now - samples[0][0]) / 1000) : 0;
      }
      // story-driven travel velocity feeds the same blur / energy as a flick
      var travel = S.spin - arcAt(S.sh) / R0;
      var sv = lastSpin === lastSpin ? (travel - lastSpin) / dt : 0;
      lastSpin = travel;
      spinVel += (clamp(sv, -12, 12) - spinVel) * Math.min(1, dt * 10);
      if (Math.abs(spinVel) < 1e-3) spinVel = 0;
      var eTarget = reduceMotion ? 0 : clamp(Math.abs(phiVel + spinVel) / 4, 0, 1);
      energy += (eTarget - energy) * Math.min(1, dt * 6);

      // content sets (reversible: scrubbing back restores the earlier set)
      var setIdx = Math.max(0, Math.floor(S.set + 1e-6));
      if (setIdx !== curSet) {
        curSet = setIdx;
        for (var si = 0; si < n; si++) swapTo(panels[si], (SETS[setIdx] && SETS[setIdx][si]) || panels[si].base);
      }
      for (var ai = 0; ai < n; ai++) {
        var pa = panels[ai];
        if (Math.abs(pa.aspT - pa.asp) > 1e-4) { pa.asp += (pa.aspT - pa.asp) * (reduceMotion || pa.alpha < 0.05 ? 1 : Math.min(1, dt * 5)); dirty = true; }
      }
      layout();

      var sa = shiftOf(phi);
      for (var u = 0; u < n; u++) panels[u].uc = ucFor(panels[u], sa);

      // focus tracking
      var fi = nearestIndexAt(sa);
      if (fi !== focusIdx) {
        focusIdx = fi;
        warmTarget = panels[fi].item.warm ? 1 : 0;
        emit('focus', fi);
        syncVideos();
      }
      var settled = !dragging && Math.abs(target - phi) < 0.003 && Math.abs(phiVel) < 0.04 && (!opts.scrollDriven || Math.abs(spinVel) < 0.14);
      if (settled && settledIdx !== fi) {
        settledIdx = fi;
        autoClock = 0;
        var fvid = panels[fi].video;
        if (fvid && !reduceMotion && fvid.readyState >= 1 && inter) { try { fvid.currentTime = 0; } catch (err) { /* noop */ } panels[fi].lastLoopT = 0; }
        emit('settle', fi);
      }
      if (!settled) settledIdx = -1;
      warm += ((S.warm >= 0 ? S.warm : warmTarget) - warm) * Math.min(1, dt * 1.4);

      // per-panel focus (with hover lift), still crossfades, poster swaps
      var k = kCurv();
      var kn = clamp(S.curl, 0, 1);
      for (var i = 0; i < n; i++) {
        var p = panels[i];
        var ad = adist(p.uc) / R;
        var halfA = (p.w / 2 + GAP) / R;
        var fa = 1 - smooth(halfA * 0.25, halfA * 1.1, ad);
        p.hover += ((i === hoverIdx && i !== focusIdx ? 1 : 0) - p.hover) * Math.min(1, dt * 10);
        p.focusAmt = Math.max(fa, p.hover * 0.32) * S.hero;
        // the ends of an open strip fade so the wrap seam never pops
        var endFade = S.seam < 0 ? 1 - (1 - smooth(0.86, 1, kn)) * smooth(LEN * 0.36, LEN * 0.5, Math.abs(p.uc)) : 1;
        // an open strip scrolling away: panels that slid behind the front mark fade out
        var back = 1 - clamp(S.scrollback, 0, 1) * smooth(1.1, 2.9, -p.uc);
        p.alpha = clamp(P[i].a, 0, 1) * endFade * back * smooth(0, 0.35, p.pres);
        if (p.stills && !paused && !reduceMotion) {
          p.stillT += dt;
          var hold = 2.6, fadeT = 0.7;
          p.mix = p.stillT > hold ? smooth(0, 1, (p.stillT - hold) / fadeT) : 0;
          if (p.stillT > hold + fadeT) {
            p.stillT = 0;
            p.mix = 0;
            p.stillIdx = (p.stillIdx + 1) % p.stills.length;
            var t1 = p.tex; p.tex = p.tex2; p.tex2 = t1;
            var w1 = p.texW, h1 = p.texH; p.texW = p.tex2W; p.texH = p.tex2H; p.tex2W = w1; p.tex2H = h1;
            var nxt = p.images[(p.stillIdx + 1) % p.stills.length];
            if (nxt && nxt.complete && nxt.naturalWidth) upload(p, nxt, 1);
          }
        }
        if (p.swap && p.swap.ready) {
          // hidden slots (faded, behind the loop, deep in fog) change instantly; visible ones get the develop sweep
          var hidden = p.alpha < 0.05 || (k * R > 0.8 && Math.cos(k * p.uc) < -0.35);
          p.sweep = reduceMotion ? 0 : 1;
          p.swapMix = hidden ? 1 : Math.min(1, p.swapMix + dt / (reduceMotion ? 0.3 : 0.75));
          p.mix = p.swapMix;
          dirty = true;
          if (p.swapMix >= 1) finishSwap(p, p.swap);
        }
      }

      var pxT = opts.parallax ? (pointerNX - 0.5) : 0, pyT = opts.parallax ? (pointerNY - 0.5) : 0;
      if (reduceMotion) { pxT = 0; pyT = 0; }
      parX += (pxT - parX) * Math.min(1, dt * 2.5);
      parY += (pyT - parY) * Math.min(1, dt * 2.5);
      buildCamera();
      for (var c = 0; c < n; c++) {
        var pc = panels[c];
        pc.center = panelPoint(pc, 0, pc.h * 0.5);
        pc.dist = Math.hypot(eye[0] - pc.center[0], eye[1] - pc.center[1], eye[2] - pc.center[2]);
      }

      drainUploads();
      // video frames -> textures
      for (var j = 0; j < n; j++) {
        var q = panels[j];
        if (q.video && q.videoWanted && q.videoShowing && q.video.readyState >= 2 && !q.swap) {
          var ct = q.video.currentTime;
          if (q.frameDirty || (!q.video.requestVideoFrameCallback && ct !== q.lastTime)) {
            q.frameDirty = false;
            q.lastTime = ct;
            uploadNow(q, q.video, 0);
          }
        }
      }

      if (S.lightU <= -98) { if (!paused && !reduceMotion) lightAuto += dt * S.lightSpeed; }
      draw(dt, k);
      if (raw < 100) adapt(dt);
      emit('frame', focusRect(), { energy: energy, settled: settled });

      var moving = uq.length > 0 || !settled || Math.abs(parX - pxT) > 0.001 || Math.abs(parY - pyT) > 0.001 ||
        Math.abs(inspectS - inspect) > 0.002 || spinVel !== 0 || panels.some(function (pp) { return (pp.hover > 0.002 && pp.hover < 0.998) || pp.swap || Math.abs(pp.aspT - pp.asp) > 1e-4; });
      var anyVideo = panels.some(function (pp) { return pp.videoWanted; });
      if (!paused || moving || dirty || anyVideo) kick();
      dirty = false;
    }

    function cover(tw, th, pw, ph, zoom) {
      var ta = tw / th, pa = pw / ph, sx = 1, sy = 1;
      if (ta > pa) sx = pa / ta; else sy = ta / pa;
      sx /= zoom; sy /= zoom;
      return [sx, sy, (1 - sx) / 2, (1 - sy) / 2];
    }

    var pcArr = new Float32Array(36);
    function draw(dt, k) {
      var W = canvas.width, Hh = canvas.height;

      // 1. backdrop into a low-res FBO (~30 Hz, every frame while spinning)
      bgAge += dt;
      if (bgAge > (lite ? 0.05 : 0.033) || energy > 0.05 || dirty) {
        bgAge = 0;
        gl.bindFramebuffer(gl.FRAMEBUFFER, res.fb);
        gl.viewport(0, 0, res.fbW, res.fbH);
        gl.disable(gl.BLEND);
        gl.useProgram(res.bg.p);
        gl.bindBuffer(gl.ARRAY_BUFFER, res.quad);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.uniform2f(res.bg.u.u_res, res.fbW, res.fbH);
        gl.uniform1f(res.bg.u.u_time, timeSec % 600);
        gl.uniform2f(res.bg.u.u_mouse, pointerNX, 1 - pointerNY);
        gl.uniform1f(res.bg.u.u_energy, Math.max(energy, S.energy));
        gl.uniform1f(res.bg.u.u_warm, warm * 0.55);
        gl.uniform1f(res.bg.u.u_cold, clamp(S.cold, 0, 1));
        gl.uniform1f(res.bg.u.u_exp, S.exposure);
        gl.uniform1f(res.bg.u.u_core, clamp(S.core, 0, 1));
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }

      // 2. blit backdrop (vignette + dither)
      gl.viewport(0, 0, W, Hh);
      gl.disable(gl.BLEND);
      gl.useProgram(res.blit.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, res.quad);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, res.fbTex);
      gl.uniform1i(res.blit.u.u_tex, 0);
      gl.uniform1f(res.blit.u.u_seedT, (timeSec * 61) % 97);
      gl.uniform1f(res.blit.u.u_vig, S.vig);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      var f = (cssH / 2) / Math.tan(fov() / 2);
      drawOrder.sort(function (a, b) { return b.dist - a.dist; });

      gl.useProgram(res.panel.p);
      var U = res.panel.u;
      gl.uniformMatrix4fv(U.u_vp, false, new Float32Array(vp));
      gl.uniform3f(U.u_eye, eye[0], eye[1], eye[2]);
      gl.uniform1f(U.u_k, k);
      gl.uniform1f(U.u_R, R);
      gl.uniform1f(U.u_pad, 0.12);
      gl.uniform1f(U.u_lean, S.lean * DEG);
      gl.uniform1f(U.u_time, timeSec % 600);
      gl.uniform2f(U.u_screen, W, Hh);
      var frontDist = Math.hypot(eye[0] - anchorPt[0], eye[1] - 0.5, eye[2] - anchorPt[2]);
      gl.uniform1f(U.u_fogNear, frontDist + 0.15);
      gl.uniform1f(U.u_fogFar, frontDist + 2.2 * R + (1 - clamp(S.curl, 0, 1)) * 2.5);
      gl.uniform1f(U.u_glowAmt, S.glow);
      gl.uniform1f(U.u_lock, clamp(S.lock, 0, 1));
      gl.uniform1i(U.u_tex, 0);
      gl.uniform1i(U.u_tex2, 1);
      gl.uniform1i(U.u_alt, 3);
      gl.uniform1i(U.u_bgTex, 2);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, res.fbTex);
      var vel = reduceMotion ? 0 : clamp((phiVel + spinVel) / 5, -1, 1) * S.blur;
      gl.uniform1f(U.u_vel, vel);
      var span = Math.max(1, n - 1);

      function driftOf(p) {
        var order = ((p.i - S.driftFrom) % n + n) % n;
        var g = S.drift * clamp(order / span * 1.25, 0, 1);
        return clamp(Math.max(g, P[p.i].drift * S.driftK), 0, 1) * (reduceMotion ? 0.6 : 1);
      }
      function drawPanel(p, mirror) {
        if (p.alpha < 0.003) return;
        if (!p.booted) loadStills(p, p.item, null, 'auto');
        var dist = Math.max(0.3, p.dist);
        var pxPerUnit = (f / dist) * dpr * Math.max(0.05, scaleFor(p));
        gl.uniform1f(U.u_uc, p.uc);
        gl.uniform1f(U.u_bend, bendFor(p));
        gl.uniform1f(U.u_y0, LIFT + P[p.i].y);
        gl.uniform1f(U.u_sweep, p.swap ? p.sweep : 0);
        gl.uniform1f(U.u_w, p.w); gl.uniform1f(U.u_h, p.h);
        gl.uniform1f(U.u_vw, p.w); gl.uniform1f(U.u_vh, p.h);
        gl.uniform1f(U.u_scale, scaleFor(p));
        gl.uniform1f(U.u_mirror, mirror ? 1 : 0); gl.uniform1f(U.u_vmirror, mirror ? 1 : 0);
        gl.uniform1f(U.u_pop, popFor(p));
        gl.uniform1f(U.u_billow, reduceMotion ? 0 : vel * 0.04);
        gl.uniform1f(U.u_corner, 0.03);
        gl.uniform1f(U.u_aa, 1.1 / Math.max(1, pxPerUnit));
        gl.uniform1f(U.u_focus, Math.max(p.focusAmt, P[p.i].glow));
        gl.uniform1f(U.u_ready, p.ready);
        gl.uniform1f(U.u_mix, (p.stills || p.swap) ? p.mix : 0);
        gl.uniform1f(U.u_drift, driftOf(p));
        gl.uniform1f(U.u_seed, p.seed);
        gl.uniform1f(U.u_alpha, p.alpha);
        gl.uniform1f(U.u_wipe, (S.wipeIdx === p.i && S.wipe >= 0) ? clamp(S.wipe, 0, 1) : -1);
        gl.uniform1f(U.u_altMix, S.altIdx === p.i ? clamp(S.altMix, 0, 1) : 0);
        gl.uniform1f(U.u_heal, clamp(P[p.i].heal, 0, 1));
        gl.uniform1f(U.u_altOn, clamp(P[p.i].alt, 0, 1));
        gl.uniform1f(U.u_dim, clamp(S.dim, 0, 0.95) * (1 - clamp(Math.max(p.focusAmt, P[p.i].glow), 0, 1)));
        gl.uniform1f(U.u_altReady, p.altReady);
        var zoomA = 1, zoomB = 1;
        if (p.stills && !reduceMotion) { zoomA = 1 + 0.06 * Math.min(1, (p.stillT + 3.3) / 6.6); zoomB = 1 + 0.06 * Math.min(1, p.stillT / 6.6) * 0.3; }
        var A = cover(p.texW, p.texH, p.w, p.h, zoomA);
        var B = cover(p.tex2W, p.tex2H, p.w, p.h, zoomB);
        var C = cover(p.altW, p.altH, p.w, p.h, 1);
        gl.uniform4f(U.u_tA, A[0], A[1], A[2], A[3]);
        gl.uniform4f(U.u_tB, B[0], B[1], B[2], B[3]);
        gl.uniform4f(U.u_tC, C[0], C[1], C[2], C[3]);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, p.tex);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, p.tex2);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, p.alt);
        gl.drawArrays(gl.TRIANGLES, 0, res.meshCount);
      }

      // 3. reflections (mirrored below the floor plane)
      if (S.refl > 0.01 && S.lean < 60) {
        gl.bindBuffer(gl.ARRAY_BUFFER, res.mesh);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        for (var i = 0; i < n; i++) {
          var pr = drawOrder[i];
          var ra = pr.alpha; pr.alpha *= S.refl;
          drawPanel(pr, true);
          pr.alpha = ra;
        }
      }

      // 4. lacquer floor + film track
      if (S.floor > 0.01) {
        gl.useProgram(res.floor.p);
        gl.bindBuffer(gl.ARRAY_BUFFER, res.quad);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        var F = res.floor.u;
        var size = R * 3.4 + (1 - clamp(S.curl, 0, 1)) * R * 1.4;
        var fcx = 0, fcz = (1 - clamp(S.curl, 0, 1)) * R * 0.5;
        gl.uniformMatrix4fv(F.u_vp, false, new Float32Array(vp));
        gl.uniform1f(F.u_vsize, size);
        gl.uniform2f(F.u_vc, fcx, fcz);
        gl.uniform2f(F.u_fc, fcx, fcz);
        gl.uniform1f(F.u_size, size);
        gl.uniform1f(F.u_R, R);
        gl.uniform1f(F.u_k, k);
        gl.uniform1f(F.u_shift, -shiftOf(phi));
        gl.uniform1f(F.u_len, LEN);
        gl.uniform1f(F.u_track, S.track + energy * 0.3);
        var fpp = panels[focusIdx];
        gl.uniform2f(F.u_pool, fpp.center[0], fpp.center[2]);
        gl.uniform1f(F.u_poolW, Math.max(0.35, fpp.w * 0.75) * lerp(0.4, 1, S.hero));
        var lu = S.lightU <= -98 ? wrapL(lightAuto, LEN) : S.lightU;
        gl.uniform1f(F.u_lightU, lu);
        gl.uniform1f(F.u_lightA, S.light);
        gl.uniform1f(F.u_floorA, clamp(S.floor, 0, 1));
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      // 5. panels back to front; the Canon core sits at the loop's centre between back and front panels
      var coreAmt = clamp(S.core, 0, 1);
      var corePos = [0, S.coreY, R - R / Math.max(0.05, clamp(S.curl, 0.05, 1)) * 1];
      if (S.curl < 0.999) corePos[2] = Math.max(-6, corePos[2]);
      var coreDist = Math.hypot(eye[0] - corePos[0], eye[1] - corePos[1], eye[2] - corePos[2]);
      var coreDrawn = coreAmt < 0.005 && S.tokens < 0.005;
      gl.useProgram(res.panel.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, res.mesh);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      for (var j = 0; j < n; j++) {
        if (!coreDrawn && drawOrder[j].dist < coreDist) {
          drawCore(corePos, coreAmt);
          coreDrawn = true;
          gl.useProgram(res.panel.p);
          gl.bindBuffer(gl.ARRAY_BUFFER, res.mesh);
          gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        }
        drawPanel(drawOrder[j], false);
      }
      if (!coreDrawn) drawCore(corePos, coreAmt);

      // 6. particles (additive)
      var wd = S.dust, wt = S.trackP, wf = S.feed;
      if (S.partAmt > 0.01 && (wd + wt + wf) > 0.01) {
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(res.part.p);
        var Q = res.part.u;
        gl.bindBuffer(gl.ARRAY_BUFFER, res.parts);
        gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
        gl.uniformMatrix4fv(Q.u_vp, false, new Float32Array(vp));
        gl.uniform1f(Q.u_t, timeSec % 600);
        gl.uniform1f(Q.u_k, k);
        gl.uniform1f(Q.u_R, R);
        gl.uniform1f(Q.u_shiftP, shiftOf(phi));
        gl.uniform1f(Q.u_lenP, LEN);
        gl.uniform3f(Q.u_wts, wd, wt, wf);
        gl.uniform3f(Q.u_core, corePos[0], corePos[1], corePos[2]);
        for (var m = 0; m < 12; m++) {
          var src = panels[m % n];
          pcArr[m * 3] = src.center[0]; pcArr[m * 3 + 1] = src.center[1]; pcArr[m * 3 + 2] = src.center[2];
        }
        gl.uniform3fv(Q.u_pc, pcArr);
        gl.uniform1f(Q.u_np, n);
        gl.uniform1f(Q.u_ps, f * dpr);
        gl.uniform1f(Q.u_sz, 0.022);
        gl.uniform1f(Q.u_maxPt, maxPt);
        gl.uniform1f(Q.u_amt, S.partAmt);
        gl.drawArrays(gl.POINTS, 0, PART_N);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
    }

    var tokenPos = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    function drawCore(pos, amt) {
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(res.sprite.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, res.quad);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      var Uc = res.sprite.u;
      gl.uniformMatrix4fv(Uc.u_vp, false, new Float32Array(vp));
      gl.uniform2f(Uc.u_sc, projScale[0], projScale[1]);
      var spin = reduceMotion ? 0.8 : timeSec * 0.9;
      if (amt > 0.005) {
        gl.uniform3f(Uc.u_c, pos[0], pos[1], pos[2]);
        gl.uniform1f(Uc.u_sz, S.coreSize * (0.7 + 0.3 * amt));
        gl.uniform1f(Uc.u_mode, 1);
        gl.uniform1f(Uc.u_amt, amt);
        gl.uniform1f(Uc.u_spin, spin);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      var tk = clamp(S.tokens, 0, 1), ts = smooth(0, 1, S.tokStrip), kc = kCurv();
      for (var i = 0; i < 3; i++) {
        var a = (reduceMotion ? 0.4 : timeSec * 0.35) + i * TAU / 3;
        var rr = S.coreSize * 0.95 * (0.6 + 0.4 * tk);
        var orb = [pos[0] + Math.cos(a) * rr, pos[1] + Math.sin(a) * rr * 0.42, pos[2] + Math.sin(a) * rr * 0.5];
        var su = S.tokU + (i - 1) * S.tokGap;
        var sp = curveP(su, kc), an = kc * su;
        var bob = reduceMotion ? 0 : Math.sin(timeSec * 1.3 + i * 2.1) * 0.025;
        var onS = [sp[0] + Math.sin(an) * 0.05, S.tokY + bob, sp[2] + Math.cos(an) * 0.05];
        tokenPos[i] = [lerp(orb[0], onS[0], ts), lerp(orb[1], onS[1], ts), lerp(orb[2], onS[2], ts)];
        if (tk < 0.005) continue;
        var hollow = (S.tokHollow >> i) & 1;
        gl.uniform3f(Uc.u_c, tokenPos[i][0], tokenPos[i][1], tokenPos[i][2]);
        gl.uniform1f(Uc.u_sz, (hollow ? 0.16 : 0.11) * tk);
        gl.uniform1f(Uc.u_mode, hollow ? 2 : 0);
        gl.uniform1f(Uc.u_amt, tk);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    function toScreen(pt) {
      if (!vp) return null;
      var c = project(vp, pt);
      return { x: (c[0] * 0.5 + 0.5) * cssW, y: (0.5 - c[1] * 0.5) * cssH, front: c[2] > 0 };
    }
    function panelRect(i) {
      if (!vp) return null;
      var p = panels[i];
      var pts = [panelPoint(p, -p.w / 2, 0), panelPoint(p, p.w / 2, 0), panelPoint(p, p.w / 2, p.h), panelPoint(p, -p.w / 2, p.h), panelPoint(p, 0, p.h)];
      var xs = [], ys = [], front = true;
      for (var j = 0; j < pts.length; j++) {
        var c = project(vp, pts[j]);
        if (c[2] <= 0) front = false;
        xs.push((c[0] * 0.5 + 0.5) * cssW);
        ys.push((0.5 - c[1] * 0.5) * cssH);
      }
      return { left: Math.min.apply(null, xs), right: Math.max.apply(null, xs), top: Math.min.apply(null, ys), bottom: Math.max.apply(null, ys), front: front, alpha: p.alpha, index: i, swap: !!p.swap };
    }
    function focusRect() {
      var r = panelRect(focusIdx);
      if (!r) return null;
      var center = toScreen([0, 0, 0]);
      r.ringX = center.x; r.ringY = center.y; r.settled = settledIdx === focusIdx;
      return r;
    }

    /* ---- context loss ---- */
    function onLost(e) {
      e.preventDefault();
      lost = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      emit('lost');
    }
    function onRestored() {
      lost = false;
      try { initGL(); res.fbW = res.fbH = 0; resize(); emit('restored'); kick(); }
      catch (err) { emit('lost'); }
    }
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    try { initGL(); } catch (err) {
      if (window.console) console.warn('LoopStage init failed:', err && err.message);
      running = false;
      inputEl.removeEventListener('pointerdown', onDown);
      inputEl.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      return null;
    }
    resize();
    var ro = null;
    // resizing clears the canvas, so it happens at the start of the next frame, right before that frame draws
    var needResize = false;
    function onResize() { needResize = true; dirty = true; kick(); }
    // a zoom or a move to another screen changes devicePixelRatio without resizing the canvas
    var dprMq = null;
    function onDpr() { watchDpr(); onResize(); }
    function watchDpr() {
      if (!window.matchMedia) return;
      if (dprMq) { if (dprMq.removeEventListener) dprMq.removeEventListener('change', onDpr); else if (dprMq.removeListener) dprMq.removeListener(onDpr); }
      dprMq = window.matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
      if (dprMq.addEventListener) dprMq.addEventListener('change', onDpr); else if (dprMq.addListener) dprMq.addListener(onDpr);
    }
    watchDpr();
    if ('ResizeObserver' in window) { ro = new ResizeObserver(onResize); ro.observe(canvas); }
    else window.addEventListener('resize', onResize);
    for (var u0 = 0; u0 < n; u0++) panels[u0].uc = ucFor(panels[u0], shiftOf(phi));
    buildCamera();
    syncVideos();
    kick();

    return {
      count: n,
      radius: R,
      length: LEN,
      state: S,
      panel: P,
      on: function (type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
      invalidate: function () { dirty = true; kick(); },
      focus: function (i, how) { focus(i, how); },
      next: function () { focus(nextPresent(focusIdx, 1)); },
      prev: function () { focus(nextPresent(focusIdx, -1)); },
      index: function () { return focusIdx; },
      // the spin (S.spin) that brings panel i to the front mark, continuing from the current spin
      spinFor: function (i) { return S.spin + wrapL(-panels[i].arc - shiftOf(phi), LEN) / R0; },
      // strip geometry for a hypothetical slot: its distance from the front mark and whether it is in front of the camera
      slotU: function (i) { return panels[i] ? panels[i].uc : 0; },
      shOf: function (i) {
        if (!panels[i]) return 0;
        var a = panels[i].arc, lo = 0, hi = CORE;
        if (a < panels[0].arc) a += LEN;
        for (var it = 0; it < 30; it++) { var mid = (lo + hi) / 2; if (arcAt(mid) < a) lo = mid; else hi = mid; }
        return (lo + hi) / 2;
      },
      len: function () { return LEN; },
      rad: function () { return R; },
      insertSlot: INS,
      setPaused: function (v) {
        paused = !!v;
        if (!paused) { mediaAllowed = userMedia || (!opts.postersOnly && !reduceMotion); holdUntil = Math.max(holdUntil, wall + 1.5); }
        autoClock = 0;
        syncVideos();
        dirty = true;
        kick();
      },
      isPaused: function () { return paused; },
      // user gesture "Play clips": lifts postersOnly / refused autoplay; must run inside the click handler
      setMedia: function (v) {
        opts.postersOnly = !v;
        userMedia = !!v;
        mediaAllowed = !!v;
        autoplayRefused = false;
        if (v) paused = false;
        autoClock = 0;
        syncVideos();
        dirty = true;
        kick();
      },
      setVideoHold: function (v) {
        var next = !!v;
        if (next === videoHold) return;
        videoHold = next;
        syncVideos();
        dirty = true;
        kick();
      },
      hold: function (sec) { holdUntil = Math.max(holdUntil, wall + (sec || 9)); },
      release: function (sec) { holdUntil = wall + (sec === undefined ? 2 : sec); },
      setInspect: function (v) { inspect = v ? 1 : 0; holdUntil = Math.max(holdUntil, wall + 9); dirty = true; kick(); },
      setAlt: setAlt,
      // swap slot i to another item (same develop sweep as content sets); null restores its base item
      swapItem: function (i, item) { if (panels[i]) { swapTo(panels[i], item || panels[i].base); kick(); } },
      item: function (i) { return panels[i] ? panels[i].item : null; },
      project: toScreen,
      panelRect: panelRect,
      tokens: function () { return tokenPos.map(toScreen); },
      core: function () {
        var z = R - R / Math.max(0.05, clamp(S.curl, 0.05, 1));
        return toScreen([0, S.coreY, Math.max(-6, z)]);
      },
      // a point on the film track at arc u (0 = the front mark), d = offset outward, y = height
      trackPoint: function (u, d, y) {
        var k = kCurv(), c = curveP(u, k), a = k * u;
        return toScreen([c[0] + Math.sin(a) * (d || 0), y || 0, c[2] + Math.cos(a) * (d || 0)]);
      },
      autoplayRefused: function () { return autoplayRefused; },
      resize: onResize,
      destroy: function () {
        running = false;
        if (rafId) cancelAnimationFrame(rafId);
        if (ro) ro.disconnect(); else window.removeEventListener('resize', onResize);
        if (dprMq) { if (dprMq.removeEventListener) dprMq.removeEventListener('change', onDpr); else if (dprMq.removeListener) dprMq.removeListener(onDpr); }
        document.removeEventListener('visibilitychange', onVis);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        panels.forEach(function (p) { if (p.video) { p.video.pause(); p.video.removeAttribute('src'); p.video.load(); } });
      }
    };
  }

  window.LoopStage = { create: create };
})();
