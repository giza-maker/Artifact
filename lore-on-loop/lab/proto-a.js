/* Prototype A: GSAP Scroll-Scrubbed Golden Thread Dissolution & Staggered Cinema Parallax */
(function () {
  'use strict';

  if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  gsap.registerPlugin(ScrollTrigger);

  /* Draw golden SVG filaments as user scrolls out of the 4-world painting */
  var paths = Array.prototype.slice.call(document.querySelectorAll('.filament-live'));
  paths.forEach(function (path) {
    var len = path.getTotalLength ? path.getTotalLength() : 420;
    path.style.strokeDasharray = String(len);
    path.style.strokeDashoffset = String(len);
    gsap.to(path, {
      strokeDashoffset: 0,
      ease: 'none',
      scrollTrigger: {
        trigger: '.dissolve-act',
        start: 'top 85%',
        end: 'top 25%',
        scrub: 0.7
      }
    });
  });

  /* Evaporate ghost chat whispers upward into blur */
  gsap.to('.ghost-pill-msg', {
    y: -36,
    opacity: 0.14,
    filter: 'blur(3px)',
    stagger: 0.08,
    ease: 'none',
    scrollTrigger: {
      trigger: '.dissolve-act',
      start: 'top 75%',
      end: 'top 15%',
      scrub: 0.8
    }
  });

  /* Subtle differential parallax on the 3 borderless floating cinema reels */
  if (window.innerWidth > 767) {
    gsap.fromTo('[data-float-speed="slow"]', { y: 38 }, {
      y: -28,
      ease: 'none',
      scrollTrigger: { trigger: '.floating-triptych', start: 'top bottom', end: 'bottom top', scrub: 0.9 }
    });
    gsap.fromTo('[data-float-speed="fast"]', { y: -22 }, {
      y: 26,
      ease: 'none',
      scrollTrigger: { trigger: '.floating-triptych', start: 'top bottom', end: 'bottom top', scrub: 0.9 }
    });
  }
})();
