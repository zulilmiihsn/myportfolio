import { createBadge } from './badge.js?v=82';
import * as cameraMod from './camera.js?v=82';
import { CAMERA, CARD, MONITOR, PALETTE as PAL, SCREEN } from './config.js?v=82';
import * as globeMod from './globe.js?v=82';
import { bindInput } from './input.js?v=82';
import * as keyboardMod from './keyboard.js?v=82';
import { createLighting } from './lighting.js?v=82';
import { createMonitor } from './monitor.js?v=82';
import { createPendant } from './pendant.js?v=82';
import { createRenderPipeline } from './render.js?v=82';
import { createRoom } from './room.js?v=82';
import * as ropeMod from './rope.js?v=82';
import * as shadersMod from './shaders.js?v=82';
import * as shadowsMod from './shadows.js?v=82';
import { compileStudio } from './warmup.js?v=82';
export async function runScene({
  options,
  handlers,
  lifecycle,
  state,
  modules,
  renderer,
  hardware,
  pendant,
  parts,
  RB,
  RoomEnvironment,
  artwork,
  nativeAA,
  art,
  viewer,
  cache,
  portraitReady,
  inWorker,
  surface,
  send,
  play,
  curP,
  tr,
  english,
  sc
}) {
  const THREE = modules[0];
  const { canvas: cv, software, viewport, reduce, qr } = options;
  const { width: SW, height: SH } = SCREEN;
  const { width: CW, height: CH, clip: CLIP } = CARD;

  const {
    drawCard,
    prepareQR,
    prepareCardThemes,
    cardVariants,
    printTexture,
    fc,
    bc,
    backRegions
  } = art;
  const { openMonitor, drawDesktop } = viewer;
  const { getDesktop, initialDesktop, browseProjects, refreshMonitor } = cache;
  const input = {
    stage: 0,
    tx: 0,
    ty: 0,
    flip: 0,
    down: null,
    drag: false,
    clickUntil: 0,
    controlsDirty: true,
    scrollY: 0,
    hidden: false,
    pending: false,
    waitingForDisplay: false,
    wantWallpaper: false
  };
  let covered = false,
    paint,
    twisting = false,
    wallpaperTimer,
    lazyTimer;
  state.requestFrame = requestFrame;
  lifecycle.onDispose(() => {
    readyToRender = false;
    clearTimeout(idleTimer);
    clearTimeout(wallpaperTimer);
    clearTimeout(lazyTimer);
    paint?.destroy?.();
  });
  let sleeping = false,
    quiet = 0,
    readyToRender = false,
    idleTimer = 0;
  let inFlight = 0;
  const V = THREE.Vector3;
  if (renderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
  }
  const maxAniso = renderer ? renderer.capabilities.getMaxAnisotropy() : 1;
  const aniso = Math.min(4, maxAniso);
  const mkTex = (c) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return lifecycle.track(t);
  };
  // CanvasTexture still generates mipmaps. Avoid converting the source to sRGB during upload.
  // Keep their bytes intact and decode the sampled colors in the shader instead.
  function artworkTexture(canvas) {
    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 1;
    if (typeof ImageBitmap !== 'undefined' && canvas instanceof ImageBitmap) texture.flipY = false;
    return lifecycle.track(texture);
  }
  const detailMap = shadersMod.createDetailMap(THREE, 0.64);
  const printedMap = shadersMod.createPrintedMap(THREE, 0.64);
  const strapMap = shadersMod.createPrintedMap(THREE, 1.0);
  const scene = new THREE.Scene();
  lifecycle.onDispose(() => lifecycle.trackScene(scene));
  const cam = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
  // Keep the globe aligned with its hit area using the same camera and renderer as the desk.
  const globe = globeMod.createGlobeSystem({
    THREE,
    renderer,
    scene,
    surface,
    mkTex,
    detailMap,
    atlasImage: modules[4],
    initialLang: options.lang,
    aniso
  });

  const { mount, earth, legend, plates } = globe;
  for (const plate of Object.values(plates)) lifecycle.track(plate);
  const globeMotion = globeMod.createGlobeMotion({
    THREE,
    english,
    earth,
    requestFrame,
    handlers,
    reduce
  });
  const { turnGlobe } = globeMotion;
  handlers.language = (e) => {
    options.lang = e.lang;
    legend.material.map = plates[options.lang];
    turnGlobe(e.detail);
    drawCard(curP());
    if (!state.liveMonitor || state.viewing) refreshMonitor();
  };

  const pendantLight = createPendant({
    THREE,
    V,
    pendant,
    renderer,
    scene,
    viewport,
    surface,
    mkTex,
    handlers,
    reduce,
    requestFrame,
    parts
  });
  const { lampHome, lampDiameter, moveLamp, bloom } = pendantLight;
  const room = createRoom({
    THREE,
    scene,
    modules,
    surface,
    software,
    lampHome,
    renderer,
    artworkTexture,
    shadersMod,
    earth,
    nativeAA,
    lifecycle
  });
  const { wallMix, deskM, deskEnv, furnished } = room;
  const monitor = createMonitor({
    state,
    THREE,
    scene,
    renderer,
    software,
    hardware,
    MONITOR,
    SW,
    SH,
    sc,
    surface,
    mkTex,
    artworkTexture,
    shadersMod,
    handlers,
    curP,
    requestFrame,
    options,
    getDesktop,
    cardVariants,
    printTexture,
    drawDesktop,
    lifecycle,
    input,
    cam
  });
  const {
    MX,
    MY,
    mL,
    mR,
    mT,
    mB,
    mF,
    mouse,
    clip,
    screen,
    screenShade,
    display,
    wallpaper,
    satinLight
  } = monitor;
  /* Keyboard */
  const keyboard = keyboardMod.createKeyboardSystem({
    THREE,
    RoundedBoxGeometry: RB,
    renderer,
    scene,
    surface,
    mkTex,
    detailMap,
    maxAniso,
    monitorX: MX,
    reduce,
    play,
    requestFrame
  });

  const { activeKeys, releaseKeys, moveKeys } = keyboard;
  lifecycle.onDispose(releaseKeys);

  /* Desk contact shadows */
  const { footprint, mouseShadow, penumbra, cardShadow } = shadowsMod.createDeskShadows({
    THREE,
    renderer,
    nativeAA,
    surface,
    mkTex,
    globePos: mount.position,
    monitorX: MX,
    mouse,
    scene
  });
  const lowerEdge = new V();
  function moveMouse(now, dt) {
    if (input.stage !== 2 && cur.par <= 0.25) return false;
    const x = Math.max(1.1, 1.19 + (reduce ? 0 : input.tx * 0.29)),
      z = 0.86 + (reduce ? 0 : input.ty * 0.36);
    const pitch = now < input.clickUntil ? -0.04 : 0;
    const pos = mouse.position;
    if (pos.x === x && pos.z === z && mouse.rotation.x === pitch) return pitch !== 0;
    pos.x = THREE.MathUtils.damp(pos.x, x, 22, dt);
    pos.z = THREE.MathUtils.damp(pos.z, z, 22, dt);
    if (Math.abs(pos.x - x) + Math.abs(pos.z - z) < 0.0003) {
      pos.x = x;
      pos.z = z;
    }
    mouse.rotation.y = (1.19 - pos.x) * 0.72;
    mouse.rotation.x = pitch;
    mouseShadow.rotation.x = -Math.PI / 2 - pitch;
    return true;
  }

  const badge = createBadge({
    renderer,
    THREE,
    scene,
    clip,
    fc,
    bc,
    CW,
    CH,
    CLIP,
    artworkTexture,
    printedMap,
    art
  });
  const { front, back, cardG, core } = badge;
  const lanyard = ropeMod.createLanyard({
    THREE,
    V,
    mL,
    mR,
    mB,
    mF,
    mT,
    software,
    renderer,
    surface,
    strapMap,
    scene,
    artworkTexture,
    maxAniso,
    PAL,
    reduce,
    cardG,
    CLIP,
    CH,
    input
  });
  const { N, P, Q, DT, strapM, straps, HW, sections, turns, stepTwist, updStrap, pre, stepRope } =
    lanyard;
  state.straps = straps;
  const up = new V(0, -1, 0),
    dir = new V(),
    qT = new THREE.Quaternion(),
    qF = new THREE.Quaternion(),
    Y = new V(0, 1, 0);
  let flipT = 0,
    flipFrom = 0,
    flipStart = 0;

  /* Theme and lighting */

  const lighting = createLighting({
    THREE,
    scene,
    renderer,
    RoomEnvironment,
    options,
    reduce,
    software,
    deskM,
    deskEnv,
    wallMix,
    furnished,
    mouseShadow,
    screenShade,
    screen,
    nativeAA,
    pendantLight,
    handlers,
    requestFrame,
    lifecycle,
    state
  });
  const { updateLighting } = lighting;
  function applyAll() {
    state.dark = options.theme === 'dark';
    const p = curP();
    strapM.map = state.dark ? straps.dark : straps.light;
    drawCard(p);
    refreshMonitor();
    scene.fog.color.set(state.dark ? 0x252931 : 0xeaecee);
    requestFrame();
  }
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
  function wakeRope() {
    sleeping = false;
    quiet = 0;
    requestFrame();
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
      !sleeping ||
      twisting ||
      reduce
    )
      return;
    // Give the existing Verlet chain a small lateral impulse, strongest at the tag.
    const breeze = (Math.random() < 0.5 ? -1 : 1) * (0.00075 + 0.00055 * Math.random());
    for (let i = 1; i <= N; i++) Q[i].x -= (breeze * i) / N;
    wakeRope();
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
  function flipCard() {
    play('card');
    flipFrom = input.flip;
    flipT = flipT ? 0 : Math.PI;
    flipStart = performance.now();
    send(
      'announce',
      flipT
        ? tr('Kontak di belakang kartu.', 'Contact details on the back.')
        : tr('Bagian depan kartu.', 'Front of the card.')
    );
    requestFrame();
  }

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
  const look = new V();
  const stageT = (s) => cameraMod.computeStagePose(THREE, viewport, s);
  function setTgt(ms) {
    Object.assign(from, cur);
    Object.assign(tgt, stageT(input.stage));
    duration = reduce ? 0 : ms;
    elapsed = 0;
    cameraTime = performance.now();
    requestFrame();
  }
  if (software) {
    const { createDeskPainter } = modules[5];
    state.paint = paint = createDeskPainter({
      cv,
      cam,
      V,
      artwork,
      screen,
      display,
      wallpaper,
      mount,
      earth,
      legend,
      pendant,
      lampHome,
      lampDiameter,
      bloom,
      ...room,
      cardShadow,
      penumbra,
      cardG,
      fc,
      bc,
      front,
      back,
      CW,
      CH,
      mouse,
      footprint,
      ...lanyard,
      activeKeys,
      satinLight,
      options
    });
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
    stageT,
    setTgt
  });
  const { layout, validSize, renderDesk, resolveQuad, motion } = pipeline;
  layout();
  handlers.resize = (e) => {
    if (!validSize(e.viewport)) return;
    // Keep the last desk frame intact behind the fullscreen transition.
    if (state.viewing) {
      state.deferredSize = e.viewport;
      return;
    }
    if (Object.keys(e.viewport).every((key) => e.viewport[key] === viewport[key])) return;
    Object.assign(viewport, e.viewport);
    input.controlsDirty = true;
    layout();
  };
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

  let acc = 0,
    last = null;
  const pts = P.map((p) => p.clone()),
    path = [...pre, ...pts];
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
    const moving = !sleeping;
    if (moving) {
      acc += dt;
      while (acc >= DT) {
        stepRope();
        acc -= DT;
        let energy = 0;
        for (let i = 1; i <= N; i++) energy += P[i].distanceToSquared(Q[i]);
        quiet = !input.drag && energy < 1e-7 ? quiet + 1 : 0;
        if (quiet >= 10) {
          sleeping = true;
          acc = 0;
          break;
        }
      }
    }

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
    const cardChanged = moving || input.flip !== flipT || twisting;
    if (cardChanged) {
      const turn = reduce ? 1 : THREE.MathUtils.smootherstep(now - flipStart, 0, 480);
      input.flip = turn === 1 ? flipT : THREE.MathUtils.lerp(flipFrom, flipT, turn);
      if (twisting || turn < 1 || turns[sections] !== input.flip)
        twisting = stepTwist(dt, input.flip);
      // Clear the bezel without transferring the bend of the strap to the card's rotation.
      // Physics uses fixed steps. Blend the last two so display timing jitter
      // cannot freeze the strap for one frame and double its step in the next.
      const blend = sleeping ? 1 : acc / DT;
      for (let i = 0; i <= N; i++) pts[i].lerpVectors(Q[i], P[i], blend);
      dir.subVectors(pts[N], pts[N - 4]).normalize();
      const clearance = Math.max(
        0,
        mF + 0.009 + CW * 0.5 * Math.abs(Math.sin(input.flip)) - pts[N].z
      );
      for (let i = 0; i <= N; i++) pts[i].z += clearance * (i / N) ** 2;
      cardG.position.copy(pts[N]);
      qT.setFromUnitVectors(up, dir);
      qF.setFromAxisAngle(Y, input.flip);
      cardG.quaternion.copy(qT).multiply(qF);
      lowerEdge
        .set(0, -CLIP - CH, 0)
        .applyQuaternion(cardG.quaternion)
        .add(cardG.position);
      const lift = Math.max(0, lowerEdge.y);
      cardShadow.position.set(lowerEdge.x + 0.21 * lift, 0.0015, lowerEdge.z - 0.15 * lift);
      cardShadow.scale.set(0.19 + CW * Math.abs(Math.cos(input.flip)) + lift, 0.14 + lift * 1.5, 1);
      cardShadow.material.opacity = 0.5 / (1 + lift * 6);
      cardShadow.visible = lift < 0.55;
      updStrap(path, input.flip);
      if (renderer) renderer.shadowMap.needsUpdate = true;
    }
    look.set(cur.x, cur.y, 0);
    cam.position.set(cur.x + cur.orbit + ox, cur.y + cur.e + oy, cur.d);
    cam.lookAt(look);
    const swinging = moveLamp(dt),
      dimming = updateLighting(dt);
    const typing = moveKeys(now, dt),
      tracking = moveMouse(now, dt);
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
      !sleeping ||
      input.flip !== flipT ||
      twisting ||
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
  await prepareCardThemes(true);
  if (lifecycle.disposed) return handlers;
  applyAll();
  await programs;
  if (lifecycle.disposed) return handlers;
  // Let the strap settle first, so the badge appears exactly where the opening still shows it.
  for (let i = 0; i < 240; i++) stepRope();
  readyToRender = true;
  requestFrame();
  // Bake the remaining three card language/theme variants lazily after first frame.
  lazyTimer = setTimeout(() => {
    if (!input.hidden && cardVariants.size < 4)
      prepareCardThemes(false).catch((error) => console.error('Card preparation failed', error));
  }, 1200);
  return handlers;
}
