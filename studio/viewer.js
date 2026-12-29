import { drawText, FINDER_RECT, SCREEN } from './config.js?v=82';
import { renderPresentationSlide } from './slides.js?v=82';
export function createViewer({
  state,
  inWorker,
  options,
  lite,
  send,
  surface,
  english,
  tr,
  handlers,
  curP,
  cache,
  software,
  lifecycle,
  sc
}) {
  const { contacts, viewport } = options;
  const { width: SW, height: SH } = SCREEN;
  const N_S = SCREEN.slideCount,
    screenLinks = [];
  let slideRevision = 0,
    presentation = null;
  const { loadDesktop, loadPrints } = cache;
  async function publishSlide() {
    const revision = ++slideRevision;
    const links = screenLinks.map((r) => ({
      id: contacts.indexOf(r.link),
      x: (r.x0 * 100) / SW,
      y: (r.y0 * 100) / SH,
      w: ((r.x1 - r.x0) * 100) / SW,
      h: ((r.y1 - r.y0) * 100) / SH
    }));
    const image = inWorker ? await createImageBitmap(presentation) : presentation;
    if (lifecycle.disposed || !state.viewing || state.inDesktop || revision !== slideRevision) {
      image.close?.();
      return;
    }
    const frame = { image, index: state.si, total: N_S, links };
    if (lite) options.viewer.draw(frame);
    else send('slide', frame);
  }
  function changeViewer(delta) {
    state.viewing = delta !== null;
    state.inDesktop = delta === 'os';
    if (state.inDesktop) return;
    if (!state.viewing) {
      presentation = null;
      if (state.deferredSize) {
        const size = state.deferredSize;
        state.deferredSize = null;
        handlers.resize({ viewport: size });
      }
      state.si = 0;
      drawSlide(curP());
      if (!lite) state.requestFrame();
      return;
    }
    state.si = (state.si + delta + N_S) % N_S;
    drawSlide(curP());
  }
  // Respond immediately. A second tap opens the slide that was under the
  // pointer at the beginning of the gesture, even if the next slide has links.
  // Outside Slide mode, a single tap opens the visible desktop instead.
  function openMonitor() {
    if (lite) options.viewer.open();
    else send('expand');
  }
  // Avoid an 18 MB texture upload the first time the camera moves to the monitor.
  // Size the slide from its largest projected width, in physical pixels.
  // Grow in steps so small resize events never reallocate a live texture.
  function fitSlideTexture() {
    // The Canvas desktop sources are already 1600px wide. Upscaling only
    // increases the cost of drawing the same pixels back down to the monitor.
    // The desktop images are 1600px on both rendering paths. Only the
    // fullscreen vector slides can gain detail from a larger drawing surface.
    if (!presentation) presentation = surface();
    const width = Math.min(viewport?.pixelWidth || SW, ((viewport?.pixelHeight || SH) * SW) / SH);
    const scale = Math.max(1, Math.min(2, Math.ceil((width / SW) * 4) / 4));
    if (presentation.width < SW * scale) {
      presentation.width = SW * scale;
      presentation.height = Math.round(SH * scale);
    }
  }
  function drawDesktop(canvas, desktop, finder) {
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = !lite && software ? 'low' : 'high';
    if (desktop) {
      g.drawImage(desktop, 0, 0, SW, SH);
      // Same window bounds as the profile in ilmi/export.mjs.
      if (finder) g.drawImage(finder, ...FINDER_RECT);
    } else {
      const p = curP();
      g.fillStyle = state.dark ? '#2b2827' : '#f3eee7';
      g.fillRect(0, 0, SW, SH);
      drawText(g, 'Zul Ilmi Ihsan', 300, 445, 138, 750, p.fg);
      drawText(g, tr('Buka iLmi', 'Open iLmi'), 300, 555, 50, 600, p.fg2);
    }
  }
  function showDesktop(p) {
    loadDesktop();
    const preview = {
      ink: state.desktopImage ? p.fg : p.ink,
      index: state.desktopImage && state.finderImage ? state.project : -1
    };
    if (lite) {
      drawDesktop(sc, state.desktopImage, state.finderImage);
      options.viewer.preview(preview);
      return;
    }
    send('preview', preview);
    state.showPanel(p);
  }
  function drawSlide(p = curP()) {
    if (lifecycle.disposed) return;
    if (state.inDesktop) return;
    screenLinks.length = 0;
    if (!state.viewing) return showDesktop(p);
    if (state.si > 0 && state.si <= 3) loadPrints();
    fitSlideTexture();
    renderPresentationSlide({
      canvas: presentation,
      index: state.si,
      palette: p,
      portrait: state.portrait,
      prints: state.prints,
      contacts,
      english: english(),
      tr,
      screenLinks
    });
    publishSlide().catch((error) => console.error('Slide publication failed', error));
  }

  return { changeViewer, openMonitor, drawSlide, drawDesktop };
}
