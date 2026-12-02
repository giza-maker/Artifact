/* Lore on Loop by BLOCKS — Flagship Interactive Story Controller v3 (Dec 2026) */
(function () {
  'use strict';

  /* =========================== 1. MOBILE DRAWER =========================== */
  var menuBtn = document.getElementById('menuToggle');
  var drawer = document.getElementById('mobileDrawer');
  if (menuBtn && drawer) {
    var setDrawer = function (open) {
      menuBtn.setAttribute('aria-expanded', String(open));
      drawer.hidden = !open;
    };
    menuBtn.addEventListener('click', function () { setDrawer(drawer.hidden); });
    drawer.addEventListener('click', function (e) {
      if (e.target.closest('a')) setDrawer(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !drawer.hidden) {
        setDrawer(false);
        menuBtn.focus();
      }
    });
  }

  /* =========================== 2. RECURRING FORMATS TAB CONTROLLER =========================== */
  var formatList = document.getElementById('formatTabs');
  if (formatList) {
    var tabs = Array.prototype.slice.call(formatList.querySelectorAll('[role="tab"]'));
    var panels = Array.prototype.slice.call(document.querySelectorAll('[role="tabpanel"][data-format-panel]'));
    var activateTab = function (idx, focusTab) {
      tabs.forEach(function (t, i) {
        var on = i === idx;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        if (on && focusTab) t.focus();
      });
      panels.forEach(function (p, i) { p.hidden = i !== idx; });
    };
    tabs.forEach(function (tab, idx) {
      tab.addEventListener('click', function () { activateTab(idx, false); });
      tab.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next !== null) { e.preventDefault(); activateTab(next, true); }
      });
    });
  }

  /* =========================== 3. UNIFIED CANON WIPE + TAKE VERDICT DESK =========================== */
  var wipeBox = document.getElementById('canonWipe');
  var wipeHandle = document.getElementById('wipeHandle');
  var badge = document.getElementById('decideBadge');
  var feedback = document.getElementById('decideFeedback');
  var tagLeft = document.getElementById('wipeTagLeft');
  var tagRight = document.getElementById('wipeTagRight');

  if (wipeBox && wipeHandle) {
    var pct = 52;
    var glideTimer = null;

    var setWipe = function (value, glide) {
      pct = Math.max(4, Math.min(96, Math.round(value)));
      if (glideTimer) { clearTimeout(glideTimer); glideTimer = null; }
      if (glide) {
        wipeBox.classList.add('is-gliding');
        glideTimer = setTimeout(function () { wipeBox.classList.remove('is-gliding'); }, 500);
      } else {
        wipeBox.classList.remove('is-gliding');
      }
      wipeBox.style.setProperty('--wipe', pct + '%');
      wipeHandle.setAttribute('aria-valuenow', String(pct));
    };

    var updateFromClientX = function (clientX) {
      var rect = wipeBox.getBoundingClientRect();
      if (!rect.width) return;
      setWipe(((clientX - rect.left) / rect.width) * 100, false);
    };

    var dragging = false;
    wipeBox.addEventListener('pointerdown', function (e) {
      dragging = true;
      if (wipeBox.setPointerCapture) {
        try { wipeBox.setPointerCapture(e.pointerId); } catch (err) {}
      }
      updateFromClientX(e.clientX);
    });
    wipeBox.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      updateFromClientX(e.clientX);
    });
    var endDrag = function () { dragging = false; };
    wipeBox.addEventListener('pointerup', endDrag);
    wipeBox.addEventListener('pointercancel', endDrag);

    wipeHandle.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); setWipe(pct - 8, false); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); setWipe(pct + 8, false); }
      else if (e.key === 'Home') { e.preventDefault(); setWipe(4, true); }
      else if (e.key === 'End') { e.preventDefault(); setWipe(96, true); }
    });

    /* Locked Canon Reference Cards */
    var refCards = Array.prototype.slice.call(document.querySelectorAll('[data-canon-ref]'));
    var callout = document.getElementById('canonCallout');
    var REF_NOTES = {
      cast: '<strong>Cast · Nadia v01 (Locked):</strong> ' +
        'Pins face, low-knot espresso hair, burnt-ochre wool coat, and matte black turtleneck across every Episode.',
      set: '<strong>Set · Meridian Station v01 (Locked):</strong> ' +
        'Locks the riveted iron arches, twilight glass skylight, and warm amber triple-globe platform light.',
      prop: '<strong>Prop · Compass &amp; Satchel v01 (Locked):</strong> ' +
        'Keeps the antique compass pendant and solid-brass leather buckle consistent in close-ups.'
    };
    refCards.forEach(function (card) {
      card.addEventListener('click', function () {
        var key = card.getAttribute('data-canon-ref');
        refCards.forEach(function (c) { c.setAttribute('aria-pressed', String(c === card)); });
        if (callout && REF_NOTES[key]) callout.innerHTML = REF_NOTES[key];
      });
    });

    /* Live Director Verdict Buttons driving the Wipe Monitor */
    var setVerdict = function (choice) {
      if (!badge || !feedback) return;
      if (choice === 'reject') {
        setWipe(4, true);
        badge.setAttribute('data-state', 'rejected');
        badge.textContent = 'Take 04 rejected · Master held';
        if (tagLeft) tagLeft.textContent = 'Rejected · Logged';
        if (tagRight) tagRight.textContent = 'Master 03 · Locked on cut';
        feedback.innerHTML = '<strong>Rejected and kept in history.</strong> Off-Canon Take 04 never overwrites Shot 02.';
      } else if (choice === 'accept') {
        setWipe(96, true);
        badge.setAttribute('data-state', 'accepted');
        badge.textContent = 'Take 04 promoted · Undo ready';
        if (tagLeft) tagLeft.textContent = 'Take 04 · Now in use';
        if (tagRight) tagRight.textContent = 'Master 03 · Safe in history';
        feedback.innerHTML = '<strong>Promoted to Shot 02.</strong> Previous Master 03 stays intact in history for instant rollback.';
      } else {
        setWipe(52, true);
        badge.setAttribute('data-state', 'pending');
        badge.textContent = '1 replacement waiting';
        if (tagLeft) tagLeft.textContent = 'Incoming Take 04 · Drift';
        if (tagRight) tagRight.textContent = 'In use · Master 03 (Locked)';
        feedback.innerHTML = 'Drag the hairline or press a verdict to see how Lore on Loop protects your active cut.';
      }
    };

    Array.prototype.slice.call(document.querySelectorAll('[data-decide]')).forEach(function (btn) {
      btn.addEventListener('click', function () { setVerdict(btn.getAttribute('data-decide')); });
    });

    setWipe(52, false);
  }
})();
