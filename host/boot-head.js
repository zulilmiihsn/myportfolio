// Runs synchronously in <head>: theme, language, and early preloads before first paint.
(() => {
  const r = document.documentElement;
  let t = null;
  try {
    t = localStorage.getItem('zi-theme');
    if (localStorage.getItem('zi-lang') === 'en') r.lang = 'en';
  } catch {}
  r.setAttribute(
    'data-theme',
    t || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  );
  r.classList.add('js');
})();
(() => {
  function openingAsset() {
    const root = document.documentElement;
    const shape = matchMedia('(max-aspect-ratio:1/1)').matches ? 'tall' : 'wide';
    const theme = root.dataset.theme === 'dark' ? 'dark' : 'light';
    const lang = root.lang === 'en' ? 'en' : 'id';
    return 'assets/start-' + shape + '-' + theme + '-' + lang + '.webp?v=64';
  }

  window.__portfolioBoot = { openingAsset };
  const firstImage = document.createElement('link');
  firstImage.rel = 'preload';
  firstImage.as = 'image';
  firstImage.fetchPriority = 'high';
  firstImage.href = openingAsset();
  document.head.append(firstImage);
})();

// Warm the module cache for the studio worker/page fallback; skipped where
// Worker or OffscreenCanvas is missing (lite mode never imports them).
if ('Worker' in window && window.OffscreenCanvas) {
  for (const href of [
    'assets/vendor/three.module.min.js',
    'studio/badge.js?v=84',
    'studio/camera.js?v=84',
    'studio/card-art.js?v=84',
    'studio/card.js?v=84',
    'studio/config.js?v=84',
    'studio/desk-surface.js?v=84',
    'studio/desktop-cache.js?v=84',
    'studio/globe.js?v=84',
    'studio/input.js?v=84',
    'studio/keyboard.js?v=84',
    'studio/lifecycle.js?v=84',
    'studio/lighting.js?v=84',
    'studio/monitor.js?v=84',
    'studio/pendant.js?v=84',
    'studio/render.js?v=84',
    'studio/rope.js?v=84',
    'studio/scene-setup.js?v=84',
    'studio/scene.js?v=84',
    'studio/shaders.js?v=84',
    'studio/shadows.js?v=84',
    'studio/slides.js?v=84',
    'studio/strap-rig.js?v=84',
    'studio/viewer.js?v=84',
    'studio/wall.js?v=84',
    'studio/warmup.js?v=84',
    'assets/vendor/addons/loaders/GLTFLoader.js?v=4',
    'assets/vendor/addons/geometries/RoundedBoxGeometry.js?v=4',
    'assets/vendor/addons/environments/RoomEnvironment.js?v=4'
  ]) {
    const link = document.createElement('link');
    link.rel = 'modulepreload';
    link.href = href;
    document.head.append(link);
  }
}
