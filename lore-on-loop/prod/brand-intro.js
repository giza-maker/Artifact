(() => {
  const root = document.documentElement;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'blocks-intro-hd-seen';
  const template = document.getElementById('brandIntro');
  const logo = document.getElementById('brandMark');
  const paused = () => motion.matches || root.matches('.rm, .motion-paused');

  if (!root.classList.contains('brand-intro-pending')) return;
  if (paused() || scrollY > 8 || document.hidden || !logo.animate) {
    root.classList.remove('brand-intro-pending');
    window.dispatchEvent(new Event('blocks-intro-done'));
    return;
  }

  const intro = template.content.firstElementChild.cloneNode(true);
  const video = intro.querySelector('video');
  const fittedPixels = Math.min(innerWidth, innerHeight * 16 / 9) * devicePixelRatio;
  if (fittedPixels > 1920 && (navigator.connection?.downlink ?? 10) >= 8) {
    video.src = video.dataset.uhdSrc;
  }
  const mark = intro.querySelector('.brand-intro-mark');
  const markImage = mark.querySelector('img');
  const skip = intro.querySelector('button');
  const events = new AbortController();
  const { signal } = events;
  let startTimeout;
  let finishTimeout;
  let stallTimeout;
  let animation;
  let readyFired = false;

  function notifyReady() {
    if (readyFired) return;
    readyFired = true;
    window.dispatchEvent(new Event('blocks-intro-ready'));
  }

  function finish() {
    if (signal.aborted) return;
    events.abort();
    clearTimeout(startTimeout);
    clearTimeout(finishTimeout);
    clearTimeout(stallTimeout);
    animation?.cancel();
    video.pause();
    video.removeAttribute('src');
    video.load();
    root.classList.remove('brand-intro-active', 'brand-intro-pending');
    intro.remove();
    notifyReady();
    window.dispatchEvent(new Event('blocks-intro-done'));
  }

  function show() {
    if (signal.aborted) return;
    if (paused() || scrollY > 8 || document.hidden || !root.classList.contains('brand-intro-pending')) {
      finish();
      return;
    }
    clearTimeout(startTimeout);
    root.classList.add('brand-intro-active');
    root.classList.remove('brand-intro-pending');
    finishTimeout = setTimeout(finish, 8500);
    try {
      sessionStorage.setItem(storageKey, '1');
    } catch {}
  }

  function dock() {
    if (paused() || !markImage.complete || !markImage.naturalWidth) {
      finish();
      return;
    }
    const frame = video.getBoundingClientRect();
    const destination = logo.getBoundingClientRect();
    if (!frame.width || !destination.width) {
      finish();
      return;
    }

    // Match the square crop in .brand-mark to its location in the video end frame.
    const size = frame.width * (500 / 1280);
    const left = frame.left + frame.width * (390 / 1280);
    const top = frame.top + frame.height * (20 / 720);
    const scale = destination.width / size;
    const transform = `translate(${destination.left - left}px, ${destination.top - top}px) scale(${scale})`;

    mark.style.width = `${size}px`;
    mark.style.left = `${left}px`;
    mark.style.top = `${top}px`;
    intro.classList.add('is-docking');
    animation = mark.animate([
      { opacity: 1, transform: 'none', easing: 'cubic-bezier(.25,.72,.21,1)' },
      { opacity: 1, transform }
    ], { duration: 460, fill: 'forwards' });
    animation.finished.then(finish, finish);
  }

  skip.addEventListener('click', finish, { signal });
  window.addEventListener('pointerdown', (event) => {
    if (event.target !== skip) finish();
  }, { capture: true, passive: true, signal });
  for (const event of ['wheel', 'keydown', 'pagehide']) {
    window.addEventListener(event, finish, { capture: true, passive: true, signal });
  }
  window.addEventListener('resize', () => {
    if (animation) finish();
  }, { signal });
  window.addEventListener('scroll', () => {
    if (scrollY > 8) finish();
  }, { passive: true, signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) finish();
  }, { signal });
  motion.addEventListener('change', finish, { signal });
  video.addEventListener('error', finish, { signal });
  video.addEventListener('ended', dock, { signal });
  video.addEventListener('waiting', () => {
    if (root.classList.contains('brand-intro-active')) stallTimeout ??= setTimeout(finish, 1000);
  }, { signal });
  video.addEventListener('canplaythrough', notifyReady, { signal });
  video.addEventListener('playing', () => {
    clearTimeout(stallTimeout);
    stallTimeout = undefined;
    if (!root.classList.contains('brand-intro-active')) show();
    setTimeout(notifyReady, 450);
  }, { signal });
  intro.hidden = false;
  document.body.append(intro);
  // Slow or blocked autoplay should never keep the logo or story off-screen.
  startTimeout = setTimeout(finish, 1500);
  video.play().catch(finish);
})();
