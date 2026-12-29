import { createResolveQuad } from './shaders.js?v=84';
import { updateRoomFrame } from './wall.js?v=84';
export function createRenderPipeline({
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
}) {
  const { canvas: cv, viewport, touch } = options;
  const V = THREE.Vector3;
  const { front, back, cardG } = badge;
  const { furnished, roomFrame, wallDay, wallRegion } = room;
  // Retain this offscreen resolve only for devices that decline native MSAA.

  let motion, still, resolveCam, resolveQuad;
  if (renderer && !nativeAA) {
    motion = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace });
    still = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace });
    resolveCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    resolveQuad = createResolveQuad(THREE, motion.texture);

    lifecycle.track(motion);
    lifecycle.track(still);
    lifecycle.trackScene(resolveQuad);
  }
  const cardNormal = new V(),
    toEye = new V();
  function renderDesk(highRes, cardChanged, stationary, now) {
    if (paint) return paint(lighting.daylight, highRes, cardChanged, stationary, now);
    // WebGL culls back faces after binding their textures. Skip the hidden
    // print before submission, keeping the solid edge and its shadow intact.
    cardNormal.set(0, 0, 1).applyQuaternion(cardG.quaternion);
    const side = toEye.subVectors(cam.position, cardG.position).dot(cardNormal);
    front.visible = side > front.position.z;
    back.visible = side < back.position.z;
    if (nativeAA) return renderer.render(scene, cam);
    const target = highRes ? still : motion;
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    resolveQuad.material.uniforms.image.value = target.texture;
    resolveQuad.material.uniforms.moving.value = !highRes;
    renderer.render(resolveQuad, resolveCam);
  }
  let supersample = false;
  // Ignore isolated stalls and time between gestures. Limit only moving frames on slower GPUs.
  // Keep the native resolution cap stable during interaction to prevent visible jumps.
  function validSize({ width, height, pixelWidth, pixelHeight }) {
    return width > 0 && height > 0 && pixelWidth > 0 && pixelHeight > 0;
  }
  function layout() {
    if (!validSize(viewport)) return;
    const w = viewport.width,
      h = viewport.height;
    // Use native density up to the pixel budget of the integrated GPU.
    const compact = touch || w < 620;
    const { pixelWidth, pixelHeight } = viewport;
    const budget = compact ? 3200000 : 4200000;
    const scale = Math.min(1, Math.sqrt(budget / (pixelWidth * pixelHeight)));
    // Allocate once. Resizing the WebGL canvas at the start of every scroll stalls the GPU.
    // Pass physical sizes directly. Three.js floors fractional CSS dimensions times DPR.
    if (renderer)
      renderer.setDrawingBufferSize(
        Math.round(pixelWidth * scale),
        Math.round(pixelHeight * scale),
        1
      );
    else {
      const factor =
        compact && viewport.dpr < 2
          ? Math.min(2 / viewport.dpr, Math.sqrt(budget / (pixelWidth * pixelHeight)))
          : scale;
      const width = Math.round(pixelWidth * factor),
        height = Math.round(pixelHeight * factor);
      paint.resize(width, height);
      // Match the largest settled projection. Keep headroom for the slight
      // perspective skew, and leave fullscreen at its own native resolution.
      // Keep the original desktop pixels for the card close-up and reuse
      // the painter's mip levels for smaller projections.
    }
    if (renderer && !nativeAA) {
      supersample =
        cv.width / w < 1.65 &&
        Math.max(cv.width, cv.height) * 2 <= renderer.capabilities.maxTextureSize &&
        cv.width * cv.height <= 2200000;
      motion.setSize(cv.width, cv.height);
      still.setSize(supersample ? cv.width * 2 : 1, supersample ? cv.height * 2 : 1);
    }
    // Preserve the wide shot's framing on tall screens. Move the line of
    // sight down across the desk instead of rushing into the display.
    // The page surface handles the transition at every aspect ratio.
    if (furnished) updateRoomFrame({ roomFrame, wallDay, wide: stageT(2), width: w, height: h });

    pendantLight.positionHome();
    pendantLight.placePendant();
    wallRegion.set(
      roomFrame.x - roomFrame.width / 2,
      roomFrame.top - roomFrame.height,
      1 / roomFrame.width,
      1 / roomFrame.height
    );
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    setTgt(0);
  }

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
  return {
    layout,
    validSize,
    renderDesk,
    resolveQuad,
    motion,
    get supersample() {
      return supersample;
    }
  };
}
