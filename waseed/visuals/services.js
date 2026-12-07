(() => {
  const book = document.getElementById('service-directory');
  if (!(book instanceof HTMLDetailsElement)) return;
  const groups = [...book.querySelectorAll('.catalog-group')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = () => !reduce.matches && document.documentElement.dataset.motion !== 'paused';
  const play = (element, name) => {
    element.classList.remove(name);
    if (!motion()) return;
    // Flush only on an explicit disclosure toggle, never during scroll.
    void element.offsetWidth;
    element.classList.add(name);
  };
  groups.forEach(group => {
    group.querySelectorAll('.catalog-card:nth-child(-n+6)').forEach((card,i) => card.style.setProperty('--deal',i));
    group.addEventListener('toggle', () => {
      if (group.open) play(group,'is-dealing');
      else group.classList.remove('is-dealing');
    });
  });
  book.addEventListener('toggle', () => {
    if (book.open) play(book,'is-unfolding');
    else book.classList.remove('is-unfolding');
  });
  function revealTarget(target, direct) {
    const group = target?.closest('.catalog-group');
    if (!group) return;
    book.open = true;
    group.open = true;
    requestAnimationFrame(() => {
      if (direct) group.querySelector('summary').focus({preventScroll:true});
      target.scrollIntoView({block:'start',behavior:direct && motion() ? 'smooth' : 'instant'});
    });
  }
  function hashTarget() {
    const id = location.hash.slice(1);
    if (id.startsWith('catalog-') || id.startsWith('offer-')) revealTarget(document.getElementById(id),false);
  }
  hashTarget();
  window.addEventListener('hashchange',hashTarget);
  document.querySelectorAll('[data-folio]').forEach(link => {
    const group = document.getElementById('catalog-'+link.dataset.folio);
    if (!group) return;
    link.addEventListener('click',event => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null,'',link.hash);
      revealTarget(group,true);
    });
  });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        if (motion() && !entry.target.matches(':focus-within')) entry.target.classList.add('revealed');
        observer.unobserve(entry.target);
      }
    }, {threshold:.15,rootMargin:'0px 0px -6% 0px'});
    document.querySelectorAll('.folio').forEach(card => observer.observe(card));
  }
})();
