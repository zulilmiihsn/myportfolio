// Camera stage poses and screen-space projection for DOM controls and the embedded monitor.

import { CAMERA, CARD, MONITOR, SCREEN } from './config.js?v=85';

export function computeStagePose(THREE, viewport, stageIndex) {
  const w = viewport.width > 0 ? viewport.width : 1;
  const h = viewport.height > 0 ? viewport.height : 1;
  const portrait = w < h;
  const aspect = w / h;
  const halfTan = Math.tan(THREE.MathUtils.degToRad(CAMERA.fov) / 2);
  const fitDistance = (nw, nh) => Math.max(nh / 2 / halfTan, nw / 2 / (halfTan * aspect)) * 1.06;

  if (stageIndex === 0) {
    return {
      x: portrait ? -0.912 : -0.775,
      y: portrait ? 0.35 : 0.37,
      d: fitDistance(portrait ? 0.68 : 0.96, portrait ? 0.82 : 0.69),
      e: 0.073,
      par: 0.21,
      cover: 1,
      orbit: portrait ? 0 : -0.055
    };
  }
  if (stageIndex === 1) {
    return {
      x: 0.18,
      y: 0.952,
      d: fitDistance(portrait ? 2.08 : 3.12, 1.85),
      e: 0.105,
      par: 0.25,
      cover: 0,
      orbit: -0.14
    };
  }
  return {
    x: 0.15,
    y: portrait ? 0.68 : 0.73,
    d: fitDistance(3.28, 2.5),
    e: portrait ? 2.15 : 0.76,
    par: 1,
    cover: 0,
    orbit: portrait ? -0.3 : -0.37
  };
}

