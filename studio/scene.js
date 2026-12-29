import * as cameraMod from './camera.js?v=84';
import { SCREEN } from './config.js?v=84';
import { bindInput } from './input.js?v=84';
import { createRenderPipeline } from './render.js?v=84';
import { createSceneInput, setupScene } from './scene-setup.js?v=84';
import { compileStudio } from './warmup.js?v=84';
export async function runScene(context) {
  const {
    options,
    handlers,
    lifecycle,
    state,
    modules,
    renderer,
    nativeAA,
    art,
    viewer,
    cache,
    portraitReady,
    inWorker,
    surface,
    send,
    play
  } = context;
  const { prepareQR, prepareCardThemes, prepareNextCard, backRegions } = art;
  const { initialDesktop, browseProjects } = cache;
  const { openMonitor } = viewer;
  const SW = SCREEN.width;
  const THREE = modules[0];
  const { canvas: cv, software, viewport, reduce, qr } = options;
  const input = createSceneInput();
  let covered = false,
    wallpaperTimer,
    lazyTimer;
  state.requestFrame = requestFrame;
  lifecycle.onDispose(() => {
    readyToRender = false;
    clearTimeout(idleTimer);
    clearTimeout(wallpaperTimer);
    clearTimeout(lazyTimer);
    state.paint?.destroy?.();
  });
  let readyToRender = false,
    idleTimer = 0,
    inFlight = 0;
  const {
    cam,
    scene,
    rig,
    globe,
    globeMotion,
    monitor,
    keyboard,
    room,
    lighting,
    pendantLight,
    moveMouse,
    applyAll,
    paint,
    mkTex,
    detailMap
  } = setupScene(context, input, requestFrame);
  const { badge, lanyard, pts, DT, stepRope, wakeRope, flipCard } = rig;
  const { strapM, straps, HW } = lanyard;
  const { core, cardG } = badge;
  const { MX, MY, screen, screenShade, wallpaper, satinLight } = monitor;
  const { mount } = globe;
  const { releaseKeys, moveKeys } = keyboard;
  const { lampHome, lampDiameter, moveLamp } = pendantLight;
  const { updateLighting } = lighting;
  handlers.presented = () => {
    inFlight = Math.max(0, inFlight - 1);
    if (input.waitingForDisplay) {
      input.waitingForDisplay = false;
      requestFrame();
    }
  };
  function requestFrame() {
    if (lifecycle.disposed) return;
    clearTimeout(wallpaperTimer);
    clearTimeout(lazyTimer);
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = 0;
    }
    // Don't queue full-size bitmaps behind a blocked page. The next frame
    // uses the latest camera and pointer state after a display slot opens.
    // The third slot covers the frame being drawn while two await display.
    if (inFlight >= 3) {
      input.waitingForDisplay = true;
      return;
    }
    if (
      validSize(viewport) &&
      readyToRender &&
      !input.pending &&
      !input.hidden &&
      !state.viewing &&
      (!started || (!covered && input.scrollY < viewport.height))
    ) {
      input.pending = true;
      lifecycle.schedule(frame);
    }
  }
  let stirred = false;
  function drift() {
    idleTimer = 0;
    stirred = true;
    if (
      input.hidden ||
      input.scrollY > 0 ||
      state.viewing ||
      input.down ||
      input.drag ||
      globeMotion.grabbed ||
      rig.moving ||
      reduce
    )
      return;
    rig.drift();
  }
  handlers.theme = (e) => {
    options.theme = e.theme;
    applyAll();
  };
  handlers.visibility = (e) => {
    input.hidden = e.hidden;
    last = null;
    releaseKeys();
    requestFrame();
  };
  handlers.scroll = (e) => {
    const previous = input.scrollY,
      wasCovered = covered;
    input.scrollY = e.scrollY;
    covered = !!e.covered;
    if (
      (wasCovered && !covered) ||
      (previous >= viewport.height && input.scrollY < viewport.height) ||
      (previous > 0 && input.scrollY === 0)
    )
      requestFrame();
  };
  /* Camera stages: 0 nametag, 1 monitor, 2 full desk */
  const cur = { x: 0, y: 0, d: 5, e: 0, par: 1, cover: 0, orbit: 0 },
    tgt = {},
    from = {},
    KEYS = Object.keys(cur);
  let elapsed = 0,
    duration = 0,
    cameraTime = 0;

  let ox = 0,
    oy = 0;
  const look = new THREE.Vector3();
  const stageT = (s) => cameraMod.computeStagePose(THREE, viewport, s);
  function setTgt(ms) {
    Object.assign(from, cur);
    Object.assign(tgt, stageT(input.stage));
    duration = reduce ? 0 : ms;
    elapsed = 0;
    cameraTime = performance.now();
    requestFrame();
  }
  const pipeline = createRenderPipeline({
    THREE,
    options,
    renderer,
    nativeAA,
    lifecycle,
    cam,
    scene,
    badge,
    room,
    lighting,
    paint,
    pendantLight,
    state,
    input,
    handlers,
    stageT,
    setTgt
  });
  const { layout, validSize, renderDesk, resolveQuad, motion } = pipeline;
  layout();
  Object.assign(cur, stageT(options.stage || 0));
  input.stage = options.stage || 0;
  setTgt(0);

  /* Pointer and keyboard interactions */

  bindInput({
    THREE,
    handlers,
    options,
    cam,
    badge,
    monitor,
    lanyard,
    backRegions,
    send,
    play,
    openMonitor,
    browseProjects,
    flipCard,
    requestFrame,
    wakeRope,
    setTgt,
    input,
    lifecycle,
    keyboard
  });
  let started = false;

  let last = null;
  const projectControls = cameraMod.createControlProjector({
    THREE,
    cam,
    cv,
    viewport,
    software,
    renderer,
    nativeAA,
    resolveQuad,
    lampHome,
    lampDiameter,
    ...globe,
    screen,
    monitorX: MX,
    monitorY: MY,
    cardGroup: cardG,
    strapPoints: pts,
    strapHalfWidth: HW
  });
  function frame(now) {
    input.pending = false;
    if (input.hidden || state.viewing || !readyToRender) {
      last = null;
      return;
    }
    // Time asleep is not simulation time. Start a fresh gesture with one
    // physics step instead of jumping through up to four steps at once.
    const dt = last === null ? DT : Math.min(0.067, Math.max(0, (now - last) / 1000));
    last = now;
    const cardChanged = rig.update(now, dt);
    const spin = globeMotion.animate(now);
    // Long browser stalls must not skip the entire dolly in one frame.
    if (elapsed < duration && now > cameraTime) {
      elapsed = Math.min(duration, elapsed + Math.min(50, now - cameraTime));
      cameraTime = now;
    }
    const t = duration ? elapsed / duration : 1;
    // The projected size is proportional to 1/d. Ease that size so both
    // directions cover the same screen distance at the same pace.
    const progress = t * t * (3 - 2 * t);
    const ease = (progress * from.d) / ((1 - progress) * tgt.d + progress * from.d);
    for (const k of KEYS) cur[k] = THREE.MathUtils.lerp(from[k], tgt[k], ease);
    scene.fog.near = cur.d + 1.2;
    scene.fog.far = cur.d + 7;
    wallpaper.value = THREE.MathUtils.smoothstep(cur.cover, 0.32, 0.9);
    satinLight.material.opacity = (0.165 - 0.08 * lighting.daylight) * (1 - wallpaper.value);
    satinLight.visible = satinLight.material.opacity > 0.001;
    satinLight.position.x = MX - (cur.orbit + ox) * 0.18;
    // Keep the Canvas camera still between zooms so pointer tracking only
    // repaints the physical mouse. WebGL continues to orbit the desk.
    const parallax = reduce || software ? 0 : cur.par;
    const nx = input.tx * 0.44 * parallax,
      ny = -input.ty * 0.22 * parallax;
    ox = THREE.MathUtils.damp(ox, nx, 16, dt);
    oy = THREE.MathUtils.damp(oy, ny, 16, dt);
    look.set(cur.x, cur.y, 0);
    cam.position.set(cur.x + cur.orbit + ox, cur.y + cur.e + oy, cur.d);
    cam.lookAt(look);
    const swinging = moveLamp(dt),
      dimming = updateLighting(dt);
    const typing = moveKeys(now, dt),
      tracking = moveMouse(now, dt, cur);
    // The small shade swing stays inside the stationary click target.
    const controlsMoving = t < 1 || Math.abs(nx - ox) + Math.abs(ny - oy) > 1e-4;
    let controls;
    if (input.controlsDirty || controlsMoving || (state.liveMonitor && cardChanged)) {
      mount.updateMatrixWorld();
      controls = projectControls(t < 1, input.stage);
      if (renderer && monitor.active) {
        const edge = Math.min(1, Math.max(0.16, (controls.bounds.cardRight + 10) / SW));
        screen.material.uniforms.coveredFrom.value = edge;
        screenShade.scale.x = edge;
        screenShade.position.x = MX - 0.96 * (1 - edge);
      }
    }
    input.controlsDirty = controlsMoving;
    // Resolve a single higher-resolution frame when interaction and physics settle.
    const animating =
      swinging ||
      dimming ||
      typing ||
      tracking ||
      spin < 1 ||
      t < 1 ||
      rig.moving ||
      Math.abs(nx - ox) + Math.abs(ny - oy) > 1e-4;
    // Do not drop to motion resolution for a tiny pointer movement.
    // Stop the parallax below the subpixel threshold before resolving the final frame.
    // Only zoom and room-wide lighting changes need a moving-frame pixel budget.
    // Canvas already separates the diffuse light from full-resolution detail.
    // Keep its buffers allocated throughout a stationary light change.
    const highRes = software ? t === 1 : pipeline.supersample && !animating && !globeMotion.grabbed;
    // Resolve clipped antialiased edges once when the interaction settles.
    const cardSettled = cardChanged && !animating && !globeMotion.grabbed;
    if (paint && cardSettled) paint.invalidate();
    renderDesk(highRes, cardChanged && !cardSettled, t === 1 && !input.drag, now);
    // Commit the rendered bezel and its DOM projection as a single frame.
    if (inWorker) {
      inFlight++;
      send('frame', { image: cv.transferToImageBitmap(), controls });
    } else if (controls) send('controls', controls);
    if (!started) {
      started = true;
      send('ready');
    }
    if (!animating) last = null;
    if (animating) requestFrame();
    else {
      schedulePrint();
      if (input.wantWallpaper) wallpaperTimer = setTimeout(() => handlers.prepareWallpaper(), 120);
      if (!reduce && !state.viewing && input.scrollY === 0 && !input.down && !globeMotion.grabbed)
        // The badge first stirs soon after the opening still has faded.
        idleTimer = setTimeout(drift, stirred ? 11000 + Math.random() * 10000 : 1100);
    }
  }

  // Compile with the final shader features while the CPU prepares the prints.
  // Changing the artwork later only changes sampler contents.
  strapM.map = state.dark ? straps.dark : straps.light;

  scene.fog = new THREE.Fog(0xeaecee, cur.d + 1.2, cur.d + 7);
  const programs = renderer
    ? compileStudio({
        THREE,
        cam,
        scene,
        renderer,
        nativeAA,
        motion,
        send,
        surface,
        mkTex,
        detailMap,
        strapM,
        core,
        lifecycle
      })
    : null;
  programs?.catch(() => {});
  // The QR encoder is only needed when painting the back. Let GPU compilation
  // and asset loading get underway before this synchronous worker import.
  if (inWorker) {
    try {
      importScripts('assets/vendor/qrcode.js');
    } catch {}
  }
  prepareQR(inWorker ? self.qrcode : qr);
  [state.portrait, state.desktopImage] = await Promise.all([portraitReady, initialDesktop]);
  if (lifecycle.disposed) return handlers;
  await prepareCardThemes();
  if (lifecycle.disposed) return handlers;
  applyAll();
  await programs;
  if (lifecycle.disposed) return handlers;
  // The back is culled on the opening frame. Upload its print before the first flip.
  if (renderer && badge.back.material.map) renderer.initTexture(badge.back.material.map);
  // Let the strap settle first, so the badge appears exactly where the opening still shows it.
  for (let i = 0; i < 240; i++) stepRope();
  readyToRender = true;
  requestFrame();
  // Bake the remaining three card language/theme variants lazily after first frame.
  function schedulePrint() {
    if (
      lifecycle.disposed ||
      input.pending ||
      input.waitingForDisplay ||
      input.hidden ||
      state.viewing ||
      input.scrollY > 0
    )
      return;
    clearTimeout(lazyTimer);
    lazyTimer = setTimeout(() => {
      if (input.hidden || input.scrollY > 0 || state.viewing || input.down) return;
      prepareNextCard()
        .then((more) => {
          if (more) schedulePrint();
        })
        .catch((error) => console.error('Card preparation failed', error));
    }, 350);
  }
  return handlers;
}
