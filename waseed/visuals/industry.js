(() => {
  const wrap = document.getElementById('industries');
  const tabs = wrap?.querySelector('.industry-tabs');
  if (!tabs) return;
  const choices = [...tabs.querySelectorAll('[data-industry]')];
  const views = choices.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  if (!choices.length || views.some(view => !view)) return;
  tabs.setAttribute('role','tablist');
  const prepare = index => {
    const img = views[index]?.querySelector('img');
    if (img) img.loading = 'eager';
  };
  let active = -1;
  function show(index, animate = true) {
    if (index === active) return;
    active = index;
    if (animate) prepare(index);
    choices.forEach((tab,i) => {
      tab.setAttribute('aria-selected',String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      views[i].hidden = i !== index;
      views[i].classList.toggle('sector-arrive',i === index && animate);
    });
  }
  choices.forEach((tab,i) => {
    tab.setAttribute('role','tab');
    views[i].setAttribute('role','tabpanel');
    views[i].setAttribute('aria-labelledby',tab.id);
    tab.addEventListener('pointerenter',() => prepare(i),{passive:true});
    tab.addEventListener('click',() => show(i));
    tab.addEventListener('keydown',e => {
      const rtl = document.documentElement.dir === 'rtl';
      let next;
      if (e.key === 'ArrowRight') next = i + (rtl ? -1 : 1);
      else if (e.key === 'ArrowLeft') next = i + (rtl ? 1 : -1);
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = choices.length - 1;
      else return;
      e.preventDefault();
      next = (next + choices.length) % choices.length;
      show(next);
      choices[next].focus({preventScroll:true});
    });
  });
  show(0,false);
  tabs.hidden = false;
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      views.forEach((_,i) => prepare(i));
      observer.disconnect();
    },{rootMargin:'300px'});
    observer.observe(wrap);
  }
})();
