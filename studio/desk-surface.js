import { paintFallbackWall } from './wall.js?v=83';

export function createRoom({
  THREE,
  scene,
  modules,
  surface,
  software,
  lampHome,
  renderer,
  artworkTexture,
  shadersMod,
  nativeAA,
  earth,
  lifecycle
}) {
  // Anchor the plaster and its soft, indirect light to the back of the desk.
  // The two light maps are painted once and blended as the pendant dims.
  const paintWall = (lit) => paintFallbackWall({ surface, lit, software, lampHome });
  // A single projection shared by WebGL and Canvas. Keep the plaster fallback
  // for both themes if either photograph cannot be decoded.
  const roomImages = modules[7];
  const furnished = roomImages.every((image) => image?.width && image.height);
  if (!furnished) for (const image of roomImages) lifecycle.close(image);
  const roomFrame = { x: 0, top: 4, z: furnished ? -2.6 : -0.9, width: 8, height: 4 };
  // Soft focus and the lower wall/floor seam fade are baked into the room WebPs.
  const [wallDay, wallNight] = furnished ? roomImages : [paintWall(true), paintWall(false)];
  const wallMix = { value: 0 };
  const wallRegion = new THREE.Vector4();
  if (renderer) {
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(48, 32),
      shadersMod.createWallMaterial({
        THREE,
        wallDay,
        wallNight,
        wallMix,
        wallRegion,
        furnished,
        nativeAA,
        artworkTexture
      })
    );
    wall.position.z = roomFrame.z;
    wall.renderOrder = 3;
    scene.add(wall);
  }

  /* Desk surface */
  const deskEnv = { value: 0.44 };
  const deskM = lifecycle.track(shadersMod.createDeskMaterial(THREE, deskEnv));
  if (renderer) {
    const top = new THREE.PlaneGeometry(16, 12, 80, 96);
    const points = top.attributes.position,
      falloff = new THREE.BufferAttribute(new Float32Array(points.count * 3), 3);
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i),
        z = 6 - points.getY(i);
      const shade =
        (1 - 0.68 * Math.exp(-z * 4.8)) * (0.59 + 0.47 * Math.exp(-((x + 1.65) ** 2) / 2.5));
      falloff.setXYZ(i, shade, shade, shade);
    }
    top.setAttribute('color', falloff);
    const desk = new THREE.Mesh(top, deskM);
    desk.rotation.x = -Math.PI / 2;
    desk.position.z = 5.1;
    scene.add(desk);
    desk.receiveShadow = true;
    earth.castShadow = true;
  }
  return { roomFrame, wallMix, wallRegion, wallDay, wallNight, furnished, deskM, deskEnv };
}
