/* Prototype E: Real GPU WebGL Domain-Warped Liquid Tungsten Shader + 360-Deg 3D Inertial Cinema Ring */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* =========================== 1. REAL GPU WEBGL GLSL FRAGMENT SHADER =========================== */
  var glCanvas = document.getElementById('glShaderBg');
  var gl = glCanvas && (glCanvas.getContext('webgl', { antialias: false, depth: false }) ||
    glCanvas.getContext('experimental-webgl'));

  var pointerX = 0.5, pointerY = 0.5, spinEnergy = 0;

  if (gl && !reduceMotion) {
    var vsSrc = 'attribute vec2 a_pos; void main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }';
    var fsSrc = [
      'precision mediump float;',
      'uniform vec2 u_res;',
      'uniform float u_time;',
      'uniform vec2 u_mouse;',
      'uniform float u_spin;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
      'float noise(vec2 p){',
      '  vec2 i = floor(p); vec2 f = fract(p);',
      '  vec2 u = f * f * (3.0 - 2.0 * f);',
      '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),',
      '             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);',
      '}',
      'float fbm(vec2 p){',
      '  float v = 0.0; float a = 0.5;',
      '  for(int i = 0; i < 4; i++){ v += a * noise(p); p *= 2.03; a *= 0.5; }',
      '  return v;',
      '}',
      'void main(){',
      '  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);',
      '  vec2 m = (u_mouse - 0.5) * 0.65;',
      '  float t = u_time * 0.18 + u_spin * 0.35;',
      '  vec2 q = vec2(fbm(uv * 2.2 + vec2(t, -t * 0.6)), fbm(uv * 2.2 + vec2(-t * 0.5, t)));',
      '  vec2 r = vec2(fbm(uv * 2.8 + 1.8 * q + m), fbm(uv * 2.8 + 1.6 * q - m));',
      '  float f = fbm(uv * 2.1 + 1.9 * r);',
      '  float dist = length(uv - m * 0.45);',
      '  float core = smoothstep(0.95, 0.04, dist);',
      '  vec3 base = vec3(0.028, 0.031, 0.045);',
      '  vec3 gold = vec3(0.95, 0.69, 0.26);',
      '  vec3 indigo = vec3(0.11, 0.15, 0.28);',
      '  vec3 col = mix(base, indigo, clamp(f * 0.85, 0.0, 1.0));',
      '  col += gold * pow(clamp(f * core * 1.48, 0.0, 1.0), 2.1) * (0.58 + min(u_spin, 0.5));',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n');

    var compile = function (type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    };
    var vs = compile(gl.VERTEX_SHADER, vsSrc);
    var fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (vs && fs) {
      var prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.useProgram(prog);

      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      var locPos = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(locPos);
      gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

      var uRes = gl.getUniformLocation(prog, 'u_res');
      var uTime = gl.getUniformLocation(prog, 'u_time');
      var uMouse = gl.getUniformLocation(prog, 'u_mouse');
      var uSpin = gl.getUniformLocation(prog, 'u_spin');

      var resizeGl = function () {
        var scale = 0.65;
        glCanvas.width = Math.max(1, Math.round(glCanvas.clientWidth * scale));
        glCanvas.height = Math.max(1, Math.round(glCanvas.clientHeight * scale));
        gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      };
      resizeGl();
      window.addEventListener('resize', resizeGl);

      var startT = performance.now();
      var renderGl = function (now) {
        requestAnimationFrame(renderGl);
        if (window.scrollY > window.innerHeight * 1.1) return;
        gl.uniform2f(uRes, glCanvas.width, glCanvas.height);
        gl.uniform1f(uTime, (now - startT) / 1000);
        gl.uniform2f(uMouse, pointerX, 1.0 - pointerY);
        gl.uniform1f(uSpin, spinEnergy);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      };
      requestAnimationFrame(renderGl);
    }
  }

  /* =========================== 2. 360-DEGREE 3D INERTIAL ORBITAL CINEMA RING =========================== */
  var viewport = document.getElementById('orbitViewport');
  var ring = document.getElementById('orbitRing');
  var hudPrompt = document.getElementById('hudPrompt');
  if (!viewport || !ring) return;

  var cards = Array.prototype.slice.call(ring.querySelectorAll('.orbit-card'));
  var count = cards.length;
  var stepDeg = 360 / count;
  var angle = 0;
  var velocity = reduceMotion ? 0 : -0.14;
  var dragging = false;
  var lastX = 0;
  var currentFront = -1;

  var PROMPTS = [
    '<b>Glass Heir · Ep 01</b>“Lock Sora in her ivory silk blazer &amp; gold lapel pin on the rainy Seoul rooftop.”',
    '<b>Meridian 09 · Scene 01</b>“Track Nadia down the wet twilight station platform in 35mm anamorphic.”',
    '<b>Solaré · Drop 01 → 08</b>“Hold Marcus &amp; the brass carafe locked while shifting morning sun into twilight.”',
    '<b>Glass Heir · Ep 38</b>“37 episodes later — Julian catches the closing brass elevator door in identical wardrobe.”',
    '<b>Rain City · Veo 3.1 Take</b>“Attach incoming external video Takes beside your active frame before approving.”',
    '<b>Beta Baby · Studio IP</b>“Our own 198.3M-view animated series — cast, home sets, and episodes kept in Lore on Loop.”'
  ];

  function radius() {
    return window.innerWidth <= 767 ? 235 : 410;
  }

  function layoutRing() {
    var r = radius();
    var bestIdx = 0;
    var bestCos = -2;

    cards.forEach(function (card, i) {
      var deg = i * stepDeg + angle;
      var rad = (deg * Math.PI) / 180;
      var c = Math.cos(rad);
      if (c > bestCos) { bestCos = c; bestIdx = i; }
      var bright = (0.42 + 0.58 * ((c + 1) / 2)).toFixed(2);
      card.style.transform = 'rotateY(' + deg.toFixed(2) + 'deg) translateZ(' + r + 'px)';
      card.style.filter = 'brightness(' + bright + ')';
    });

    if (bestIdx !== currentFront) {
      currentFront = bestIdx;
      cards.forEach(function (c, i) { c.classList.toggle('is-front', i === bestIdx); });
      if (hudPrompt && PROMPTS[bestIdx]) hudPrompt.innerHTML = PROMPTS[bestIdx];
    }
  }

  viewport.addEventListener('pointerdown', function (e) {
    dragging = true;
    lastX = e.clientX;
    if (viewport.setPointerCapture) { try { viewport.setPointerCapture(e.pointerId); } catch (err) {} }
  });
  window.addEventListener('pointermove', function (e) {
    pointerX = e.clientX / Math.max(1, window.innerWidth);
    pointerY = e.clientY / Math.max(1, window.innerHeight);
    if (!dragging) return;
    var dx = e.clientX - lastX;
    lastX = e.clientX;
    velocity = dx * 0.34;
    angle += velocity;
    spinEnergy = Math.min(1, Math.abs(velocity) * 0.15);
  }, { passive: true });
  var stopDrag = function () { dragging = false; };
  window.addEventListener('pointerup', stopDrag);
  window.addEventListener('pointercancel', stopDrag);

  function tick() {
    requestAnimationFrame(tick);
    if (!dragging) {
      angle += velocity;
      var restDrift = reduceMotion ? 0 : -0.11;
      velocity += (restDrift - velocity) * 0.04;
      spinEnergy *= 0.94;
    }
    layoutRing();
  }
  layoutRing();
  requestAnimationFrame(tick);
})();
