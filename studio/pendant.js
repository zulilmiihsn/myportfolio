export function validatePendant(pendant) {
  const parts = ['Opal_diffuser', 'Reflector', 'Cable', 'Spun_metal_outer_dome'].map((name) =>
    pendant.getObjectByName(name)
  );
  if (parts.some((part) => !part?.material)) throw new Error('Incomplete pendant model');
  return parts;
}
export function createPendant({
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
}) {
  // Keep the shade, its light pools and the hit target in one coordinate system.
  const lampHome = new V(2.14, 1.64, -1.54);
  const lampScale = 0.44,
    lampDiameter = 0.86 * lampScale,
    cordLength = 1.28;
  function positionHome() {
    const { width: w, height: h } = viewport;
    if (w <= 0 || h <= 0) return;
    // A compact screen needs the shade above the bezel rather than beside it.
    const reach = THREE.MathUtils.smoothstep(w / h, 0.95, 1.8);
    const drop = THREE.MathUtils.smoothstep(w / h, 1.38, 1.8);
    // Hang the pendant from the room ceiling. Keep it high on desktop and
    // give tall layouts extra cable so it reads as an architectural light.
    lampHome.set(1.17 + 0.97 * reach, 2.15 - 0.18 * drop + Math.max(0, 1 - w / h) * 0.42, -1.54);
  }
  positionHome();
  // Suspend the Blender pendant over the right side of the desk. Its local origin is the shade.
  const [diffuser, reflector, cord, shell] = parts ?? [];
  pendant.position.copy(lampHome);
  pendant.scale.setScalar(lampScale);
  if (renderer) {
    cord.scale.x = cord.scale.z = 1.72;
    shell.material.roughness = 0.43;
    shell.material.metalness = 0.54;
  }
  scene.add(pendant);
  let lampLight, spill;
  const bloom = surface();
  bloom.width = bloom.height = 256;
  const halo = bloom.getContext('2d'),
    pool = halo.createRadialGradient(128, 128, 0, 128, 128, 128);
  pool.addColorStop(0, 'rgba(255,227,175,.65)');
  pool.addColorStop(0.31, 'rgba(255,216,150,.22)');
  pool.addColorStop(1, 'rgba(255,205,136,0)');
  halo.fillStyle = pool;
  halo.fillRect(0, 0, 256, 256);
  if (renderer) {
    lampLight = new THREE.PointLight(0xffd596, 1, 2.7, 2);
    scene.add(lampLight);
    spill = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: mkTex(bloom),
        transparent: true,
        depthWrite: false,
        toneMapped: false
      })
    );
    spill.scale.set(0.88, 0.81, 1);
    scene.add(spill);
  }
  function positionLight() {
    if (!renderer) return;
    lampLight.position
      .set(0, -0.3 * lampScale, 0)
      .applyQuaternion(pendant.quaternion)
      .add(pendant.position);
    spill.position.copy(lampLight.position);
    spill.position.y -= 0.06;
    spill.position.z -= 0.09;
  }
  positionLight();
  let swing = 0,
    velocity = 0;
  handlers.lamp = () => {
    if (reduce) return;
    velocity = Math.min(0.46, velocity + 0.38);
    requestFrame();
  };
  function placePendant() {
    pendant.rotation.z = swing;
    pendant.position.set(
      lampHome.x + Math.sin(swing) * cordLength,
      lampHome.y + (1 - Math.cos(swing)) * cordLength,
      lampHome.z
    );
    positionLight();
  }
  function moveLamp(dt) {
    if (!swing && !velocity) return false;
    // Integrate in small steps even on the first frame after a long pause.
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      velocity += (-swing * 87 - 8.2 * velocity) * h;
      swing += velocity * h;
    }
    if (Math.abs(swing) + Math.abs(velocity) * 0.1 < 0.0005) {
      swing = 0;
      velocity = 0;
    }
    placePendant();
    return swing !== 0 || velocity !== 0;
  }
  return {
    lampHome,
    lampDiameter,
    bloom,
    positionHome,
    placePendant,
    moveLamp,
    diffuser,
    reflector,
    lampLight,
    spill
  };
}
