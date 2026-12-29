// Renderers used when the worker cannot draw: on-page WebGL, then canvas, then lite.
import { loadImg, loadStudio } from './studio-loader.js?v=84';

export function createFallbacks({
  state,
  root,
  workspace,
  announce,
  contacts,
  viewer,
  play,
  options,
  studioURL,
  input,
  queued,
  stopRenderer,
  finishOpening,
  receive,
  saveContact
}) {
  const sceneContacts = contacts.map(({ href, textContent }) => ({ href, textContent }));
  async function enableLite() {
    if (state.fallback || input.signal.aborted) return;
    state.fallback = true;
    stopRenderer();
    const revision = state.generation;
    input.abort();
    state.sizeObserver?.disconnect();
    queued.length = 0;
    root.classList.remove('gl');
    root.dataset.renderer = 'lite';
    try {
      const [qr] = await loadStudio(studioURL);
      if (revision !== state.generation) return;
      const liteHandles = await window.startStudio({
        ...options,
        theme: root.dataset.theme,
        workspace,
        announce,
        contacts,
        play,
        loadImg,
        qr,
        viewer,
        saveContact
      });
      if (revision !== state.generation) {
        liteHandles?.dispose?.();
        return;
      }
      state.handlers = liteHandles;
    } catch (error) {
      if (revision !== state.generation) return;
      console.error(error);
      root.classList.add('nogl');
    }
    finishOpening();
    if (root.classList.contains('nogl')) announce.textContent = '';
  }
  // A transferred canvas cannot be reclaimed. Mount the same Three.js scene on a fresh canvas.
  async function startOnPage(useCanvas = false) {
    if (input.signal.aborted || state.fallback) return;
    if (state.onPage && (!useCanvas || state.software)) return;
    state.onPage = true;
    state.software = useCanvas;
    stopRenderer();
    const revision = state.generation;
    if (state.ready) {
      options.theme = root.dataset.theme;
      options.lang = root.lang;
    }
    state.ready = false;
    const replacement = state.canvas.cloneNode(false);
    state.canvas.replaceWith(replacement);
    state.canvas = replacement;
    try {
      const [qr] = await loadStudio(studioURL);
      if (revision !== state.generation) return;
      let didStart = false;
      const nextHandlers = await window.startStudio({
        ...options,
        canvas: state.canvas,
        contacts: sceneContacts,
        stage: state.stage,
        viewport: state.viewport,
        qr,
        loadImg,
        software: state.software,
        send(type, data) {
          if (revision !== state.generation) {
            if (type === 'frame') data.image.close();
            return;
          }
          if (type === 'ready' && !state.handlers) didStart = true;
          else receive({ data: { type, data } });
        }
      });
      if (revision !== state.generation) {
        nextHandlers?.dispose?.();
        return;
      }
      state.handlers = nextHandlers;
      if (didStart) receive({ data: { type: 'ready' } });
    } catch (error) {
      if (revision !== state.generation) return;
      console.warn(state.software ? 'Canvas unavailable.' : 'On-page WebGL unavailable.', error);
      if (!state.software) return startOnPage(true);
      enableLite();
    }
  }
  return { enableLite, startOnPage, sceneContacts };
}
