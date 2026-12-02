/* Prototype C: Interactive 3-Act Chat Collapse -> 100vw Living Studio Expansion */
(function () {
  'use strict';

  var vessel = document.getElementById('morphVessel');
  var pipeView = document.getElementById('pipeView');
  var studioWall = document.getElementById('studioWall');
  var counterEl = document.getElementById('pipeCounter');
  var streamEl = document.getElementById('pipeStream');
  var pipeImg = document.getElementById('pipeImg');
  var pipeBadge = document.getElementById('pipeBadge');
  if (!vessel) return;

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var btns = Array.prototype.slice.call(document.querySelectorAll('[data-act]'));
  var autoTimers = [];

  function clearAuto() {
    while (autoTimers.length) clearTimeout(autoTimers.pop());
  }

  function setAct(act) {
    vessel.setAttribute('data-state', String(act));
    btns.forEach(function (b) {
      b.setAttribute('aria-pressed', String(parseInt(b.getAttribute('data-act'), 10) === act));
    });

    if (act === 0) {
      pipeView.hidden = false;
      studioWall.hidden = true;
      counterEl.textContent = 'Message #001 · Day One';
      streamEl.innerHTML =
        '<div class="pipe-bubble">“Start Scene 01: Nadia in her burnt-ochre wool trench coat and brass compass pendant on the warm twilight platform.”</div>';
      pipeImg.src = '/Artifact/lore-on-loop/cinema/flagship-20261201/media/canon-shot-02-960.webp';
      pipeBadge.textContent = 'Shot 01 · Looks right on try #1';
    } else if (act === 1) {
      pipeView.hidden = false;
      studioWall.hidden = true;
      counterEl.textContent = 'Message #214 · Context Lost';
      streamEl.innerHTML =
        '<div class="pipe-bubble">msg #189 · “Re-uploading nadia_ref_final2.png — keep the ochre coat…”</div>' +
        '<div class="pipe-bubble err">⚠ DRIFT AT #214: Coat turned white · Compass dropped · Lamps went cold blue</div>';
      pipeImg.src = '/Artifact/lore-on-loop/cinema/flagship-20261201/media/diff-take-drift-960.webp';
      pipeBadge.textContent = 'Continuity Broken in Scrollback';
    } else {
      pipeView.hidden = true;
      studioWall.hidden = false;
      Array.prototype.slice.call(studioWall.querySelectorAll('video')).forEach(function (v) {
        if (!reduceMotion) {
          var p = v.play();
          if (p && p.catch) p.catch(function () {});
        }
      });
    }
  }

  btns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      clearAuto();
      setAct(parseInt(btn.getAttribute('data-act'), 10));
    });
  });

  /* Choreographed opening story on load: Day One -> Collapse -> SNAP OPEN into Studio! */
  if (reduceMotion) {
    setAct(2);
  } else {
    setAct(0);
    autoTimers.push(setTimeout(function () { setAct(1); }, 1900));
    autoTimers.push(setTimeout(function () { setAct(2); }, 4100));
  }
})();
