import { setupMonitor } from './monitor-bridge.js?v=82';
import { setupScroll } from './scroll-step.js?v=82';

function loadImg(src) {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });
}
function loadQR() {
  return new Promise((res) => {
    if (window.qrcode) return res(window.qrcode);
    const s = document.createElement('script');
    s.src = 'assets/vendor/qrcode.js';
    const finish = (value) => {
      clearTimeout(timer);
      s.onload = s.onerror = null;
      res(value);
    };
    const timer = setTimeout(() => finish(window.qrcode || null), 3500);
    s.onload = () => finish(window.qrcode || null);
    s.onerror = () => finish(null);
    document.head.appendChild(s);
  });
}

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
  let cv = document.getElementById('gl');
  const { play, pans, warmup } = audio;
  const saveContact = () => document.getElementById('vcard').click();
  const globe = document.getElementById('globe'),
    lamp = document.getElementById('lamp');
  // A local clock is sufficient for the window light. The lamp remains manual.
  function windowLight() {
    const now = new Date(),
      hour = now.getHours() + now.getMinutes() / 60;
    const angle = ((hour - 12) * Math.PI) / 12;
    const sun = Math.cos(angle),
      warm = Math.exp(-sun * sun * 5);
    const brightness = (sun + 1) / 2;
    root.style.setProperty('--window-x', Math.round(50 + 38 * Math.sin(angle)) + '%');
    root.style.setProperty(
      '--window-light',
      'rgb(' +
        Math.round(223 + 32 * brightness + 14 * warm) +
        ' ' +
        Math.round(230 + 23 * brightness - 9 * warm) +
        ' ' +
        Math.round(242 + 6 * brightness - 46 * warm) +
        ')'
    );
    return { brightness, warm };
  }
  const options = {
    touch,
    reduce,
    theme: root.dataset.theme,
    lang: root.lang,
    sky: windowLight(),
    projectCount: projects.querySelectorAll('details').length,
    previewRev: workspace.dataset.previewRev
  };
  const studioURL = 'studio.js?v=82';
  const sceneContacts = contacts.map(({ href, textContent }) => ({ href, textContent }));
  let worker,
    handlers,
    openingTimer,
    generation = 0,
    viewport,
    loadingStudio,
    ready = false,
    fallback = false,
    stage = 0,
    screen = null,
    guard,
    sizeObserver;
  let onPage = false,
    software = false,
    display;
  const frames = [];
  const queued = [];
  const input = new AbortController(),
    signal = input.signal;
  function dispatch(msg) {
    if (onPage) handlers?.[msg.type]?.(msg);
    else worker.postMessage(msg);
  }
  function send(type, details = {}) {
    if (signal.aborted) return;
    const msg = { type, ...details };
    if (ready) dispatch(msg);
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
  function loadStudio() {
    if (loadingStudio) return loadingStudio;
    const script = document.createElement('script');
    script.src = studioURL;
    const loaded = new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = reject;
    });
    const scriptReady = loaded.catch((error) => {
      script.remove();
      loadingStudio = null;
      throw error;
    });
    document.head.append(script);
    const fonts = new Promise((resolve) => {
      const timeout = setTimeout(resolve, 2500);
      document.fonts.ready.then(resolve, resolve).finally(() => clearTimeout(timeout));
    });
    loadingStudio = Promise.all([loadQR(), scriptReady, fonts]);
    return loadingStudio;
  }
  async function enableLite() {
    if (fallback || signal.aborted) return;
    fallback = true;
    stopRenderer();
    const revision = generation;
    input.abort();
    sizeObserver?.disconnect();
    queued.length = 0;
    root.classList.remove('gl');
    root.dataset.renderer = 'lite';
    try {
      const [qr] = await loadStudio();
      if (revision !== generation) return;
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
      if (revision !== generation) {
        liteHandles?.dispose?.();
        return;
      }
      handlers = liteHandles;
    } catch (error) {
      if (revision !== generation) return;
      console.error(error);
      root.classList.add('nogl');
    }
    finishOpening();
    if (root.classList.contains('nogl')) announce.textContent = '';
  }
  // A transferred canvas cannot be reclaimed. Mount the same Three.js scene on a fresh canvas.
  async function startOnPage(useCanvas = false) {
    if (signal.aborted || fallback || (onPage && (!useCanvas || software))) return;
    onPage = true;
    software = useCanvas;
    stopRenderer();
    const revision = generation;
    if (ready) {
      options.theme = root.dataset.theme;
      options.lang = root.lang;
    }
    ready = false;
    const replacement = cv.cloneNode(false);
    cv.replaceWith(replacement);
    cv = replacement;
    try {
      const [qr] = await loadStudio();
      if (revision !== generation) return;
      let didStart = false;
      const nextHandlers = await window.startStudio({
        ...options,
        canvas: cv,
        contacts: sceneContacts,
        stage,
        viewport,
        qr,
        loadImg,
        software,
        send(type, data) {
          if (revision !== generation) {
            if (type === 'frame') data.image.close();
            return;
          }
          if (type === 'ready' && !handlers) didStart = true;
          else receive({ data: { type, data } });
        }
      });
      if (revision !== generation) {
        nextHandlers?.dispose?.();
        return;
      }
      handlers = nextHandlers;
      if (didStart) receive({ data: { type: 'ready' } });
    } catch (error) {
      if (revision !== generation) return;
      console.warn(software ? 'Canvas unavailable.' : 'On-page WebGL unavailable.', error);
      if (!software) return startOnPage(true);
      enableLite();
    }
  }
  function watchStartup() {
    clearTimeout(guard);
    // Background tabs may suspend worker animation frames until the tab is visible again.
    if (!ready && !onPage && worker && !document.hidden) guard = setTimeout(startOnPage, 20000);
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
    generation++;
    clearTimeout(guard);
    clearTimeout(openingTimer);
    drainFrames();
    handlers?.dispose?.();
    handlers = null;
    if (!worker) return;
    const retired = worker;
    worker = null;
    retired.onerror = null;
    retired.onmessage = ({ data: message }) => {
      if (message.type === 'frame') message.data.image.close();
    };
    try {
      retired.postMessage({ type: 'dispose' });
    } finally {
      // Give the worker a turn to process disposal before terminating it.
      setTimeout(() => retired.terminate(), 100);
    }
  }
  addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    stopRenderer();
    input.abort();
    sizeObserver?.disconnect();
  });

  if (location.protocol === 'file:') return enableLite();
  const controlStyles = new WeakMap();
  function setControlStyle(element, name, value) {
    let previous = controlStyles.get(element);
    if (!previous) {
      previous = new Map();
      controlStyles.set(element, previous);
    }
    if (previous.get(name) === value) return;
    previous.set(name, value);
    element.style.setProperty(name, value);
  }

  const scene = {
    get ready() {
      return ready;
    },
    get canvas() {
      return cv;
    },
    get height() {
      return viewport?.height;
    },
    get screen() {
      return screen;
    },
    get stage() {
      return stage;
    }
  };
  const monitor = setupMonitor({ workspace, viewer, root, signal, send, setControlStyle });
  const scroll = setupScroll({ workspace, projects, scene, signal, monitor, send, reduce, touch });
  function project({ lamp: light, x, y, size, dx, dy, stage: view, bounds, zooming }) {
    stage = view;
    screen = bounds;
    const { covered, scrolled } = scroll;
    monitor.project({ view, bounds, zooming, scrolled, covered });
    viewer.project(bounds);
    // Use the projected lamp and the card's position on the monitor. The
    // close-up brings the card towards the center of the stereo field.
    const stereo = (x) => Math.max(-0.8, Math.min(0.8, (2 * x) / viewport.width - 1));
    pans.lampOn = pans.lampOff = light.visible ? stereo(light.x) : 0.65;
    pans.card = stereo(bounds.left + (bounds.right - bounds.left) * 0.0365);
    const hideExpand = zooming || view === 0 || bounds.cornerY < 0 || bounds.cornerX > innerWidth;
    if (viewer.expand.hidden !== hideExpand) viewer.expand.hidden = hideExpand;
    if (zooming) return;
    if (!hideExpand) {
      const width = bounds.cornerX - bounds.left;
      const barH = (width * 43) / 1600;
      const traySlot = (width * 78) / 1600;
      setControlStyle(viewer.expand, 'left', Math.round(bounds.cornerX - traySlot) + 'px');
      setControlStyle(
        viewer.expand,
        'top',
        Math.round(width < 460 ? bounds.cornerY - 22 : bounds.cornerY + barH / 2) + 'px'
      );
      setControlStyle(
        viewer.expand,
        '--face',
        Math.round(Math.min(18, Math.max(12, (width * 25) / 1600))) + 'px'
      );
    }
    // Subpixel camera drift should not trigger full style recalculation.
    const px = (value) => Math.round(value * 2) / 2 + 'px';
    setControlStyle(lamp, '--lamp-visible', light.visible ? 'visible' : 'hidden');
    setControlStyle(lamp, '--lx', px(light.x));
    setControlStyle(lamp, '--ly', px(light.y));
    setControlStyle(lamp, '--lw', px(light.w));
    setControlStyle(lamp, '--lh', px(light.h));
    setControlStyle(globe, '--gx', px(x));
    setControlStyle(globe, '--gy', px(y));
    setControlStyle(globe, '--diameter', px(size));
    setControlStyle(globe, '--label-x', px(dx));
    setControlStyle(globe, '--label-y', px(dy));
  }
  function present() {
    if (fallback || !worker) {
      drainFrames();
      return;
    }
    let data = frames.shift();
    if (!data) return;
    // After a page stall, skip stale images so input does not stay behind.
    while (frames.length > 1) {
      data.image.close();
      worker.postMessage({ type: 'presented' });
      const next = frames.shift();
      next.controls ??= data.controls;
      data = next;
    }
    if (cv.width !== data.image.width) cv.width = data.image.width;
    if (cv.height !== data.image.height) cv.height = data.image.height;
    display.transferFromImageBitmap(data.image);
    worker.postMessage({ type: 'presented' });
    if (data.controls) project(data.controls);
    if (frames.length) requestAnimationFrame(present);
  }
  const behavior = reduce ? 'instant' : 'smooth';
  let loaded = 0;
  function receive({ data: { type, data } }) {
    if (fallback || signal.aborted) {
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
        ready = true;
        root.style.removeProperty('--loaded');
        viewer.bind((delta) => send('viewer', { delta }));
        root.dataset.renderer = software ? 'canvas' : onPage ? 'webgl' : 'worker';
        root.dataset.view = stage;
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
          if (scrollY === 0 && stage === 0) send('navigate', { key: 'PageDown' });
        }
        break;
      case 'frame':
        frames.push(data);
        // Show the opening image at once. Afterwards, two frames that arrive
        // within one refresh take separate refreshes instead of losing one.
        if (!ready) present();
        else if (frames.length === 1) requestAnimationFrame(present);
        break;
      case 'controls':
        project(data);
        break;
      case 'cursor':
        if (cv.style.cursor !== data) cv.style.cursor = data;
        break;
      case 'audio':
        play(data);
        break;
      case 'announce':
        announce.textContent = data;
        break;
      case 'projects':
        projects.scrollIntoView({ behavior, block: 'start' });
        break;
      case 'contact':
        contacts[data]?.click();
        break;
      case 'saveContact':
        saveContact();
        break;
      case 'expand':
        viewer.open();
        break;
      case 'monitorTap':
        monitor.monitorTap(data);
        break;
      case 'preview':
        viewer.preview(data);
        break;
      case 'slide':
        viewer.draw(data);
        break;
      case 'top':
        window.scrollTo({ top: 0, behavior });
        break;
      case 'scrollBy':
        window.scrollBy(0, data);
        break;
      case 'failed':
        if (software) enableLite();
        else startOnPage(onPage);
        break;
    }
  }
  try {
    // The first ResizeObserver notification provides layout dimensions without forcing reflow.
    sizeObserver = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height || fallback) return;
      scroll.resize(height);
      const pixels = entry.devicePixelContentBoxSize?.[0];
      // Some Chromium configurations report CSS pixels in both observer boxes.
      viewport = {
        width,
        height,
        dpr: devicePixelRatio,
        pixelWidth: Math.max(pixels?.inlineSize || 0, Math.round(width * devicePixelRatio)),
        pixelHeight: Math.max(pixels?.blockSize || 0, Math.round(height * devicePixelRatio))
      };
      if (worker || onPage) {
        send('resize', { viewport });
        scroll.syncPageScroll(true);
        return;
      }
      if (!window.Worker || !window.OffscreenCanvas?.prototype.transferToImageBitmap)
        return startOnPage();
      try {
        display = cv.getContext('bitmaprenderer');
        if (!display) return startOnPage();
        worker = new Worker(studioURL);
        worker.onerror = () => startOnPage();
        worker.onmessage = receive;
        const canvas = new OffscreenCanvas(1, 1);
        worker.postMessage(
          { ...options, type: 'start', canvas, viewport, contacts: sceneContacts },
          [canvas]
        );
        watchStartup();
      } catch {
        startOnPage();
      }
    });
    // Start observing immediately so worker + WebGL2 context boot overlaps
    // with opening image decode instead of waiting for opening.complete.
    const box =
      'devicePixelContentBoxSize' in ResizeObserverEntry.prototype
        ? 'device-pixel-content-box'
        : 'content-box';
    sizeObserver.observe(workspace, { box });
  } catch {
    return enableLite();
  }
  function refreshLight() {
    if (document.hidden) return;
    options.sky = windowLight();
    if (ready) send('sky', { sky: options.sky });
  }
  const clock = setInterval(refreshLight, 300000);
  signal.addEventListener('abort', () => clearInterval(clock), { once: true });
  document.addEventListener('visibilitychange', refreshLight, { signal });
  addEventListener('themechange', () => send('theme', { theme: root.dataset.theme }), { signal });
  addEventListener(
    'portfolio-language',
    (e) => send('language', { detail: e.detail, lang: root.lang }),
    { signal }
  );
  globe.addEventListener('rotate-globe', (e) => send('rotate', { detail: e.detail }), { signal });
  globe.addEventListener('reset-globe', () => send('reset'), { signal });
  lamp.addEventListener('click', () => send('lamp'), { signal });
  addEventListener('blur', () => send('blur'), { signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      watchStartup();
      send('visibility', { hidden: document.hidden });
    },
    { signal }
  );
  const tide = workspace.querySelector('.project-tide');
  function pointer(e) {
    if ((scroll.scrolled && e.type === 'pointermove' && !e.buttons) || tide.contains(e.target))
      return;
    if (e.type === 'pointermove' && screen && stage > 0) {
      viewer.expand.classList.toggle(
        'reveal',
        e.clientX >= screen.left &&
          e.clientX <= screen.right &&
          e.clientY >= screen.top &&
          e.clientY <= screen.bottom
      );
    }
    if (!e.isPrimary || e.target.closest('button')) return;
    if (e.type === 'pointerdown' && e.button === 0) {
      try {
        workspace.setPointerCapture(e.pointerId);
      } catch {}
    }
    const { pointerId, pointerType, button, buttons, isPrimary, clientX, clientY } = e;
    send(e.type, { pointerId, pointerType, button, buttons, isPrimary, clientX, clientY });
  }
  for (const type of [
    'pointerdown',
    'pointermove',
    'pointerup',
    'pointercancel',
    'lostpointercapture'
  ])
    workspace.addEventListener(type, pointer, { signal });
  addEventListener(
    'keydown',
    (e) => {
      if (
        scrollY > 0 ||
        e.isComposing ||
        viewer.dialog.open ||
        document.getElementById('lb').open ||
        (e.target instanceof Element &&
          e.target.closest('input,textarea,select,[contenteditable],.tx'))
      )
        return;
      const { key, code, ctrlKey, metaKey, altKey, repeat } = e;
      if (stage === 2) send('keydown', { code, ctrlKey, metaKey, altKey, repeat });
      if (ctrlKey || altKey || metaKey) return;
      if (
        e.target instanceof Element &&
        ((key === ' ' && e.target.closest('button')) || e.target.closest('a,dialog'))
      )
        return;
      // Like the wheel, these keys scroll the page until the scene can respond.
      if (!ready && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' '].includes(key)) return;
      if (
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'PageUp'].includes(key) ||
        (stage < 2 && ['ArrowDown', 'PageDown', ' '].includes(key))
      ) {
        e.preventDefault();
        monitor.cancelWallpaper();
        if (
          (key === 'ArrowLeft' || key === 'ArrowRight') &&
          monitor.browse(key === 'ArrowRight' ? 1 : -1)
        )
          return;
        send('navigate', { key, repeat });
      } else if (key.toLowerCase() === 'f' && !repeat) send('navigate', { key });
    },
    { signal }
  );
  addEventListener(
    'keyup',
    (e) => {
      if (ready) send('keyup', { code: e.code });
    },
    { signal }
  );
}
