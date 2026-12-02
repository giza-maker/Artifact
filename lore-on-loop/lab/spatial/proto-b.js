/* Prototype B: Live 60fps Canvas Golden Neural Filaments + 3D Cursor Parallax + Impulse Spotlight */
(function () {
  'use strict';

  var hero = document.getElementById('spatialHero');
  var canvas = document.getElementById('spatialCanvas');
  var coreBox = document.getElementById('impulseBox');
  var promptEl = document.getElementById('impulsePrompt');
  if (!hero) return;

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var nodes = Array.prototype.slice.call(hero.querySelectorAll('.s-node'));
  var pills = Array.prototype.slice.call(hero.querySelectorAll('[data-impulse]'));

  var IMPULSES = {
    all: '“Keep all four recurring series synced — vertical microdramas, 35mm transit episodes, and campaign drops in one living studio.”',
    micro: '“Lock Sora in her ivory silk blazer & gold pin, and Julian in charcoal wool — hold continuity from Ep 01 rooftop to Ep 38 elevator.”',
    wide: '“Track Nadia down Meridian Platform in 35mm anamorphic — burnt-ochre coat, brass compass pendant, and twilight train steam.”',
    brand: '“Keep Marcus, the travertine counter, and the brass espresso carafe locked while shifting morning sunbeams into twilight blue hour.”'
  };

  var activeGroup = 'all';

  function setGroup(group) {
    activeGroup = group;
    if (promptEl && IMPULSES[group]) promptEl.textContent = IMPULSES[group];
    pills.forEach(function (p) {
      p.setAttribute('aria-pressed', String(p.getAttribute('data-impulse') === group));
    });
    nodes.forEach(function (n) {
      var g = n.getAttribute('data-group');
      if (group === 'all') {
        n.classList.remove('is-active', 'is-dimmed');
      } else if (g === group) {
        n.classList.add('is-active');
        n.classList.remove('is-dimmed');
      } else {
        n.classList.remove('is-active');
        n.classList.add('is-dimmed');
      }
    });
  }

  pills.forEach(function (pill) {
    pill.addEventListener('click', function () { setGroup(pill.getAttribute('data-impulse')); });
    pill.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'mouse') setGroup(pill.getAttribute('data-impulse'));
    });
  });

  nodes.forEach(function (node) {
    node.addEventListener('click', function () {
      var g = node.getAttribute('data-group');
      setGroup(activeGroup === g ? 'all' : g);
    });
  });

  /* Desktop 3D Parallax + Live Canvas Golden Bezier Threads */
  if (!canvas || reduceMotion) return;
  var ctx = canvas.getContext('2d');
  var targetX = 0, targetY = 0, curX = 0, curY = 0;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var w = 0, h = 0;

  function resize() {
    var r = hero.getBoundingClientRect();
    w = r.width;
    h = r.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch' || window.innerWidth <= 767) return;
    targetX = (e.clientX / window.innerWidth - 0.5) * 2;
    targetY = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  var heroVisible = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      heroVisible = es.some(function (e) { return e.isIntersecting; });
    }, { threshold: 0 }).observe(hero);
  }

  var t = 0;
  function frame() {
    requestAnimationFrame(frame);
    if (!heroVisible || window.innerWidth <= 767) return;
    t += 0.012;
    curX += (targetX - curX) * 0.06;
    curY += (targetY - curY) * 0.06;

    var heroRect = hero.getBoundingClientRect();
    var coreRect = coreBox ? coreBox.getBoundingClientRect() : heroRect;
    var ox = coreRect.left - heroRect.left + coreRect.width / 2;
    var oy = coreRect.top - heroRect.top + coreRect.height / 2;

    ctx.clearRect(0, 0, w, h);

    nodes.forEach(function (node, idx) {
      if (node.offsetParent === null) return;
      var depth = parseFloat(node.getAttribute('data-depth') || '1');
      var floatY = Math.sin(t + idx * 1.3) * 5;
      var px = -curX * 18 * depth;
      var py = -curY * 14 * depth + floatY;
      node.style.setProperty('--px', px.toFixed(1) + 'px');
      node.style.setProperty('--py', py.toFixed(1) + 'px');

      var nr = node.getBoundingClientRect();
      var nx = nr.left - heroRect.left + nr.width / 2;
      var ny = nr.top - heroRect.top + nr.height / 2;
      var g = node.getAttribute('data-group');
      var hot = activeGroup === 'all' || activeGroup === g;

      var cpx = ox + (nx - ox) * 0.52;
      var cpy = oy + (ny - oy) * 0.16;

      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.quadraticCurveTo(cpx, cpy, nx, ny);
      ctx.strokeStyle = hot ? 'rgba(242, 184, 75, 0.42)' : 'rgba(247, 242, 232, 0.06)';
      ctx.lineWidth = hot ? 1.5 : 1;
      ctx.stroke();

      /* Traveling luminous photon along active threads */
      if (hot) {
        var u = (t * 0.45 + idx * 0.21) % 1;
        var inv = 1 - u;
        var dotX = inv * inv * ox + 2 * inv * u * cpx + u * u * nx;
        var dotY = inv * inv * oy + 2 * inv * u * cpy + u * u * ny;
        ctx.beginPath();
        ctx.arc(dotX, dotY, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = '#ffe29e';
        ctx.shadowColor = 'rgba(242, 184, 75, 0.9)';
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    });
  }
  requestAnimationFrame(frame);
})();
