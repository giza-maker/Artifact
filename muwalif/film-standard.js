(() => {
  const player = document.querySelector('[data-mf-player]');
  if (!player) return;
  const screen = player.querySelector('.mf-screen');
  const poster = screen.querySelector('picture');
  const launch = screen.querySelector('button');
  const status = player.querySelector('.mf-status');
  const portrait = matchMedia('(max-width: 767px), (max-width: 960px) and (hover: none) and (pointer: coarse)');
  const language = () => document.documentElement.lang === 'en' ? 'en' : 'ar';
  const translation = {
    ar: {label:'فيلم موالف', failure:'تعذّر تشغيل الفيلم هنا. افتح إحدى النسخ من روابط الفيلم.'},
    en: {label:'Muwalif film', failure:'Could not play the film here. Open a version from the film links.'},
  };
  let video;

  function updateLanguage() {
    if (!video) return;
    const current = language();
    video.setAttribute('aria-label', translation[current].label);
    for (const track of video.textTracks) {
      if (track.language === 'en') track.mode = current === 'en' ? 'showing' : 'disabled';
    }
  }

  function announceFailure() {
    status.textContent = translation[language()].failure;
    player.querySelector('.mf-downloads').open = true;
  }

  launch.addEventListener('click', () => {
    const layout = portrait.matches ? 'portrait' : 'landscape';
    video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.tabIndex = 0;
    video.poster = layout === 'portrait' ? poster.querySelector('source').srcset : poster.querySelector('img').src;
    for (const track of player.querySelectorAll('[data-mf-track]')) {
      const caption = document.createElement('track');
      caption.kind = track.dataset.kind;
      caption.srclang = track.dataset.language;
      caption.label = track.dataset.label;
      caption.src = track.href;
      caption.default = caption.kind === 'captions';
      video.append(caption);
    }
    video.addEventListener('error', announceFailure);
    video.addEventListener('playing', () => { status.textContent = ''; });
    video.src = screen.dataset[layout];
    screen.dataset.layout = layout;
    screen.append(video);
    launch.hidden = true;
    poster.hidden = true;
    updateLanguage();
    video.focus({preventScroll:true});
    video.play().catch(announceFailure);
  }, {once:true});

  if (player.dataset.mfLocalized === 'true') {
    new MutationObserver(updateLanguage).observe(document.documentElement, {attributes:true,attributeFilter:['lang']});
  }
})();