export function createControlProjector({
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
  mount,
  meridian,
  legend,
  globeRadius,
  rimRadius,
  screen,
  monitorX,
  monitorY,
  cardGroup,
  strapPoints,
  strapHalfWidth
}) {
  const projected = new THREE.Vector3();
  const panelMatrix = new THREE.Matrix4();
  const toPixels = new THREE.Matrix4();
  const SW = SCREEN.width;
  const SH = SCREEN.height;
  const CW = CARD.width;
  const CH = CARD.height;
  const CLIP = CARD.clip;

  return function projectControls(zooming, stage) {
    const w = viewport.width;
    const h = viewport.height;
    if (w <= 0 || h <= 0) return;
    cam.updateMatrixWorld();

    projected.copy(lampHome).applyMatrix4(cam.matrixWorldInverse);
    const width = (lampDiameter * h * cam.projectionMatrix.elements[5]) / (-2 * projected.z);
    projected.applyMatrix4(cam.projectionMatrix);
    const lampX = ((projected.x + 1) * w) / 2;
    const lampY = ((1 - projected.y) * h) / 2;
    // Include the small travel of the shade so its edges stay clickable mid-swing.
    const hitWidth = Math.max(44, width * 1.25);
    const lamp = {
      visible: lampX - width / 2 < w && lampY > 0,
      x: Math.min(w - hitWidth / 2, lampX),
      y: lampY,
      w: hitWidth,
      h: Math.max(44, width * 0.56)
    };

    projected
      .copy(meridian.position)
      .applyMatrix4(mount.matrixWorld)
      .applyMatrix4(cam.matrixWorldInverse);
    const size = Math.max(
      44,
      (globeRadius * 1.15 * h * cam.projectionMatrix.elements[5]) / -projected.z
    );
    projected.applyMatrix4(cam.projectionMatrix);
    const x = ((projected.x + 1) * w) / 2;
    const y = ((1 - projected.y) * h) / 2;

    projected.set(0, legend.position.y, rimRadius).applyMatrix4(mount.matrixWorld).project(cam);
    const labelX = ((projected.x + 1) * w) / 2;
    const labelY = ((1 - projected.y) * h) / 2;

    const z = screen.position.z;
    projected.set(monitorX - 0.96, monitorY + 0.56, z).project(cam);
    const left = ((projected.x + 1) * w) / 2;
    const top = ((1 - projected.y) * h) / 2;
    projected.set(monitorX + 0.96, monitorY - 0.56, z).project(cam);
    const bounds = {
      left,
      top,
      right: ((projected.x + 1) * w) / 2,
      bottom: ((1 - projected.y) * h) / 2
    };
    // The top right follows a different perspective from the opposite corners.
    projected.set(monitorX + 0.96, monitorY + 0.56, z).project(cam);
    bounds.cornerX = ((projected.x + 1) * w) / 2;
    bounds.cornerY = ((1 - projected.y) * h) / 2;

    if (software) {
      // Match the four-corner affine fit in desk-canvas.js.
      projected.set(monitorX - 0.96, monitorY - 0.56, z).project(cam);
      const dx = (left + bounds.right - bounds.cornerX - ((projected.x + 1) * w) / 2) / 4;
      const dy = (top + bounds.bottom - bounds.cornerY - ((1 - projected.y) * h) / 2) / 4;
      bounds.cornerX += dx;
      bounds.cornerY += dy;
      bounds.left -= dx;
      bounds.top -= dy;
      bounds.right -= dx;
      bounds.bottom -= dy;
      bounds.transform = `matrix(${[
        (bounds.cornerX - bounds.left) / SW,
        (bounds.cornerY - bounds.top) / SW,
        (bounds.right - bounds.cornerX) / SH,
        (bounds.bottom - bounds.cornerY) / SH,
        bounds.left,
        bounds.top
      ]})`;
    } else {
      // Map the iframe's local CSS pixels through the same camera as the glass.
      panelMatrix
        .makeScale(MONITOR.displayWidth / SW, -MONITOR.displayHeight / SH, 1)
        .setPosition(monitorX - 0.96, monitorY + 0.56, z);
      toPixels.makeScale(w / 2, -h / 2, 1).setPosition(w / 2, h / 2, 0);
      panelMatrix
        .premultiply(cam.matrixWorldInverse)
        .premultiply(cam.projectionMatrix)
        .premultiply(toPixels);
      panelMatrix.multiplyScalar(1 / panelMatrix.elements[15]);
      bounds.transform = `matrix3d(${panelMatrix.elements})`;
    }

    if (renderer && !nativeAA) {
      const sx = cv.width / w;
      const sy = cv.height / h;
      resolveQuad.material.uniforms.display.value.set(
        (left + 0.15 * (bounds.right - left)) * sx,
        cv.height - bounds.bottom * sy,
        bounds.right * sx,
        cv.height - top * sy
      );
    }

    // Project the moving ribbon and badge onto the face of the display.
    // Leave those pixels and their pointer events with the desk renderer.
    const eye = cam.position;
    let edge = 0;
    let cardRight = 0;
    let cardTop = SH;
    function onPanel(v) {
      const t = (eye.z - z) / Math.max(1e-4, eye.z - v.z);
      projected.set(
        ((eye.x + (v.x - eye.x) * t - monitorX + 0.96) * SW) / MONITOR.displayWidth,
        ((monitorY + 0.56 - eye.y - (v.y - eye.y) * t) * SH) / MONITOR.displayHeight,
        0
      );
    }
    for (const point of strapPoints) {
      onPanel(point);
      edge = Math.max(edge, projected.x + (strapHalfWidth * SW) / MONITOR.displayWidth + 6);
    }
    for (const side of [-1, 1]) {
      for (const depth of [0, CH]) {
        projected
          .set((side * CW) / 2, -CLIP - depth, 0)
          .applyQuaternion(cardGroup.quaternion)
          .add(cardGroup.position);
        onPanel(projected);
        cardTop = Math.min(cardTop, projected.y - 6);
        cardRight = Math.max(cardRight, projected.x + 6);
      }
    }
    bounds.strap = Math.ceil(edge);
    bounds.cardRight = Math.ceil(Math.max(edge, cardRight));
    bounds.cardTop = Math.floor(cardTop);

    return {
      lamp,
      x,
      y,
      size,
      dx: labelX - x,
      dy: labelY - y,
      stage,
      bounds,
      zooming
    };
  };
}
