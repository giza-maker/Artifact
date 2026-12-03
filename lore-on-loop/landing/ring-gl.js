/* Lore on Loop — "The Loop" WebGL cinema ring (raw WebGL1, no library).
   - Mixed-format panels (9:16 tall, 16:9 wide) laid out by arc length on one ring
   - Curved panels that bend into a zoetrope drum with spin velocity, chromatic split, film billow
   - Depth fog sampled from the low-res tungsten backdrop, glossy lacquer floor with reflections,
     a 35mm film-track loop with sprocket holes, gold pool of light under the focused panel
   - Inertial drag + snap, click/hover picking, autoplay that advances when the focused clip loops,
     scroll "crane" that lifts the camera until the ring reads as a loop seen from above
   - Adaptive resolution, context-loss recovery, reduced-motion & pause support
   window.LoopRing.create(canvas, items, opts) -> controller | null */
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
  var TAU = Math.PI * 2;
  function wrap(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* --------------------------------------------------------------- shaders */
  var QUAD_VS = 'attribute vec2 a_p; varying vec2 v_uv; void main(){ v_uv = a_p * 0.5 + 0.5; gl_Position = vec4(a_p, 0.0, 1.0); }';

  var BG_FS = [
    'precision mediump float;',
    'varying vec2 v_uv;',
    'uniform vec2 u_res; uniform float u_time; uniform vec2 u_mouse; uniform float u_energy; uniform float u_warm;',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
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
    '  vec3 base = vec3(0.026, 0.029, 0.042);',
    '  vec3 indigo = mix(vec3(0.10, 0.14, 0.27), vec3(0.19, 0.12, 0.09), u_warm);',
    '  vec3 gold = vec3(0.95, 0.69, 0.26);',
    '  vec3 col = mix(base, indigo, clamp(f*0.82, 0.0, 1.0));',
    '  col += gold * pow(clamp(f*core*1.45, 0.0, 1.0), 2.15) * (0.5 + 0.5*u_energy);',
    '  col *= 1.0 - 0.5*smoothstep(0.35, 1.3, length(uv*vec2(0.8, 1.0)));',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var BLIT_FS = [
    'precision mediump float;',
    'varying vec2 v_uv; uniform sampler2D u_tex; uniform float u_time;',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
    'void main(){',
    '  vec3 c = texture2D(u_tex, v_uv).rgb;',
    '  c += (hash(gl_FragCoord.xy + fract(u_time)*61.0) - 0.5) * (2.0/255.0);',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'
  ].join('\n');

  // Vertex-stage uniforms use names distinct from fragment-stage ones (precisions must match across stages).
  var PANEL_VS = [
    'attribute vec2 a_p;',
    'uniform mat4 u_vp; uniform vec3 u_eye;',
    'uniform float u_theta; uniform float u_R; uniform float u_vw; uniform float u_vh; uniform float u_y0;',
    'uniform float u_bend; uniform float u_pad; uniform float u_vmirror; uniform float u_pop; uniform float u_billow;',
    'varying vec2 v_local; varying float v_depth;',
    'void main(){',
    '  float lx = mix(-u_pad, u_vw + u_pad, a_p.x);',
    '  float ly = mix(-u_pad, u_vh + u_pad, a_p.y);',
    '  float s = lx - 0.5*u_vw;',
    '  float rr = u_R + u_pop + u_billow*sin(3.14159*clamp(ly/u_vh, 0.0, 1.0));',
    '  float th = u_theta + s / rr;',
    '  vec3 curved = vec3(rr*sin(th), 0.0, rr*cos(th));',
    '  vec3 flatP = vec3(rr*sin(u_theta) + s*cos(u_theta), 0.0, rr*cos(u_theta) - s*sin(u_theta));',
    '  vec3 p = mix(flatP, curved, u_bend);',
    '  p.y = u_y0 + ly;',
    '  if (u_vmirror > 0.5) p.y = -p.y;',
    '  v_local = vec2(lx, ly);',
    '  v_depth = distance(p, u_eye);',
    '  gl_Position = u_vp * vec4(p, 1.0);',
    '}'
  ].join('\n');

  var PANEL_FS = [
    'precision mediump float;',
    'varying vec2 v_local; varying float v_depth;',
    'uniform sampler2D u_tex; uniform sampler2D u_tex2; uniform sampler2D u_bgTex;',
    'uniform float u_w; uniform float u_h; uniform float u_corner; uniform float u_aa;',
    'uniform float u_focus; uniform float u_vel; uniform float u_mirror; uniform float u_mix;',
    'uniform float u_ready; uniform vec4 u_tA; uniform vec4 u_tB; uniform vec2 u_screen;',
    'uniform float u_fogNear; uniform float u_fogFar; uniform float u_time; uniform float u_glowAmt;',
    'float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }',
    'vec3 samp(sampler2D t, vec2 uv, float ca, float blur){',
    '  if (blur > 0.0) {',
    '    vec3 c = texture2D(t, uv + vec2(blur, 0.0)).rgb + texture2D(t, uv - vec2(blur, 0.0)).rgb;',
    '    c += texture2D(t, uv + vec2(0.0, blur)).rgb + texture2D(t, uv - vec2(0.0, blur)).rgb;',
    '    return c * 0.25;',
    '  }',
    '  return vec3(texture2D(t, uv + vec2(ca, 0.0)).r, texture2D(t, uv).g, texture2D(t, uv - vec2(ca, 0.0)).b);',
    '}',
    'void main(){',
    '  vec2 half_ = 0.5*vec2(u_w, u_h);',
    '  float d = sdRR(v_local - half_, half_, u_corner);',
    '  float inside = 1.0 - smoothstep(-u_aa, u_aa, d);',
    '  bool mir = u_mirror > 0.5;',
    '  bool front = mir ? !gl_FrontFacing : gl_FrontFacing;',
    '  vec2 uv = clamp(v_local / vec2(u_w, u_h), 0.0, 1.0);',
    '  if (!front) uv.x = 1.0 - uv.x;',
    '  float ca = mir ? 0.0 : u_vel * 0.010 * (uv.x - 0.5) * 2.0;',
    '  float blur = mir ? 0.012 : 0.0;',
    '  vec3 tex = samp(u_tex, uv*u_tA.xy + u_tA.zw, ca, blur);',
    '  if (u_mix > 0.0) tex = mix(tex, samp(u_tex2, uv*u_tB.xy + u_tB.zw, ca, blur), u_mix);',
    '  vec3 ph = vec3(0.05, 0.055, 0.075) + vec3(0.05, 0.04, 0.02)*uv.y;',
    '  vec3 col = mix(ph, tex, u_ready);',
    '  col = col*0.95 + vec3(0.010, 0.010, 0.016);',
    '  float inner = smoothstep(0.0, -0.28*min(u_w, u_h), d);',
    '  col *= mix(0.74, 1.0, inner);',
    '  if (!front) { float l = dot(col, vec3(0.299, 0.587, 0.114)); col = vec3(l)*vec3(0.30, 0.27, 0.22); }',
    '  vec3 bgc = texture2D(u_bgTex, gl_FragCoord.xy / u_screen).rgb * 1.15;',
    '  float fog = smoothstep(u_fogNear, u_fogFar, v_depth) * 0.82;',
    '  col = mix(col, bgc, fog);',
    '  vec3 gold = vec3(0.949, 0.722, 0.294);',
    '  float rim = (1.0 - smoothstep(u_aa*0.5, u_aa*1.7 + 0.002, abs(d + u_aa*1.2))) * mix(0.10, 0.95, u_focus) * (1.0 - fog);',
    '  col = mix(col, gold, rim);',
    '  float glow = (d > 0.0) ? exp(-d*20.0) * smoothstep(0.118, 0.03, d) * u_focus * u_glowAmt * (0.34 + 0.06*sin(u_time*1.6)) : 0.0;',
    '  float a = max(inside, rim);',
    '  float ghost = front ? 1.0 : 0.7;',
    '  float fade = 1.0;',
    '  if (mir) { fade = 0.30 * exp(-v_local.y * 3.2 / u_h); glow *= 0.35; }',
    '  vec3 rgb = col*a*fade*ghost + gold*glow*fade;',
    '  gl_FragColor = vec4(rgb, a*fade*ghost);',
    '}'
  ].join('\n');

  var FLOOR_VS = [
    'attribute vec2 a_p;',
    'uniform mat4 u_vp; uniform float u_vsize;',
    'varying vec2 v_xz;',
    'void main(){ v_xz = a_p * u_vsize; gl_Position = u_vp * vec4(v_xz.x, 0.0, v_xz.y, 1.0); }'
  ].join('\n');

  var FLOOR_FS = [
    'precision mediump float;',
    'varying vec2 v_xz;',
    'uniform float u_R; uniform float u_phi; uniform float u_track; uniform float u_poolW; uniform float u_size;',
    'float wrapA(float a){ return mod(a + 3.14159265, 6.2831853) - 3.14159265; }',
    'void main(){',
    '  float r = length(v_xz);',
    '  float ang = atan(v_xz.x, v_xz.y);',
    '  vec3 gold = vec3(0.949, 0.722, 0.294);',
    '  float a = mix(0.5, 0.86, smoothstep(0.4*u_R, 2.4*u_R, r)) * smoothstep(u_size, u_size*0.72, r);',
    '  a = min(1.0, a + 0.26*exp(-(r - u_R)*(r - u_R)*60.0) * smoothstep(u_size, u_size*0.72, r));',
    '  vec3 base = vec3(0.027, 0.031, 0.043);',
    /* 35mm film track: two rails + sprocket holes that travel with the ring */
    '  float r1 = u_R + 0.13; float r2 = u_R + 0.29;',
    '  float t = (r - r1) / (r2 - r1);',
    '  float arc = wrapA(ang - u_phi) * (u_R + 0.21);',
    '  float rails = exp(-pow((r - r1)*150.0, 2.0)) + exp(-pow((r - r2)*150.0, 2.0));',
    '  float cell = fract(arc / 0.075);',
    '  float holeX = smoothstep(0.18, 0.27, cell) * smoothstep(0.63, 0.54, cell);',
    '  float holeY = smoothstep(0.06, 0.12, t) * smoothstep(0.25, 0.19, t) + smoothstep(0.75, 0.81, t) * smoothstep(0.94, 0.88, t);',
    '  float holes = holeX * holeY;',
    '  float frontness = smoothstep(-0.3, 1.0, cos(ang));',
    '  float trackI = u_track * mix(0.35, 1.0, frontness);',
    '  float pool = exp(-(pow(v_xz.x/u_poolW, 2.0) + pow((v_xz.y - u_R)*2.4, 2.0)));',
    '  float edge = smoothstep(u_size, u_size*0.8, r);',
    '  vec3 rgb = base*a + (gold*(rails*0.85 + holes*0.5)*trackI + gold*pool*0.16)*edge;',
    '  gl_FragColor = vec4(rgb, a);',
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

    /* ---- layout: arc-length ring of mixed formats ---- */
    var GAP = 0.14, LIFT = 0.03;
    var panels = items.map(function (it, i) {
      var asp = it.aspect || 1;
      var w, h;
      if (asp < 1) { h = 1; w = asp; } else { w = Math.min(1.333, 0.75 * asp); h = w / asp; }
      return {
        item: it, i: i, w: w, h: h, offset: 0,
        tex: null, tex2: null, texW: 1, texH: 1, tex2W: 1, tex2H: 1, ready: 0,
        video: null, videoWanted: false, videoShowing: false, frameDirty: false, lastTime: -1, lastLoopT: 0,
        stills: null, stillIdx: 0, stillT: 0, mix: 0, images: [], hover: 0, focusAmt: 0
      };
    });
    var circumference = 0;
    panels.forEach(function (p) { circumference += p.w + GAP; });
    var R = circumference / TAU;
    var acc = 0;
    panels.forEach(function (p) { p.offset = (acc + p.w / 2) / R; acc += p.w + GAP; });
    var n = panels.length;

    /* ---- GL resources (rebuilt after context restore) ---- */
    var res = {};
    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('shader: ' + gl.getShaderInfoLog(sh));
      return sh;
    }
    function program(vs, fs, uniforms) {
      var p = gl.createProgram();
      gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, 'a_p');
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
    function initGL() {
      res.bg = program(QUAD_VS, BG_FS, ['u_res', 'u_time', 'u_mouse', 'u_energy', 'u_warm']);
      res.blit = program(QUAD_VS, BLIT_FS, ['u_tex', 'u_time']);
      res.panel = program(PANEL_VS, PANEL_FS, ['u_vp', 'u_eye', 'u_theta', 'u_R', 'u_vw', 'u_vh', 'u_y0', 'u_bend', 'u_pad', 'u_vmirror', 'u_pop', 'u_billow',
        'u_tex', 'u_tex2', 'u_bgTex', 'u_w', 'u_h', 'u_corner', 'u_aa', 'u_focus', 'u_vel', 'u_mirror', 'u_mix', 'u_ready', 'u_tA', 'u_tB', 'u_screen',
        'u_fogNear', 'u_fogFar', 'u_time', 'u_glowAmt']);
      res.floor = program(FLOOR_VS, FLOOR_FS, ['u_vp', 'u_vsize', 'u_size', 'u_R', 'u_phi', 'u_track', 'u_poolW']);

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

      res.fbTex = makeTex();
      res.fb = gl.createFramebuffer();
      res.fbW = res.fbH = 0;

      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enableVertexAttribArray(0);

      panels.forEach(function (p) {
        p.tex = makeTex();
        p.tex2 = makeTex();
        p.ready = 0;
        p.lastTime = -1;
        p.videoShowing = !!(p.video && !p.video.paused);
        if (p.stills) {
          var a = p.images[p.stillIdx], b = p.images[(p.stillIdx + 1) % p.images.length];
          if (a && a.complete && a.naturalWidth) upload(p, a, false);
          if (b && b.complete && b.naturalWidth) upload(p, b, true);
        } else if (p.images[0] && p.images[0].complete && p.images[0].naturalWidth) upload(p, p.images[0], false);
        p.frameDirty = p.videoShowing;
      });
    }

    function upload(p, src, second) {
      if (gl.isContextLost() || !p.tex) return;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, second ? p.tex2 : p.tex);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        var w = src.videoWidth || src.naturalWidth || src.width || 1;
        var h = src.videoHeight || src.naturalHeight || src.height || 1;
        if (second) { p.tex2W = w; p.tex2H = h; } else { p.texW = w; p.texH = h; p.ready = 1; }
        dirty = true;
      } catch (e) { /* not decodable yet */ }
    }

    /* ---- media ---- */
    var loadedCount = 0, totalImages = 0;
    panels.forEach(function (p) {
      var list = p.item.stills && p.item.stills.length ? p.item.stills : [p.item.poster];
      if (p.item.stills && p.item.stills.length > 1) p.stills = list;
      totalImages++;
      list.forEach(function (src, k) {
        var img = new Image();
        img.decoding = 'async';
        img.onload = function () {
          if (k === 0) { loadedCount++; if (loadedCount === totalImages) emit('ready'); }
          if (p.stills) {
            if (k === p.stillIdx) upload(p, img, false);
            else if (k === (p.stillIdx + 1) % list.length) upload(p, img, true);
          } else if (!p.videoShowing) upload(p, img, false);
          kick();
        };
        img.onerror = function () { if (k === 0) { loadedCount++; if (loadedCount === totalImages) emit('ready'); } };
        img.src = src;
        p.images[k] = img;
      });
    });

    function ensureVideo(p) {
      if (p.video || !p.item.video) return p.video;
      var v = document.createElement('video');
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
      v.src = (opts.smallVideo && p.item.videoSm) ? p.item.videoSm : p.item.video;
      var onFrame = function () {
        p.frameDirty = true;
        dirty = true;
        if (p.videoWanted) { v.requestVideoFrameCallback(onFrame); kick(); }
      };
      v.addEventListener('playing', function () {
        p.videoShowing = true;
        if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(onFrame);
        kick();
      });
      v.addEventListener('timeupdate', function () {
        var t = v.currentTime;
        if (p.i === focusIdx && t + 0.25 < p.lastLoopT) emit('loop', p.i);
        p.lastLoopT = t;
      });
      if (opts.videoHost) opts.videoHost.appendChild(v);
      p.video = v;
      return v;
    }
    var mediaAllowed = !reduceMotion && !opts.postersOnly;
    var autoplayRefused = false;
    function syncVideos() {
      var want = {};
      if (mediaAllowed && !paused && visible && !docHidden && scrollP < 0.92) {
        want[focusIdx] = true;
        want[(focusIdx + 1) % n] = true;
        if (!coarse && !lite) want[(focusIdx - 1 + n) % n] = true;
      }
      panels.forEach(function (p, i) {
        var w = !!want[i] && !!p.item.video;
        p.videoWanted = w;
        if (w) {
          var v = ensureVideo(p);
          if (v.paused) {
            var pr = v.play();
            if (pr && pr.catch) pr.catch(function () { autoplayRefused = true; emit('autoplay-refused'); });
          }
        } else if (p.video && !p.video.paused) {
          p.video.pause();
        }
      });
    }

    /* ---- state ---- */
    var startIdx = opts.start || 0;
    var phi = -panels[startIdx].offset;
    var phiVel = 0;
    var target = phi;
    var focusIdx = startIdx;
    var settledIdx = -1;
    var dragging = false;
    var pointerNX = 0.5, pointerNY = 0.5, parX = 0, parY = 0, hoverIdx = -1;
    var scrollP = 0, scrollS = 0, wasCraning = false;
    var energy = 0;
    var warm = panels[startIdx].item.warm ? 1 : 0, warmTarget = warm;
    var visible = true, docHidden = !!document.hidden;
    var running = true;
    var paused = !!opts.startPaused || reduceMotion;
    var dirty = true;
    var lost = false;
    var vp = null, eye = [0, 0, 3], camD = 3;
    var cssW = 1, cssH = 1, dpr = 1, quality = 1;
    var dprCap = opts.dprCap || (coarse ? 1.75 : 2);
    var lastNow = performance.now(), timeSec = 0, wall = 0;
    var autoClock = 0, holdUntil = opts.idleDelay === undefined ? 4 : opts.idleDelay;
    var inspect = 0, inspectS = 0;

    function nearestIndexAt(ph) {
      var best = 0, bestD = 1e9;
      for (var i = 0; i < n; i++) {
        var d = Math.abs(wrap(ph + panels[i].offset));
        if (d < bestD) { bestD = d; best = i; }
      }
      return best;
    }
    function targetFor(i, fromPhi) { return fromPhi + wrap(-panels[i].offset - fromPhi); }
    function focus(i, how) {
      i = ((i % n) + n) % n;
      target = targetFor(i, phi);
      if (how === 'instant' || reduceMotion) { phi = target; phiVel = 0; }
      if (how !== 'auto') holdUntil = wall + 9;
      autoClock = 0;
      dirty = true;
      kick();
    }

    /* ---- sizing ---- */
    function resize() {
      var r = canvas.getBoundingClientRect();
      cssW = Math.max(1, r.width);
      cssH = Math.max(1, r.height);
      dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, dprCap) * quality);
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

    /* ---- camera ---- */
    function fov() { return (cssW / cssH < 0.8 ? 34 : 28) * Math.PI / 180; }
    function frameBox() {
      // opts.frame(cssW, cssH) -> { cx, floor, maxW, maxH } in CSS px: the focused panel's bottom sits on `floor`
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
        var ds = Math.abs(wrap(phi + panels[i].offset)) * R;
        var wgt = Math.exp(-Math.pow(ds / 0.45, 2)) + 1e-6;
        sw += wgt; sd += wgt * distFor(panels[i], box, fv);
      }
      return sd / sw;
    }
    function buildCamera() {
      var box = frameBox();
      var fv = fov();
      var asp = cssW / cssH;
      var s = reduceMotion ? 0 : scrollS;
      camD = blendedDist(box, fv) * (1 - inspectS * 0.26);
      var fp = panels[focusIdx];
      var midY = LIFT + 0.5 * fp.h;
      var pitch0 = -4 * Math.PI / 180;
      var e0 = [parX * 0.16, midY + 0.08 + parY * 0.06, R + camD];
      var c0 = [e0[0] * 0.2, e0[1] + Math.tan(pitch0) * (R + camD), 0];
      var ringR = R + 0.34;
      var fitH = ringR * 1.2 / Math.tan(fv / 2);
      var fitW = ringR * 1.15 / (Math.tan(fv / 2) * asp);
      var dist1 = Math.max(fitH, fitW, (R + camD) * 1.25);
      var pitch1 = 52 * Math.PI / 180;
      var e1 = [0, Math.sin(pitch1) * dist1, Math.cos(pitch1) * dist1];
      var k = s * s * (3 - 2 * s);
      eye = [lerp(e0[0], e1[0], k), lerp(e0[1], e1[1], k), lerp(e0[2], e1[2], k)];
      var center = [lerp(c0[0], 0, k), lerp(c0[1], 0, k), lerp(c0[2], 0, k)];
      var view = lookAt(eye, center, [0, 1, 0]);
      var proj = perspective(fv, asp, 0.05, 80);
      // lens shift: the focused panel's bottom-centre lands on (box.cx, box.floor); fades out while craning
      var m = mul(proj, view);
      var bc = project(m, [0, LIFT, R + 0.07]);
      var tx = (box.cx / cssW) * 2 - 1, ty = 1 - (box.floor / cssH) * 2;
      var shift = 1 - k;
      proj[8] -= (tx - bc[0]) * shift;
      proj[9] -= (ty - bc[1]) * shift;
      if (box.craneY !== undefined) proj[9] -= ((1 - (box.craneY / cssH) * 2)) * k;
      vp = mul(proj, view);
    }

    /* ---- picking ---- */
    function currentBend() {
      if (reduceMotion) return 0.25;
      return clamp(0.2 + energy * 0.75 + scrollS * 0.8, 0, 1);
    }
    function popFor(p) { return 0.07 * p.focusAmt * (1 - scrollS); }
    function ringPoint(p, th, s, y) {
      var bend = currentBend();
      var rr = R + popFor(p);
      var a = th + s / rr;
      var cx = rr * Math.sin(a), cz = rr * Math.cos(a);
      var fx = rr * Math.sin(th) + s * Math.cos(th), fz = rr * Math.cos(th) - s * Math.sin(th);
      return [fx + (cx - fx) * bend, y, fz + (cz - fz) * bend];
    }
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
        var th = phi + p.offset;
        if (Math.cos(th) < -0.2) continue;
        var hit = false;
        for (var s = 0; s < 8 && !hit; s++) {
          var sa = (s / 8) * p.w - p.w / 2, sb = ((s + 1) / 8) * p.w - p.w / 2;
          var q = [project(vp, ringPoint(p, th, sa, LIFT)), project(vp, ringPoint(p, th, sb, LIFT)),
            project(vp, ringPoint(p, th, sb, LIFT + p.h)), project(vp, ringPoint(p, th, sa, LIFT + p.h))];
          if (q[0][2] <= 0 || q[1][2] <= 0 || q[2][2] <= 0 || q[3][2] <= 0) continue;
          if (pointInQuad(nx, ny, q)) hit = true;
        }
        if (hit) {
          var depth = -Math.cos(th);
          if (depth < bestDepth) { bestDepth = depth; best = i; }
        }
      }
      return best;
    }

    /* ---- input ---- */
    var downX = 0, downY = 0, downT = 0, lastX = 0, lastMoveT = 0, samples = [], pointerId = null, axis = '';
    function pxPerRad() {
      var f = (cssH / 2) / Math.tan(fov() / 2);
      return (R * f) / Math.max(0.5, camD);
    }
    function onDown(e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (scrollS > 0.3) return;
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
        var cx = e.clientX, cy = e.clientY;
        hoverRaf = requestAnimationFrame(function () {
          hoverRaf = 0;
          var rr = canvas.getBoundingClientRect();
          var inside = cx >= rr.left && cx <= rr.right && cy >= rr.top && cy <= rr.bottom;
          var h = inside && scrollS < 0.3 && !(opts.blockHover && opts.blockHover(cx, cy)) ? pickAt(cx, cy) : -1;
          if (h !== hoverIdx) { hoverIdx = h; canvas.style.cursor = h >= 0 ? 'pointer' : ''; dirty = true; kick(); }
        });
      }
      if (pointerId === null || e.pointerId !== pointerId) return;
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
        holdUntil = wall + 9;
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
        target = targetFor(nearestIndexAt(rest), rest);
        holdUntil = wall + 9;
        autoClock = 0;
        emit('drag', false);
      } else if (!cancelled && Math.abs(e.clientX - downX) < 8 && Math.abs(e.clientY - downY) < 8 && now - downT < 600) {
        var hit = pickAt(e.clientX, e.clientY);
        if (hit >= 0) {
          if (hit === focusIdx) emit('activate', hit);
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
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 1.5 || scrollS > 0.3) return;
      e.preventDefault();
      phi -= e.deltaX / pxPerRad();
      target = phi;
      holdUntil = wall + 9;
      clearTimeout(wheelT);
      wheelT = setTimeout(function () { target = targetFor(nearestIndexAt(phi), phi); dirty = true; kick(); }, 140);
      dirty = true;
      kick();
    }
    function onLeave() { if (hoverIdx !== -1) { hoverIdx = -1; canvas.style.cursor = ''; dirty = true; kick(); } }
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('pointerleave', onLeave);

    /* ---- visibility ---- */
    var io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (entries) {
        visible = entries[entries.length - 1].isIntersecting;
        syncVideos();
        if (visible) { lastNow = performance.now(); kick(); }
      }, { threshold: 0 });
      io.observe(canvas);
    }
    function onVis() { docHidden = document.hidden; syncVideos(); if (!docHidden) { lastNow = performance.now(); kick(); } }
    document.addEventListener('visibilitychange', onVis);

    /* ---- adaptive quality: steps down on sustained slow frames, never back up ---- */
    var frameAvg = 16, frames = 0;
    function adapt(dt) {
      frameAvg = frameAvg * 0.95 + dt * 1000 * 0.05;
      frames++;
      if (frames > 90 && frameAvg > 24 && quality > 0.6) {
        quality = Math.max(0.6, quality - 0.15);
        frames = 0;
        if (quality <= 0.75 && !lite) { lite = true; syncVideos(); }
        resize();
        emit('quality', quality);
      }
    }

    /* ---- frame loop ---- */
    var rafId = 0;
    function kick() { if (!rafId && running && !lost) rafId = requestAnimationFrame(frame); }
    var drawOrder = panels.slice();
    var bgAge = 1e9;

    function frame(now) {
      rafId = 0;
      if (!running || lost) return;
      var dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      if (!visible || docHidden) return; // observers kick the loop again
      wall += dt;
      if (!paused) timeSec += dt;

      // scroll crane (smoothed)
      var sTarget = reduceMotion ? 0 : scrollP;
      scrollS += (sTarget - scrollS) * Math.min(1, dt * 9);
      if (Math.abs(sTarget - scrollS) < 0.0005) scrollS = sTarget;
      var craning = scrollS > 0.02;
      if (wasCraning && !craning) { target = targetFor(nearestIndexAt(phi), phi); holdUntil = wall + 3; }
      wasCraning = craning;
      inspectS += (inspect - inspectS) * Math.min(1, dt * 5);

      // autoplay "on loop": advance after the focused clip completes a loop, else after its dwell
      if (!paused && !dragging && pointerId === null && wall > holdUntil && !craning && !inspect) {
        autoClock += dt;
        var fp = panels[focusIdx];
        var dwell = fp.item.dwell || 6.2;
        var videoDriven = fp.video && fp.videoShowing && !fp.video.paused;
        if ((!videoDriven && autoClock > dwell) || autoClock > dwell + 3.5) { autoClock = 0; focus(focusIdx + 1, 'auto'); }
      }

      // ring physics
      if (craning) {
        if (!reduceMotion && !dragging && !paused) phi += 0.12 * dt * smooth(0.02, 0.4, scrollS);
        target = phi; phiVel *= 0.9;
      } else if (!dragging) {
        if (reduceMotion) { phi = target; phiVel = 0; }
        else {
          var w = 8.5;
          var a = w * w * (target - phi) - 2 * w * phiVel;
          phiVel += a * dt;
          phi += phiVel * dt;
          if (Math.abs(target - phi) < 2e-4 && Math.abs(phiVel) < 2e-3) { phi = target; phiVel = 0; }
        }
      } else {
        var sNow = 0;
        samples.forEach(function (sm) { sNow += sm[1]; });
        phiVel = samples.length ? sNow / Math.max(0.016, (now - samples[0][0]) / 1000) : 0;
      }
      var eTarget = reduceMotion ? 0 : clamp(Math.abs(phiVel) / 4, 0, 1);
      energy += (eTarget - energy) * Math.min(1, dt * 6);

      // focus tracking
      var fi = nearestIndexAt(phi);
      if (fi !== focusIdx) {
        focusIdx = fi;
        warmTarget = panels[fi].item.warm ? 1 : 0;
        emit('focus', fi);
        syncVideos();
      }
      var settled = !dragging && !craning && Math.abs(target - phi) < 0.003 && Math.abs(phiVel) < 0.04;
      if (settled && settledIdx !== fi) {
        settledIdx = fi;
        autoClock = 0;
        var fvid = panels[fi].video;
        if (fvid && !reduceMotion && fvid.readyState >= 1) { try { fvid.currentTime = 0; } catch (err) { /* noop */ } panels[fi].lastLoopT = 0; }
        emit('settle', fi);
      }
      if (!settled) settledIdx = -1;
      warm += (warmTarget - warm) * Math.min(1, dt * 1.4);

      // per-panel focus (with hover lift) and still crossfades
      for (var i = 0; i < n; i++) {
        var p = panels[i];
        var ad = Math.abs(wrap(phi + p.offset));
        var halfA = (p.w / 2 + GAP) / R;
        var fa = 1 - smooth(halfA * 0.25, halfA * 1.1, ad);
        p.hover += ((i === hoverIdx && i !== focusIdx ? 1 : 0) - p.hover) * Math.min(1, dt * 10);
        p.focusAmt = Math.max(fa, p.hover * 0.32) * (1 - smooth(0.0, 0.5, scrollS) * 0.8);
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
            if (nxt && nxt.complete && nxt.naturalWidth) upload(p, nxt, true);
          }
        }
      }

      var px = opts.parallax ? (pointerNX - 0.5) : 0, py = opts.parallax ? (pointerNY - 0.5) : 0;
      parX += (px - parX) * Math.min(1, dt * 2.5);
      parY += (py - parY) * Math.min(1, dt * 2.5);
      buildCamera();

      // video frames -> textures
      for (var j = 0; j < n; j++) {
        var q = panels[j];
        if (q.video && q.videoWanted && q.videoShowing && q.video.readyState >= 2) {
          var ct = q.video.currentTime;
          if (q.frameDirty || (!q.video.requestVideoFrameCallback && ct !== q.lastTime)) {
            q.frameDirty = false;
            q.lastTime = ct;
            upload(q, q.video, false);
          }
        }
      }

      draw(dt);
      adapt(dt);
      emit('frame', focusRect(), { energy: energy, crane: scrollS, settled: settled });

      var moving = !settled || craning || Math.abs(parX - px) > 0.001 || Math.abs(parY - py) > 0.001 ||
        Math.abs(scrollS - sTarget) > 0.0005 || Math.abs(inspectS - inspect) > 0.002 || panels.some(function (pp) { return pp.hover > 0.002 && pp.hover < 0.998; });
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

    function draw(dt) {
      var W = canvas.width, Hh = canvas.height;

      // 1. backdrop into low-res FBO (~30 Hz, every frame while spinning)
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
        gl.uniform1f(res.bg.u.u_time, timeSec);
        gl.uniform2f(res.bg.u.u_mouse, pointerNX, 1 - pointerNY);
        gl.uniform1f(res.bg.u.u_energy, Math.max(energy, scrollS * 0.4));
        gl.uniform1f(res.bg.u.u_warm, warm * 0.55);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }

      // 2. blit backdrop (with dither)
      gl.viewport(0, 0, W, Hh);
      gl.disable(gl.BLEND);
      gl.useProgram(res.blit.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, res.quad);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, res.fbTex);
      gl.uniform1i(res.blit.u.u_tex, 0);
      gl.uniform1f(res.blit.u.u_time, timeSec);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      var bend = currentBend();
      var f = (cssH / 2) / Math.tan(fov() / 2);
      drawOrder.sort(function (a, b) { return Math.cos(phi + a.offset) - Math.cos(phi + b.offset); });

      gl.useProgram(res.panel.p);
      var U = res.panel.u;
      gl.uniformMatrix4fv(U.u_vp, false, new Float32Array(vp));
      gl.uniform3f(U.u_eye, eye[0], eye[1], eye[2]);
      gl.uniform1f(U.u_R, R);
      gl.uniform1f(U.u_y0, LIFT);
      gl.uniform1f(U.u_bend, bend);
      gl.uniform1f(U.u_pad, 0.12);
      gl.uniform1f(U.u_time, timeSec);
      gl.uniform2f(U.u_screen, W, Hh);
      var frontDist = Math.hypot(eye[0], eye[1] - 0.5, eye[2] - R);
      gl.uniform1f(U.u_fogNear, frontDist + 0.15);
      gl.uniform1f(U.u_fogFar, frontDist + 2.2 * R);
      gl.uniform1f(U.u_glowAmt, 1 - smooth(0, 0.5, scrollS));
      gl.uniform1i(U.u_tex, 0);
      gl.uniform1i(U.u_tex2, 1);
      gl.uniform1i(U.u_bgTex, 2);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, res.fbTex);
      var vel = reduceMotion ? 0 : clamp(phiVel / 5, -1, 1);
      gl.uniform1f(U.u_vel, vel);

      function drawPanel(p, mirror) {
        var th = phi + p.offset;
        var c = Math.cos(th);
        var dist = Math.max(0.3, Math.hypot(eye[0] - R * Math.sin(th), eye[1] - (LIFT + p.h / 2), eye[2] - R * c));
        var pxPerUnit = (f / dist) * dpr;
        gl.uniform1f(U.u_theta, th);
        gl.uniform1f(U.u_w, p.w); gl.uniform1f(U.u_h, p.h);
        gl.uniform1f(U.u_vw, p.w); gl.uniform1f(U.u_vh, p.h);
        gl.uniform1f(U.u_mirror, mirror ? 1 : 0); gl.uniform1f(U.u_vmirror, mirror ? 1 : 0);
        gl.uniform1f(U.u_pop, popFor(p));
        gl.uniform1f(U.u_billow, reduceMotion ? 0 : vel * 0.04);
        gl.uniform1f(U.u_corner, 0.03);
        gl.uniform1f(U.u_aa, 1.1 / Math.max(1, pxPerUnit));
        gl.uniform1f(U.u_focus, p.focusAmt);
        gl.uniform1f(U.u_ready, p.ready);
        gl.uniform1f(U.u_mix, p.stills ? p.mix : 0);
        var zoomA = 1, zoomB = 1;
        if (p.stills && !reduceMotion) { zoomA = 1 + 0.06 * Math.min(1, (p.stillT + 3.3) / 6.6); zoomB = 1 + 0.06 * Math.min(1, p.stillT / 6.6) * 0.3; }
        var A = cover(p.texW, p.texH, p.w, p.h, zoomA);
        var B = cover(p.tex2W, p.tex2H, p.w, p.h, zoomB);
        gl.uniform4f(U.u_tA, A[0], A[1], A[2], A[3]);
        gl.uniform4f(U.u_tB, B[0], B[1], B[2], B[3]);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, p.tex);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, p.tex2);
        gl.drawArrays(gl.TRIANGLES, 0, res.meshCount);
      }

      // 3. reflections (mirrored below the floor plane)
      gl.bindBuffer(gl.ARRAY_BUFFER, res.mesh);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      for (var i = 0; i < n; i++) { if (Math.cos(phi + drawOrder[i].offset) > -0.3) drawPanel(drawOrder[i], true); }

      // 4. lacquer floor + 35mm film-track loop
      gl.useProgram(res.floor.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, res.quad);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      var F = res.floor.u;
      var size = R * 3.2;
      gl.uniformMatrix4fv(F.u_vp, false, new Float32Array(vp));
      gl.uniform1f(F.u_vsize, size);
      gl.uniform1f(F.u_size, size);
      gl.uniform1f(F.u_R, R);
      gl.uniform1f(F.u_phi, phi);
      gl.uniform1f(F.u_track, 0.34 + 0.66 * smooth(0.05, 0.7, scrollS) + energy * 0.3);
      gl.uniform1f(F.u_poolW, Math.max(0.35, panels[focusIdx].w * 0.75) * (1 - scrollS * 0.6));
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // 5. panels, back to front
      gl.useProgram(res.panel.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, res.mesh);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      for (var j = 0; j < n; j++) drawPanel(drawOrder[j], false);
    }

    function focusRect() {
      if (!vp) return null;
      var p = panels[focusIdx];
      var th = phi + p.offset;
      var pts = [ringPoint(p, th, -p.w / 2, LIFT), ringPoint(p, th, p.w / 2, LIFT), ringPoint(p, th, p.w / 2, LIFT + p.h), ringPoint(p, th, -p.w / 2, LIFT + p.h)];
      var xs = [], ys = [];
      for (var i = 0; i < 4; i++) {
        var c = project(vp, pts[i]);
        xs.push((c[0] * 0.5 + 0.5) * cssW);
        ys.push((0.5 - c[1] * 0.5) * cssH);
      }
      var center = project(vp, [0, 0, 0]);
      return {
        left: Math.min.apply(null, xs), right: Math.max.apply(null, xs), top: Math.min.apply(null, ys), bottom: Math.max.apply(null, ys),
        ringX: (center[0] * 0.5 + 0.5) * cssW, ringY: (0.5 - center[1] * 0.5) * cssH,
        index: focusIdx, settled: settledIdx === focusIdx
      };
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

    try { initGL(); } catch (err) { if (window.console) console.warn('LoopRing init failed:', err && err.message); return null; }
    resize();
    var ro = null;
    function onResize() { resize(); kick(); }
    if ('ResizeObserver' in window) { ro = new ResizeObserver(onResize); ro.observe(canvas); }
    else window.addEventListener('resize', onResize);
    buildCamera();
    syncVideos();
    kick();

    return {
      count: n,
      radius: R,
      on: function (type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
      focus: function (i) { focus(i); },
      next: function () { focus(focusIdx + 1); },
      prev: function () { focus(focusIdx - 1); },
      index: function () { return focusIdx; },
      setPaused: function (v) {
        paused = !!v;
        if (!paused) { mediaAllowed = !opts.postersOnly; holdUntil = Math.max(holdUntil, wall + 1.5); }
        autoClock = 0;
        syncVideos();
        dirty = true;
        kick();
      },
      isPaused: function () { return paused; },
      // user gesture "Play clips": lifts postersOnly / refused autoplay; must run inside the click handler
      setMedia: function (v) {
        opts.postersOnly = !v;
        mediaAllowed = !!v;
        autoplayRefused = false;
        if (v) paused = false;
        autoClock = 0;
        syncVideos();
        dirty = true;
        kick();
      },
      hold: function (sec) { holdUntil = Math.max(holdUntil, wall + (sec || 9)); },
      release: function (sec) { holdUntil = wall + (sec === undefined ? 2 : sec); },
      setScroll: function (v) {
        var c = clamp(v, 0, 1);
        if (Math.abs(c - scrollP) > 0.0003) {
          var was = scrollP; scrollP = c;
          if ((was >= 0.92) !== (c >= 0.92)) syncVideos();
          dirty = true; kick();
        }
      },
      setInspect: function (v) { inspect = v ? 1 : 0; holdUntil = wall + 9; dirty = true; kick(); },
      autoplayRefused: function () { return autoplayRefused; },
      resize: onResize,
      destroy: function () {
        running = false;
        if (rafId) cancelAnimationFrame(rafId);
        if (ro) ro.disconnect(); else window.removeEventListener('resize', onResize);
        if (io) io.disconnect();
        document.removeEventListener('visibilitychange', onVis);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        panels.forEach(function (p) { if (p.video) { p.video.pause(); p.video.removeAttribute('src'); p.video.load(); } });
      }
    };
  }

  window.LoopRing = { create: create };
})();
