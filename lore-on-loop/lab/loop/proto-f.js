/* Prototype F: Interactive 5-Step Loop Builder Controller (Idea -> Characters -> Worlds -> Together -> Episode) */
(function () {
  'use strict';

  var tabList = document.getElementById('loopStepTabs');
  if (!tabList) return;

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var tabs = Array.prototype.slice.call(tabList.querySelectorAll('[role="tab"]'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('[data-loop-panel]'));

  function activate(idx, focusTab) {
    tabs.forEach(function (t, i) {
      var on = i === idx;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focusTab) t.focus();
    });
    panels.forEach(function (p, i) {
      var on = i === idx;
      p.hidden = !on;
      var v = p.querySelector('video');
      if (v) {
        if (on && !reduceMotion) {
          var pr = v.play();
          if (pr && pr.catch) pr.catch(function () {});
        } else {
          v.pause();
        }
      }
    });
  }

  tabs.forEach(function (tab, idx) {
    tab.addEventListener('click', function () { activate(idx, false); });
    tab.addEventListener('keydown', function (e) {
      var next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next !== null) { e.preventDefault(); activate(next, true); }
    });
  });
})();
