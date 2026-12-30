export const desktopURL = 'ilmi/index.html?v=85';

export function setupMonitor({ workspace, viewer, root, signal, send, setControlStyle }) {
  let embedded,
    stage = 0,
    screen = null,
    monitorFailed = false,
    pendingTap,
    mountTimer = 0,
    wallpaperTimer = 0,
    wasZooming = false,
    autoOpen = false,
    autoTimer = 0;
  function cancelMountTimer() {
    if (!mountTimer) return;
    clearTimeout(mountTimer);
    mountTimer = 0;
  }
  function cancelWallpaper() {
    clearTimeout(wallpaperTimer);
  }
  function scheduleWallpaper() {
    cancelWallpaper();
    if (signal.aborted || document.hidden || scrollY > 0 || navigator.connection?.saveData) return;
    wallpaperTimer = setTimeout(() => {
      wallpaperTimer = 0;
      if (!signal.aborted && !document.hidden && !scrollY && !wasZooming) send('prepareWallpaper');
    }, 1800);
  }
  function syncMonitorCover() {
    if (!embedded?.hasAttribute('data-live')) return;
    const active = !embedded.hasAttribute('data-sleep') && !embedded.hasAttribute('data-dolly');
    send('monitorCover', { active });
  }
  function setMonitorSleep(sleep) {
    if (!embedded || embedded.hasAttribute('data-sleep') === sleep) return;
    embedded.toggleAttribute('data-sleep', sleep);
    syncMonitorCover();
    if (!sleep && embedded.hasAttribute('data-ready')) syncMonitorClip();
  }
  function setMonitorDolly(dolly) {
    if (!embedded || embedded.hasAttribute('data-dolly') === dolly) return;
    embedded.toggleAttribute('data-dolly', dolly);
    syncMonitorCover();
    if (!dolly && embedded.hasAttribute('data-ready')) syncMonitorClip();
  }
  function syncMonitorClip(bounds = screen) {
    if (!embedded || embedded.hasAttribute('data-sleep') || !bounds) return;
    setControlStyle(embedded, '--card-right', bounds.cardRight + 'px');
    setControlStyle(embedded, '--strap', bounds.strap + 'px');
    setControlStyle(embedded, '--card-top', bounds.cardTop + 'px');
  }
  function monitorTap(point) {
    if (monitorFailed || stage === 0 || scrollY > 0 || viewer.dialog.open) return;
    if (embedded && !embedded.isConnected) embedded = null;
    if (!embedded) {
      pendingTap = point;
      cancelMountTimer();
      mountMonitor();
      return;
    }
    if (!embedded.hasAttribute('data-ready')) {
      pendingTap = point;
      return;
    }
    // A press on the preview can finish just before the live desktop takes over.
    const doc = embedded?.contentDocument;
    if (!doc) return;
    const target = doc.elementFromPoint(point.x, point.y);
    target
      ?.closest('.shortcuts button,.dock button,.bar button,.about-app button,.finder-app button')
      ?.click();
  }
  function mountMonitor() {
    const frame = document.createElement('iframe');
    embedded = frame;
    frame.id = 'monitor-os';
    frame.title = 'iLmi';
    frame.inert = true;
    if (viewer.expand.dataset.project !== undefined)
      frame.dataset.project = viewer.expand.dataset.project;
    const failed = () => {
      if (frame !== embedded || frame.hasAttribute('data-ready')) return;
      clearTimeout(timer);
      frame.remove();
      embedded = null;
      monitorFailed = true;
      send('monitorFallback');
    };
    frame.addEventListener('ilmi-error', failed, { once: true });
    frame.addEventListener(
      'ilmi-ready',
      () => {
        const doc = frame.contentDocument;
        if (!doc) {
          failed();
          return;
        }
        clearTimeout(timer);
        frame.dataset.ready = '';
        frame.inert = stage === 0 || scrollY > 0;
        syncMonitorClip();
        // Keep the matching baked desktop during navigation. Hand off to
        // the interactive surface once, on the first real monitor input.
        const intent = new AbortController();
        function activate() {
          intent.abort();
          frame.dataset.live = '';
          syncMonitorClip();
          send('monitorReady');
        }
        // Warm the other theme only after the user settles into idle so GPU
        // texture uploads never collide with camera transitions.
        scheduleWallpaper();
        const listen = { capture: true, passive: true, signal: intent.signal };
        for (const type of ['pointermove', 'pointerdown', 'wheel', 'focusin', 'click']) {
          doc.addEventListener(type, activate, listen);
        }
        frame.addEventListener('ilmi-browse', activate, listen);
        if (pendingTap) {
          const point = pendingTap;
          pendingTap = null;
          // Let the first window reach its final coordinates before replaying a tap.
          requestAnimationFrame(() => requestAnimationFrame(() => monitorTap(point)));
        }
      },
      { once: true }
    );
    frame.addEventListener('ilmi-light', (e) => send('monitorLight', { light: e.detail }));
    frame.addEventListener('ilmi-expand', viewer.open);
    frame.addEventListener('ilmi-navigate', (e) => send('navigate', { key: e.detail }));
    frame.addEventListener('error', failed, { once: true });
    if (screen) {
      setControlStyle(frame, 'transform', screen.transform);
      setControlStyle(frame, '--strap', screen.strap + 'px');
      setControlStyle(frame, '--card-top', screen.cardTop + 'px');
      setControlStyle(frame, '--card-right', screen.cardRight + 'px');
    }
    const timer = setTimeout(failed, 12000);
    frame.src = desktopURL;
    workspace.insertBefore(frame, viewer.expand);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        frame.remove();
        if (embedded === frame) embedded = null;
      },
      { once: true }
    );
  }

  signal.addEventListener(
    'abort',
    () => {
      cancelMountTimer();
      cancelWallpaper();
      clearTimeout(autoTimer);
    },
    { once: true }
  );

  // The worker stops posting frames once the dolly settles, so the phone
  // handoff polls on a timer instead of waiting for the next frame.
  function tryAutoOpen() {
    autoTimer = 0;
    if (!autoOpen || viewer.dialog.open || signal.aborted) return;
    if (stage !== 1 || wasZooming || !embedded?.hasAttribute('data-ready')) {
      autoTimer = setTimeout(tryAutoOpen, 250);
      return;
    }
    autoOpen = false;
    viewer.open();
  }

  function project({ view, bounds, zooming, scrolled, covered }) {
    if (embedded && !embedded.isConnected) embedded = null;
    if (stage !== view) {
      pendingTap = null;
      stage = view;
      root.dataset.view = view;
      // A phone portrait frame cannot make the 16:9 monitor readable, so
      // hand off to the fullscreen desktop once the dolly settles.
      autoOpen = view === 1 && innerWidth < 500 && innerHeight > innerWidth;
      if (autoOpen && !autoTimer) autoTimer = setTimeout(tryAutoOpen, 250);
    }
    // Wait until the camera settles and the user pauses scrolling so booting
    // React inside the iframe never stalls consecutive camera transitions.
    if (view > 0 && !zooming && !scrolled && !viewer.dialog.open && !embedded && !monitorFailed) {
      if (!mountTimer)
        mountTimer = setTimeout(() => {
          mountTimer = 0;
          if (
            !viewer.dialog.open &&
            stage > 0 &&
            !scrolled &&
            !wasZooming &&
            !embedded &&
            !monitorFailed &&
            !signal.aborted
          )
            mountMonitor();
        }, 80);
    } else if (mountTimer && (view === 0 || zooming || scrolled)) {
      cancelMountTimer();
    }
    screen = bounds;
    if (embedded && embedded.parentElement === workspace) {
      const live = embedded.hasAttribute('data-live');
      const sleep = bounds.bottom <= 0 || covered || (!live && (scrolled || zooming || view === 0));
      // Hide a live iframe with visibility:hidden during camera dolly instead of
      // display:none so Chromium skips compositing without destroying layout on wake.
      const dolly = live && !sleep && (zooming || view === 0);
      if (!sleep && !dolly) {
        setControlStyle(embedded, 'transform', bounds.transform);
        syncMonitorClip(bounds);
      }
      setMonitorSleep(sleep);
      setMonitorDolly(dolly);
      const inert = view === 0 || zooming || scrolled || !embedded.hasAttribute('data-ready');
      if (embedded.inert !== inert) embedded.inert = inert;
    }
    wasZooming = zooming;
  }

  function syncScroll({ y, covered, pinned }) {
    if (embedded?.parentElement !== workspace) return;
    const scrolled = y > 0;
    const sleep = covered || (scrolled && !embedded.hasAttribute('data-live'));
    const inert = stage === 0 || scrolled || !embedded.hasAttribute('data-ready');
    if (embedded.inert !== inert) embedded.inert = inert;
    if (sleep) setMonitorSleep(true);
    else if (screen?.bottom > 0 && (y === 0 || (pinned > 0 && y <= pinned * 0.25)))
      setMonitorSleep(false);
  }

  function browse(direction) {
    if (stage === 0 || !embedded?.hasAttribute('data-ready')) return false;
    embedded.dispatchEvent(new CustomEvent('ilmi-browse', { detail: direction }));
    return true;
  }

  return { project, syncScroll, monitorTap, browse, scheduleWallpaper, cancelWallpaper };
}
