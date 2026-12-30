import { CAMERA, CARD, MONITOR, SCREEN } from './config.js?v=85';
import { createRoom } from './desk-surface.js?v=85';
import * as globeMod from './globe.js?v=85';
import * as keyboardMod from './keyboard.js?v=85';
import { createLighting } from './lighting.js?v=85';
import { createMonitor } from './monitor.js?v=85';
import { createPendant } from './pendant.js?v=85';
import * as shadersMod from './shaders.js?v=85';
import * as shadowsMod from './shadows.js?v=85';
import { createStrapRig } from './strap-rig.js?v=85';
export function setupScene(context, input, requestFrame) {
  const {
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
    surface,
    send,
    play,
    curP,
    tr,
    english,
    sc
  } = context;
  let paint;
  const THREE = modules[0];
  const { canvas: cv, software, viewport, reduce } = options;
  const { width: SW, height: SH } = SCREEN;
  const { width: CW, height: CH } = CARD;
  const { drawCard, cardVariants, printTexture, fc, bc } = art;
  const { drawDesktop } = viewer;
  const { getDesktop, refreshMonitor } = cache;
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
  const { lampHome, lampDiameter, bloom } = pendantLight;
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
  const { MX, mouse, screen, screenShade, display, wallpaper, satinLight } = monitor;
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

  const { activeKeys, releaseKeys } = keyboard;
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
  function moveMouse(now, dt, cur) {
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

  const rig = createStrapRig({
    THREE,
    scene,
    renderer,
    monitor,
    art,
    software,
    surface,
    strapMap,
    artworkTexture,
    printedMap,
    maxAniso,
    reduce,
    input,
    cardShadow,
    play,
    send,
    tr,
    requestFrame
  });
  const { badge, lanyard } = rig;
  const { front, back, cardG } = badge;
  const { straps, strapM } = lanyard;
  state.straps = straps;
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
  function applyAll() {
    state.dark = options.theme === 'dark';
    const p = curP();
    strapM.map = state.dark ? straps.dark : straps.light;
    drawCard(p);
    refreshMonitor();
    scene.fog.color.set(state.dark ? 0x252931 : 0xeaecee);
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

  return {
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
  };
}

export function createSceneInput() {
  return {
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
}
