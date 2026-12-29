import { layoutControls, setControlStyle } from './control-layout.js?v=84';
import { createFallbacks } from './fallbacks.js?v=84';
import { bridgeInput } from './input-bridge.js?v=84';
import { setupMonitor } from './monitor-bridge.js?v=84';
import { sceneCommands } from './scene-commands.js?v=84';
import { setupScroll } from './scroll-step.js?v=84';
import { watchLight, windowLight } from './sky.js?v=84';
import {
  measureViewport,
  observeDevicePixels,
  presentFrame,
  retireWorker
} from './worker-link.js?v=84';

export function startRenderer({
  root,
  announce,
  workspace,
  projects,
  contacts,
  viewer,
  audio,
  reduce,
  touch
}) {
  const { play, pans, warmup } = audio;
  const globe = document.getElementById('globe'),
    lamp = document.getElementById('lamp');
  const options = {
    touch,
    reduce,
    theme: root.dataset.theme,
    lang: root.lang,
    sky: windowLight(root),
    projectCount: projects.querySelectorAll('details').length,
    previewRev: workspace.dataset.previewRev
  };
  const saveContact = () => document.getElementById('vcard').click();
  const studioURL = 'studio.js?v=84';
  let worker, openingTimer, guard, display;
  // Shared with the fallbacks and, as the scene, with scrolling and input.
  const state = {
    canvas: document.getElementById('gl'),
    handlers: null,
    generation: 0,
    viewport: undefined,
    sizeObserver: undefined,
    ready: false,
    fallback: false,
    onPage: false,
    software: false,
    stage: 0,
    screen: null,
    get height() {
      return this.viewport?.height;
    }
  };
  const frames = [];
  const queued = [];
  const input = new AbortController(),
    signal = input.signal;
  function dispatch(msg) {
    if (state.onPage) state.handlers?.[msg.type]?.(msg);
    else worker.postMessage(msg);
  }
  function send(type, details = {}) {
    if (signal.aborted) return;
    const msg = { type, ...details };
    if (state.ready) dispatch(msg);
    else if (type !== 'pointermove' || details.buttons) {
      const last = queued.at(-1);
      if (
        last?.type === type &&
        ['pointermove', 'resize', 'scroll', 'wheel', 'rotate'].includes(type)
      )
        queued.pop();
      if (queued.length < 60) queued.push(msg);
    }
  }
  function watchStartup() {
    clearTimeout(guard);
    // Background tabs may suspend worker animation frames until the tab is visible again.
    if (!state.ready && !state.onPage && worker && !document.hidden)
      guard = setTimeout(startOnPage, 20000);
  }

  function finishOpening() {
    document.getElementById('opening')?.remove();
    window.__releaseBootScroll?.();
  }
  function drainFrames() {
    for (const { image } of frames) image.close();
    frames.length = 0;
  }
  function stopRenderer() {
    state.generation++;
    clearTimeout(guard);
    clearTimeout(openingTimer);
    drainFrames();
    state.handlers?.dispose?.();
    state.handlers = null;
    if (!worker) return;
    retireWorker(worker);
    worker = null;
  }
  addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    stopRenderer();
    input.abort();
    state.sizeObserver?.disconnect();
  });

  const { enableLite, startOnPage, sceneContacts } = createFallbacks({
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
  });
  if (location.protocol === 'file:') return enableLite();
  const monitor = setupMonitor({ workspace, viewer, root, signal, send, setControlStyle });
  const scroll = setupScroll({
    workspace,
    projects,
    scene: state,
    signal,
    monitor,
    send,
    reduce,
    touch
  });
  function project(controls) {
    state.stage = controls.stage;
    state.screen = controls.bounds;
    layoutControls(controls, {
      viewer,
      globe,
      lamp,
      pans,
      viewport: state.viewport,
      scroll,
      monitor
    });
  }
  function present() {
    if (state.fallback || !worker) {
      drainFrames();
      return;
    }
    const controls = presentFrame(frames, worker, state.canvas, display);
    if (controls) project(controls);
    if (frames.length) requestAnimationFrame(present);
  }
  const commands = sceneCommands({
    projects,
    contacts,
    viewer,
    monitor,
    announce,
    play,
    reduce,
    saveContact
  });
  let loaded = 0;
  function receive({ data: { type, data } }) {
    if (state.fallback || signal.aborted) {
      if (type === 'frame') data.image.close();
      return;
    }
    switch (type) {
      case 'progress':
        // A replacement renderer starts over; the ink never runs backwards.
        loaded = Math.max(loaded, data);
        root.style.setProperty('--loaded', loaded);
        break;
      case 'ready':
        clearTimeout(guard);
        state.ready = true;
        root.style.removeProperty('--loaded');
        viewer.bind((delta) => send('viewer', { delta }));
        root.dataset.renderer = state.software ? 'canvas' : state.onPage ? 'webgl' : 'worker';
        root.dataset.view = state.stage;
        root.classList.add('gl');
        // Matches the #opening fade in styles.css.
        clearTimeout(openingTimer);
        openingTimer = setTimeout(() => {
          finishOpening();
          monitor.scheduleWallpaper();
        }, 600);
        window.__releaseBootScroll?.();
        announce.textContent = '';
        warmup();
        for (const msg of queued) dispatch(msg);
        queued.length = 0;
        // A replacement renderer starts at the top even on a restored page.
        scroll.syncPageScroll(true);
        // Honor a scroll intent captured while 3D was booting by gliding into stage 1.
        if (window.__bootScroll) {
          window.__bootScroll = false;
          if (scrollY === 0 && state.stage === 0) send('navigate', { key: 'PageDown' });
        }
        break;
      case 'frame':
        frames.push(data);
        // Show the opening image at once. Afterwards, two frames that arrive
        // within one refresh take separate refreshes instead of losing one.
        if (!state.ready) present();
        else if (frames.length === 1) requestAnimationFrame(present);
        break;
      case 'controls':
        project(data);
        break;
      case 'cursor':
        if (state.canvas.style.cursor !== data) state.canvas.style.cursor = data;
        break;
      case 'failed':
        if (state.software) enableLite();
        else startOnPage(state.onPage);
        break;
      default:
        commands[type]?.(data);
    }
  }
  try {
    // The first ResizeObserver notification provides layout dimensions without forcing reflow.
    state.sizeObserver = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height || state.fallback) return;
      scroll.resize(height);
      state.viewport = measureViewport(entry);
      if (worker || state.onPage) {
        send('resize', { viewport: state.viewport });
        scroll.syncPageScroll(true);
        return;
      }
      if (!window.Worker || !window.OffscreenCanvas?.prototype.transferToImageBitmap)
        return startOnPage();
      try {
        display = state.canvas.getContext('bitmaprenderer');
        if (!display) return startOnPage();
        worker = new Worker(studioURL);
        worker.onerror = () => startOnPage();
        worker.onmessage = receive;
        const canvas = new OffscreenCanvas(1, 1);
        worker.postMessage(
          { ...options, type: 'start', canvas, viewport: state.viewport, contacts: sceneContacts },
          [canvas]
        );
        watchStartup();
      } catch {
        startOnPage();
      }
    });
    observeDevicePixels(state.sizeObserver, workspace);
  } catch {
    return enableLite();
  }
  watchLight(root, signal, (sky) => {
    options.sky = sky;
    if (state.ready) send('sky', { sky });
  });
  addEventListener('themechange', () => send('theme', { theme: root.dataset.theme }), { signal });
  addEventListener(
    'portfolio-language',
    (e) => send('language', { detail: e.detail, lang: root.lang }),
    { signal }
  );
  bridgeInput({
    workspace,
    viewer,
    globe,
    lamp,
    signal,
    send,
    monitor,
    scroll,
    scene: state,
    watchStartup
  });
}
