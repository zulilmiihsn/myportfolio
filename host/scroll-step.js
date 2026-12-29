export function setupScroll({ workspace, projects, scene, signal, monitor, send, reduce, touch }) {
  let pinned = 0;
  let scrolled = false,
    covered = false;
  // Drive the actual page position so the curve, mist, row reveals and hit
  // targets follow the same scroll timeline. No extra translation on top.
  let stepFrame = 0,
    stepFrom = 0,
    stepTo = 0,
    stepStart = 0,
    stepY = 0,
    lastStep = 0;
  function cancelStep() {
    if (stepFrame) cancelAnimationFrame(stepFrame);
    stepFrame = 0;
  }
  // Estimate the CSS page-rise displacement for wheel compensation only.
  // The curve's time handles are close to thirds, so sampling its vertical
  // cubic directly avoids reading a computed transform during scrolling.
  function advanceStep(now) {
    stepFrame = 0;
    if (Math.abs(scrollY - stepY) > 1 || document.hidden) return;
    lastStep = now;
    const t = Math.min(1, Math.max(0, (now - stepStart) / 180));
    stepY = stepTo + (stepFrom - stepTo) * (1 - t) ** 2;
    // Finish promptly at the desk so the overlay clears its hit targets.
    window.scrollTo({ top: stepY, behavior: 'instant' });
    if (t < 1 && stepY !== stepTo) stepFrame = requestAnimationFrame(advanceStep);
  }
  function softenStep(e) {
    // Keep continuous trackpad and touch movement on the native scroll timeline.
    // For a discrete wheel notch, ease out the jump on the two flat layers only.
    const delta = e.deltaY,
      y = scrollY;
    if (
      !scene.ready ||
      !e.cancelable ||
      e.defaultPrevented ||
      reduce ||
      touch ||
      !pinned ||
      e.deltaMode !== 0 ||
      e.deltaX ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.shiftKey ||
      !Number.isInteger(delta) ||
      Math.abs(delta) < 48 ||
      Math.abs(delta) > pinned * 0.3 ||
      y < 0
    )
      return;
    if (stepFrame && Math.abs(y - stepY) > 1) cancelStep();
    if (y > pinned) return;
    // Retarget the same effects from their current visual offset. In particular,
    // a quick reversal must not discard the unfinished part of the last notch.
    const remaining = stepFrame ? stepTo - y : 0;
    // Preserve queued distance in the same direction. On reversal, start
    // from the visible position if the old target would keep us moving away.
    const distance = (remaining + delta) * delta > 0 ? remaining + delta : delta;
    const target = Math.max(0, y + distance);
    if (target === y) return cancelStep();
    e.preventDefault();
    if (y === 0 && target > 0) workspace.classList.add('scrolled');
    stepFrom = stepY = y;
    stepTo = target;
    // Wheel input can arrive after the current animation timestamp. Advance
    // from the previous frame so another notch never inserts a zero step.
    if (!stepFrame) lastStep = performance.now() - 1000 / 60;
    stepStart = lastStep;
    if (!stepFrame) stepFrame = requestAnimationFrame(advanceStep);
  }
  function syncPageScroll(reset = false) {
    const y = Math.max(0, scrollY);
    if (reset) cancelStep();
    // The camera is fixed. Only crossing a visibility boundary changes the
    // desk's input, iframe or rendering state, even on high-rate trackpads.
    const nextCovered = pinned > 0 ? y >= pinned * 0.96 : y >= (scene.height || innerHeight);
    if (!reset && scrolled === y > 0 && covered === nextCovered) return;
    scrolled = y > 0;
    covered = nextCovered;
    workspace.classList.toggle('scrolled', scrolled);
    monitor.syncScroll({ y, covered, pinned });
    // CSS owns the pinned distance. It is zero when the browser or user opts out of the transition.
    send('scroll', { scrollY: y, covered });
  }
  addEventListener('scroll', () => syncPageScroll(), { passive: true, signal });
  addEventListener('pageshow', () => syncPageScroll(true), { signal });
  signal.addEventListener('abort', cancelStep, { once: true });
  for (const type of ['pointerdown', 'keydown'])
    addEventListener(type, cancelStep, { capture: true, signal });
  addEventListener('blur', cancelStep, { signal });
  let wheelTime = -Infinity,
    wheelDirection = 0,
    nativeScroll = false;
  workspace.addEventListener(
    'wheel',
    (e) => {
      // Until the scene can respond, the wheel scrolls the page.
      if (!scene.ready || e.ctrlKey || e.metaKey || !e.deltaY) return;
      if (scrollY > 0 || stepFrame) return softenStep(e);
      const { clientX, clientY, deltaY, deltaMode } = e;
      const now = performance.now(),
        direction = Math.sign(deltaY);
      const { screen, stage } = scene;
      if (now - wheelTime > 145 || direction !== wheelDirection) {
        nativeScroll =
          stage === 2 &&
          deltaY > 0 &&
          screen &&
          (clientX < screen.left ||
            clientX > screen.right ||
            clientY < screen.top ||
            clientY > screen.bottom);
      }
      wheelTime = now;
      wheelDirection = direction;
      if (nativeScroll) return softenStep(e);
      monitor.cancelWallpaper();
      e.preventDefault();
      send('wheel', { clientX, clientY, deltaY, deltaMode, canvas: e.target === scene.canvas });
    },
    { passive: false, signal }
  );
  projects.addEventListener('wheel', softenStep, { passive: false, signal });

  return {
    syncPageScroll,
    resize(height) {
      pinned = workspace.parentElement.offsetHeight - height;
    },
    get scrolled() {
      return scrolled;
    },
    get covered() {
      return covered;
    }
  };
}
