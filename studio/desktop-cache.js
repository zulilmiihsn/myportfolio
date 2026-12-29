export function createDesktopCache({
  state,
  options,
  english,
  inWorker,
  loadImg,
  software,
  lite,
  initialDeskPre,
  initialDeskKey,
  send,
  tr,
  announce,
  lifecycle
}) {
  // A single baked preview belongs to the monitor. Mount React only on entry.
  const desktopVariant = () => (state.dark ? 'dark' : 'light') + '-' + (english() ? 'en' : 'id');
  async function safeImage(url) {
    try {
      return lifecycle.own(await options.loadImg(url));
    } catch {
      return null;
    }
  }
  const getPreview = inWorker
    ? loadImg
    : async (url) => {
        // A decoded <img> can be evicted and decoded again in the middle of
        // Canvas rasterization. Hold the bitmap for the lifetime of its artwork.
        if (software && typeof createImageBitmap === 'function') {
          const bitmap = await loadImg(url);
          if (bitmap) return bitmap;
        }
        const image = await safeImage(url);
        if (image?.decode) await image.decode().catch(() => {});
        return image;
      };
  // Once iLmi owns the text, the visible wallpaper needs only two images.
  // Reuse the pending decode as well when the lamp is toggled rapidly.
  const wallpapers = new Map();
  if (initialDeskPre && !lite) {
    const initialTheme = initialDeskKey.split('-')[0];
    wallpapers.set(initialTheme, { key: initialDeskKey, decoded: initialDeskPre });
  }
  let desktopRequest = 0;
  function getDesktop(key) {
    const theme = key.split('-')[0];
    const previous = wallpapers.get(theme);
    // Until the iframe is live the printed desktop must match the language.
    // Keep one decode per theme and retire the old translation on replacement.
    if (previous && (previous.key === key || state.liveMonitor)) return previous.decoded;
    const decoded = getPreview('ilmi/desk-' + key + '.webp?v=' + (options.previewRev ?? ''));
    if (lite) {
      previous?.decoded.then(lifecycle.close);
      wallpapers.set(theme, { key, decoded });
      return decoded;
    }
    const entry = { key, decoded };
    wallpapers.set(theme, entry);
    previous?.decoded.then((image) => lifecycle.close(image));
    decoded.then((image) => {
      if (!image && wallpapers.get(theme) === entry) wallpapers.delete(theme);
    });
    return decoded;
  }
  state.desktopKey = desktopVariant();
  state.project = -1;
  let finderKey = '';
  const initialDesktop = getDesktop(state.desktopKey);
  function browseProjects(delta) {
    if (state.viewing) return;
    const next = Math.max(-1, Math.min(options.projectCount - 1, state.project + delta));
    if (next === state.project) return;
    state.project = next;
    const label =
      state.project < 0
        ? tr('Tentang saya', 'About Me')
        : tr('Proyek ', 'Project ') + (state.project + 1);
    if (lite) announce.textContent = label;
    else send('announce', label);
    if (state.project < 0) {
      state.drawSlide();
      if (!lite) state.requestFrame();
    } else loadDesktop();
  }
  function loadDesktop() {
    const key = desktopVariant();
    // Only the left wallpaper strip is visible under the live desktop.
    // Language changes are handled by iLmi, with no second WebP decode.
    if (
      state.liveMonitor &&
      state.desktopImage &&
      state.desktopKey.startsWith(state.dark ? 'dark-' : 'light-')
    )
      return;
    // Decode before changing the visible monitor. A pending Finder image and
    // its background must reach the canvas together, including after toggles.
    function refresh() {
      if (state.viewing || !state.desktopImage || (state.project >= 0 && !state.finderImage))
        return;
      state.drawSlide();
      if (!lite) state.requestFrame();
    }
    if (state.desktopKey !== key) {
      const request = ++desktopRequest;
      state.desktopKey = key;
      state.desktopImage = null;
      getDesktop(key).then((image) => {
        if (lifecycle.disposed || request !== desktopRequest) return;
        state.desktopImage = image;
        if (image) refresh();
        else if (!state.viewing && !lite) {
          state.drawSlide();
          state.requestFrame();
        }
      });
    }
    const next = state.project < 0 ? '' : key + '-' + state.project;
    if (finderKey === next) return;
    finderKey = next;
    lifecycle.close(state.finderImage);
    state.finderImage = null;
    if (next)
      getPreview('ilmi/finder-' + next + '.webp?v=' + (options.previewRev ?? '')).then((image) => {
        if (lifecycle.disposed || finderKey !== next) {
          lifecycle.close(image);
          return;
        }
        state.finderImage = image;
        if (!image) state.project = -1;
        refresh();
      });
  }
  let loadingPrints = false;
  function loadPrints() {
    if (loadingPrints) return;
    loadingPrints = true;
    const getPrint = inWorker ? loadImg : safeImage;
    Promise.all([
      getPrint('assets/menu-samarinda-xl.webp'),
      getPrint('assets/spanduk.webp'),
      getPrint('assets/standing.webp')
    ]).then((images) => {
      state.prints = images;
      if (
        lifecycle.disposed ||
        !state.viewing ||
        state.inDesktop ||
        (state.si !== 2 && state.si !== 3)
      )
        return;
      state.drawSlide();
      if (!lite) state.requestFrame();
    });
  }
  /* Monitor slides and live desktop */
  function refreshMonitor() {
    // Keep the last desktop on screen while its next theme/language decodes.
    if (!state.viewing && state.desktopKey !== desktopVariant()) loadDesktop();
    else state.drawSlide();
  }
  return {
    getDesktop,
    getPreview,
    initialDesktop,
    browseProjects,
    loadDesktop,
    loadPrints,
    refreshMonitor
  };
}
