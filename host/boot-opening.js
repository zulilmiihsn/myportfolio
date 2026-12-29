// Runs synchronously right after #opening: picks the still and holds early scrolls.
(() => {
  const opening = document.getElementById('opening');
  const tall = matchMedia('(max-aspect-ratio:1/1)');
  const boot = window.__portfolioBoot;
  delete window.__portfolioBoot;
  const previewListeners = new AbortController();
  const { signal } = previewListeners;
  function preview() {
    if (!opening.isConnected) return;
    opening.src = boot.openingAsset();
  }
  preview();
  tall.addEventListener('change', preview, { signal });
  addEventListener('themechange', preview, { signal });
  addEventListener('portfolio-language', preview, { signal });
  window.__releaseBootScroll = () => previewListeners.abort();
  // Hold premature top-of-page scrolls while 3D boots without locking native
  // scroll restoration on deep-scrolled reloads or #projects hash links.
  if (!location.hash || location.hash === '#top') {
    // Drawing the sections below would compete with the 3D scene for the GPU.
    const page = document.documentElement;
    const reveal = () => page.classList.remove('booting');
    page.classList.add('booting');
    addEventListener('scroll', reveal, { once: true, passive: true });
    let touchY = null;
    const nudge = () => {
      window.__bootScroll = true;
      // The greeting answers the scroll until the scene can move.
      document
        .querySelector('.desk-intro')
        ?.animate({ translate: ['0', '0 -10px', '0'] }, { duration: 360, easing: 'ease-out' });
    };
    const onWheel = (e) => {
      if (window.scrollY > 0 || e.ctrlKey || e.metaKey || e.deltaY <= 0) return;
      e.preventDefault();
      nudge();
    };
    const onTouchStart = (e) => {
      touchY = e.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (e) => {
      if (window.scrollY > 0 || touchY === null) return;
      const y = e.touches[0]?.clientY ?? touchY;
      if (touchY - y > 6) {
        e.preventDefault();
        nudge();
      }
    };
    const onKey = (e) => {
      if (window.scrollY > 0 || e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        e.key === ' ' &&
        e.target instanceof Element &&
        e.target.closest('button,a,input,textarea,select,[contenteditable]')
      )
        return;
      if (['ArrowDown', 'PageDown', ' '].includes(e.key)) {
        e.preventDefault();
        nudge();
      }
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('keydown', onKey, { passive: false });
    const release = () => {
      reveal();
      previewListeners.abort();
      clearTimeout(failsafe);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKey);
    };
    const failsafe = setTimeout(release, 15000);
    window.__releaseBootScroll = release;
  }
})();
