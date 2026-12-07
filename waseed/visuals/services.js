(() => {
  const track = document.querySelector('.service-track');
  if (!track) return;
  const cards = [...track.querySelectorAll('[data-service-story]')];
  const groups = cards.map(card => document.getElementById('catalog-' + card.dataset.serviceStory));
  if (groups.some(group => !group)) return;
  const controls = document.querySelector('.service-stage-controls');
  const prev = controls.querySelector('.service-prev');
  const next = controls.querySelector('.service-next');
  const counter = controls.querySelector('.service-stage-counter');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let index = 0;
  let pending = 0;
  const offset = card => {
    const item = card.getBoundingClientRect(), rail = track.getBoundingClientRect();
    return getComputedStyle(track).direction === 'rtl' ? item.right - rail.right + 3 : item.left - rail.left - 3;
  };
  function sync() {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      const rtl = getComputedStyle(track).direction === 'rtl';
      const end = rtl ? offset(cards.at(-1)) >= -1 : offset(cards.at(-1)) <= 1;
      const bounds = track.getBoundingClientRect(), last = cards.at(-1).getBoundingClientRect();
      const lastFullyVisible = rtl ? last.left >= bounds.left - 2 : last.right <= bounds.right + 2;
      index = (end || lastFullyVisible) ? cards.length - 1 :
        cards.reduce((best, card, i) => Math.abs(offset(card)) < Math.abs(offset(cards[best])) ? i : best, 0);
      prev.disabled = index === 0;
      next.disabled = index === cards.length - 1;
      counter.textContent = String(index + 1).padStart(2,'0') + ' / 04';
    });
  }
  function move(step) {
    // At the desktop end, go back by the visible run, not to a card that cannot align.
    const near = cards.reduce((best, card, i) => Math.abs(offset(card)) < Math.abs(offset(cards[best])) ? i : best, 0);
    const target = step < 0 && index === cards.length - 1 ? Math.min(index - 1, near) : index + step;
    const to = cards[Math.min(cards.length - 1, Math.max(0, target))];
    if (to) track.scrollBy({left: offset(to), behavior: reduced.matches ? 'auto' : 'smooth'});
  }
  prev.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  track.addEventListener('scroll', sync, {passive:true});
  new ResizeObserver(sync).observe(track);
  new MutationObserver(sync).observe(document.documentElement, {attributes:true, attributeFilter:['dir']});
  controls.hidden = false;
  sync();
  cards.forEach((card, i) => card.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    groups.forEach((group, j) => { group.open = i === j; });
    const summary = groups[i].querySelector('summary');
    summary.focus({preventScroll:true});
    groups[i].scrollIntoView({block:'start',behavior:reduced.matches ? 'auto' : 'smooth'});
  }));
  groups.forEach(group => group.addEventListener('toggle', () => {
    cards.forEach((card, i) => {
      if (groups[i].open) card.setAttribute('aria-current','true');
      else card.removeAttribute('aria-current');
    });
  }));
})();
