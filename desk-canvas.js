import { createCanvasLayers } from './studio/canvas-layers.js?v=84';
import { createCanvasParts } from './studio/canvas-parts.js?v=84';
// Canvas fallback for browsers without a usable WebGL context. The camera, mesh
// transforms, picking and strap simulation are shared with the WebGL renderer.
export function createDeskPainter(objects) {
  const {
    cv,
    cam,
    V,
    artwork,
    screen,
    display,
    wallpaper,
    mount,
    legend,
    pendant,
    lampHome,
    lampDiameter,
    cardShadow,
    cardG,
    front,
    CW,
    CH,
    mouse,
    stride,
    RM,
    rPos,
    activeKeys,
    satinLight,
    options
  } = objects;
  let { fc, bc } = objects;
  let lastSwing, lastX, lastZ, lastPitch, hadKeys;
  let minX, minY, maxX, maxY;
  const [day, night] = artwork;
  const base = cv.getContext('2d', { alpha: false });
  let g = base,
    panelLeft = 0,
    panelTop = 0,
    lastPanelZ;
  if (!g || !day || !night) throw new Error('Desk artwork unavailable');
  // During a fade the lighting can use fewer pixels, but the text must stay
  // at display resolution. Rasterize just the visible glass when it changes.
  const glass = document.createElement('canvas');
  glass.className = 'monitor-detail';
  glass.setAttribute('aria-hidden', 'true');
  glass.hidden = true;

  const panel = glass.getContext('2d');
  if (!panel) throw new Error('Monitor canvas unavailable');
  let panelDirty = true,
    reflectionDirty = false,
    lastPlate,
    lastReflection,
    lastReflectionVersion;
  const closeup = document.createElement('canvas');
  const closeupContext = closeup.getContext('2d', { alpha: false });
  let closeupReady = false;
  let fullWidth = 0,
    fullHeight = 0,
    quickWidth = 0,
    quickHeight = 0;
  let motionPixels = 1280 * 720,
    lastMotion = 0,
    samples = 0,
    late = 0;
  // Adjust the next transition, never the one being displayed. Ignore the
  // first frames (image decode) and isolated stalls rather than chasing FPS.
  function motionSize(now, full) {
    if (full) {
      lastMotion = 0;
      return;
    }
    if (!lastMotion) {
      if (samples >= 6) {
        if (late > samples * 0.15) motionPixels = Math.max(960 * 540, motionPixels * 0.85);
        else if (late === 0) motionPixels = Math.min(fullWidth * fullHeight, motionPixels * 1.15);
      }
      const scale = Math.min(1, Math.sqrt(motionPixels / (fullWidth * fullHeight)));
      quickWidth = Math.round(fullWidth * scale);
      quickHeight = Math.round(fullHeight * scale);
      samples = late = 0;
    } else if (now - lastMotion < 250) {
      if (++samples > 2 && now - lastMotion > 21) late++;
    }
    lastMotion = now;
  }
  let changed = true,
    lastLight = -1,
    previousCard = null,
    lastZCamera;
  const p = new V();
  function project(x, y, z, node) {
    p.set(x, y, z);
    if (node) p.applyMatrix4(node.matrixWorld);
    p.project(cam);
    if (g === panel)
      return [((1 + p.x) * fullWidth) / 2 - panelLeft, ((1 - p.y) * fullHeight) / 2 - panelTop];
    return [((1 + p.x) * cv.width) / 2, ((1 - p.y) * cv.height) / 2];
  }

  const layers = createCanvasLayers(objects, project);
  const { backdrop, levels, prepareMonitor } = layers;
  const { paintBadge, paintFurniture, paintScreen, plane, globe, setTarget } = createCanvasParts(
    objects,
    layers,
    project,
    visibleBox,
    base,
    panel,
    () => fullHeight
  );
  function damage(x, y, width, height) {
    g.rect(x, y, width, height);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + width);
    maxY = Math.max(maxY, y + height);
  }
  function region(x, y, z, width, height, toTop = false) {
    const [cx, cy] = project(x, y, z);
    const scale = (cv.height * display.projectionScale) / (2 * (cam.position.z - z));
    const top = toTop ? 0 : Math.floor(cy - height * scale);
    damage(
      Math.floor(cx - (width * scale) / 2),
      top,
      Math.ceil(width * scale) + 2,
      Math.ceil(cy + height * scale) - top
    );
  }
  function visibleBox(x, y, z, halfWidth, halfHeight, halfDepth) {
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (const dx of [-halfWidth, halfWidth])
      for (const dy of [-halfHeight, halfHeight])
        for (const dz of [-halfDepth, halfDepth]) {
          const [px, py] = project(x + dx, y + dy, z + dz);
          // Objects crossing the near plane are handed back to Canvas.
          if (p.z < -1 || !Number.isFinite(px + py)) return true;
          left = Math.min(left, px);
          right = Math.max(right, px);
          top = Math.min(top, py);
          bottom = Math.max(bottom, py);
        }
    return right >= minX - 2 && left <= maxX + 2 && bottom >= minY - 2 && top <= maxY + 2;
  }
  function paint(daylight, full, cardMoved, stationary, now) {
    if (fullWidth <= 0 || fullHeight <= 0) return;
    motionSize(now, full);
    const w = full ? fullWidth : quickWidth,
      h = full ? fullHeight : quickHeight;
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
      changed = true;
    }
    cam.updateMatrixWorld();
    // Only these transforms are used by Canvas artwork and pointer picking.
    mount.updateMatrixWorld();
    screen.updateMatrixWorld();
    pendant.updateMatrixWorld();
    mouse.updateMatrixWorld();
    cardG.updateMatrixWorld();
    g.resetTransform();
    // Resizing the drawing buffer resets all Canvas 2D sampling settings.
    g.imageSmoothingQuality = 'low';
    // The same projection drives picking and drawing. Keep both old and new
    // bounds so an animated object never leaves pixels behind.
    const detail = stationary && wallpaper.value === 0 && !cardMoved;
    if (detail === glass.hidden) {
      glass.hidden = !detail;
      panelDirty = changed = true;
    }
    const all =
      !full || changed || !previousCard || lastLight !== daylight || lastZCamera !== cam.position.z;
    const plate = legend.material.map.image;
    const card = full && !detail && (all || cardMoved) ? cardBounds() : previousCard;
    minX = w;
    minY = h;
    maxX = 0;
    maxY = 0;
    if (!all) {
      g.save();
      g.beginPath();
      if (cardMoved) {
        if (previousCard) {
          const left = Math.min(previousCard.left, card.left);
          damage(left, 0, Math.max(previousCard.right, card.right) - left, h);
          if (previousCard.shadow) damage(...previousCard.shadow);
        }
        if (card.shadow) damage(...card.shadow);
      }
      if (plate !== lastPlate || globe.moved)
        region(mount.position.x, 0.24, mount.position.z, 0.37, 0.37);
      if (reflectionDirty && satinLight.visible) region(0.16, 0.001, 0.72, 2.8, 0.42);
      if (pendant.rotation.z !== lastSwing)
        region(lampHome.x, lampHome.y, lampHome.z, lampDiameter + 0.24, lampDiameter, true);
      if (
        mouse.position.x !== lastX ||
        mouse.position.z !== lastZ ||
        mouse.rotation.x !== lastPitch
      )
        region(1.19, 0.035, 0.86, 1.06, 0.47);
      if (activeKeys.size || hadKeys) region(0.16, 0.055, 0.86, 1.93, 0.4);
      g.clip();
    } else {
      minX = minY = 0;
      maxX = w;
      maxY = h;
    }
    const globeMoved = globe.moved;
    const lampMoved = pendant.rotation.z !== lastSwing;
    const canCache = closeupContext && full && stationary && wallpaper.value === 1;
    if (all || globeMoved || lampMoved || !stationary) closeupReady = false;
    changed = reflectionDirty = false;
    lastPlate = plate;
    lastLight = daylight;
    previousCard = card;
    lastZCamera = cam.position.z;
    lastSwing = pendant.rotation.z;
    lastX = mouse.position.x;
    lastZ = mouse.position.z;
    lastPitch = mouse.rotation.x;
    hadKeys = activeKeys.size > 0;
    if (canCache && closeupReady) {
      // The close-up camera and furniture stay fixed during a card flip.
      // Restore the dirty region from the cached scene before drawing the card.
      const x = Math.max(0, minX),
        y = Math.max(0, minY);
      const width = Math.min(w, maxX) - x,
        height = Math.min(h, maxY) - y;
      if (width > 0 && height > 0) {
        g.drawImage(closeup, x, y, width, height, x, y, width, height);
        paintBadge(daylight, stationary && !cardMoved, fc, bc);
      }
      g.resetTransform();
      if (!all) g.restore();
      return;
    }
    if (all) backdrop(daylight);
    const saveCloseup = canCache && all && !cardMoved;
    try {
      if (saveCloseup) {
        if (closeup.width !== w || closeup.height !== h) {
          closeup.width = w;
          closeup.height = h;
        }
        g = closeupContext;
        setTarget(g);
        g.resetTransform();
      }
      paintFurniture(daylight, detail, plate);
    } finally {
      g = base;
      setTarget(g);
    }
    if (saveCloseup) {
      closeupReady = true;
      g.resetTransform();
      g.drawImage(closeup, 0, 0);
    }
    if (!detail) paintBadge(daylight, stationary && !cardMoved, fc, bc);
    else if (panelDirty || lastPanelZ !== cam.position.z) {
      // The silhouette and desktop are stationary during a light change.
      // Reuse one transparent, pixel-aligned layer for the display and badge.
      const [cx, cy] = project(0, 0, 0, screen);
      const pixels =
        (fullHeight * display.projectionScale) / (2 * (cam.position.z - screen.position.z));
      panelLeft = Math.floor((cx * fullWidth) / w - 1.23 * pixels);
      panelTop = Math.floor((cy * fullHeight) / h - 0.73 * pixels);
      const pw = Math.ceil(2.31 * pixels),
        ph = Math.ceil(1.84 * pixels);
      if (glass.width !== pw || glass.height !== ph) {
        glass.width = pw;
        glass.height = ph;
      }
      const x = options.viewport.width / fullWidth,
        y = options.viewport.height / fullHeight;
      Object.assign(glass.style, {
        left: panelLeft * x + 'px',
        top: panelTop * y + 'px',
        width: pw * x + 'px',
        height: ph * y + 'px'
      });
      panel.resetTransform();
      panel.clearRect(0, 0, pw, ph);
      g = panel;
      setTarget(g);
      try {
        paintScreen();
        paintBadge(daylight, stationary && !cardMoved, fc, bc);
      } finally {
        g = base;
        setTarget(g);
      }
      panelDirty = false;
      lastPanelZ = cam.position.z;
    }
    g.resetTransform();
    if (!all) g.restore();
  }
  function cardBounds() {
    let left = Infinity,
      right = -Infinity;
    for (let i = 0; i <= RM; i += 4) {
      const j = 3 * i * stride;
      const [x] = project(rPos[j], rPos[j + 1], rPos[j + 2]);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
    const padding =
      (cv.height * display.projectionScale) / (2 * (cam.position.z - cardG.position.z - 0.14));
    left -= 0.095 * padding;
    right += 0.15 * padding;
    for (const x of [-CW / 2, CW / 2])
      for (const y of [-CH / 2, CH / 2]) {
        const [edge] = project(x, y, 0, front);
        left = Math.min(left, edge - 0.014 * padding);
        right = Math.max(right, edge + 0.014 * padding);
      }
    let shadow;
    if (cardShadow.visible) {
      const { position, scale } = cardShadow;
      // Use the same affine projection as the shadow itself, including the
      // foreshortening at the edges of the close-up.
      plane(position.x, position.y, position.z, scale.x, scale.y, null, true);
      const { a, b, c, d, e, f } = g.getTransform();
      const hw = (Math.abs(a) * scale.x + Math.abs(c) * scale.y) / 2;
      const hh = (Math.abs(b) * scale.x + Math.abs(d) * scale.y) / 2;
      shadow = [
        Math.floor(e - hw) - 1,
        Math.floor(f - hh) - 1,
        Math.ceil(hw * 2) + 4,
        Math.ceil(hh * 2) + 4
      ];
      g.resetTransform();
    }
    return { left: Math.floor(left - 2), right: Math.ceil(right + 2), shadow };
  }
  paint.resize = (w, h) => {
    fullWidth = w;
    fullHeight = h;
    // Keep a stable buffer size for each zoom or fade; restore native detail
    // on the last frame. Local animation always uses the full buffer.
    lastMotion = samples = late = 0;
    panelDirty = changed = true;
  };
  paint.card = (variant) => {
    // A translation only changes the back. The next flip reads it directly.
    const sameFront = fc === variant.front;
    fc = variant.front;
    bc = variant.back;
    if (sameFront && !glass.hidden && front.matrixWorld.elements[0] > 0) return;
    panelDirty = true;
    if (glass.hidden) changed = true;
  };
  paint.monitorChanged = () => {
    // The new card, strap and monitor artwork share the same theme and
    // language. Commit them together when the desktop has finished decoding.
    const reflection = satinLight.material.map;
    if (lastReflection !== reflection || lastReflectionVersion !== reflection.version)
      reflectionDirty = true;
    lastReflection = reflection;
    lastReflectionVersion = reflection.version;
    panelDirty = true;
    if (glass.hidden) changed = true;
  };
  paint.invalidate = (...sources) => {
    if (glass.hidden || !sources.length) changed = true;
    if (!sources.length) panelDirty = true;
    for (const source of sources) levels.delete(source);
  };
  paint.prepareMonitor = prepareMonitor;
  cv.after(glass);
  paint.destroy = () => glass.remove();
  return paint;
}
