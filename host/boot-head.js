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
    'studio/badge.js?v=85',
    'studio/camera.js?v=85',
    'studio/card-art.js?v=85',
    'studio/card.js?v=85',
    'studio/config.js?v=85',
    'studio/desk-surface.js?v=85',
    'studio/desktop-cache.js?v=85',
    'studio/globe.js?v=85',
    'studio/input.js?v=85',
    'studio/keyboard.js?v=85',
    'studio/lifecycle.js?v=85',
    'studio/lighting.js?v=85',
    'studio/monitor.js?v=85',
    'studio/pendant.js?v=85',
    'studio/render.js?v=85',
    'studio/rope.js?v=85',
    'studio/scene-setup.js?v=85',
    'studio/scene.js?v=85',
    'studio/shaders.js?v=85',
    'studio/shadows.js?v=85',
    'studio/slides.js?v=85',
    'studio/strap-rig.js?v=85',
    'studio/viewer.js?v=85',
    'studio/wall.js?v=85',
    'studio/warmup.js?v=85',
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
