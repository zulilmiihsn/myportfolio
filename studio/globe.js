// Interactive 3D desk globe, meridian stand, and engraved ID/EN language plate.

import { FONT_FAMILY } from './config.js?v=81';

export function createGlobeSystem({
  THREE,
  renderer,
  scene,
  surface,
  mkTex,
  detailMap,
  atlasImage,
  initialLang,
  aniso
}) {
  const mount = new THREE.Group();
  const meridian = new THREE.Group();
  const globeRadius = 0.121;
  const hubHeight = 0.244;
  const rimRadius = 0.098;

  mount.position.set(-1.14, 0, -0.295);
  mount.rotation.y = 0.215;
  scene.add(mount);

  meridian.position.y = hubHeight;
  meridian.scale.setScalar(globeRadius);
  meridian.rotation.z = -0.31;
  mount.add(meridian);

  const atlas = new THREE.Texture(atlasImage);
  atlas.needsUpdate = true;
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = aniso;

  const earth = new THREE.Mesh(
    renderer ? new THREE.SphereGeometry(1, 96, 56) : undefined,
    new THREE.MeshStandardMaterial({
      color: 0xc9d4da,
      map: atlas,
      roughness: 0.52,
      metalness: 0.14,
      emissive: 0x0a0d10
    })
  );
  earth.material.onBeforeCompile = detailMap;
  meridian.add(earth);

  if (renderer) {
    const steel = new THREE.MeshStandardMaterial({
      color: 0xb6b9bf,
      roughness: 0.29,
      metalness: 0.78
    });
    const graphite = new THREE.MeshStandardMaterial({
      color: 0x303439,
      roughness: 0.44,
      metalness: 0.36
    });
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.108, 0.033, 12, 144), steel);
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.35, 24), steel);
    meridian.add(hoop, spindle);

    // Keep the meridian attached to its stand while only the planet rotates.
    const profile = [
      [0.088, 0],
      [0.094, 0.002],
      [rimRadius, 0.006],
      [rimRadius, 0.038],
      [0.097, 0.041],
      [0.094, 0.043],
      [0.089, 0.044],
      [0, 0.044]
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const plinth = new THREE.Mesh(new THREE.LatheGeometry(profile, 96), graphite);
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.09, 0.003, 96), steel);
    trim.position.y = 0.045;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.013, 0.07, 40), steel);
    stem.position.y = 0.082;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.024, 0.012, 40), graphite);
    collar.position.y = 0.052;
    mount.add(plinth, trim, stem, collar);
  }

  function printLanguage(language) {
    const plate = surface();
    plate.width = 512;
    plate.height = 112;
    const g = plate.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '600 65px ' + FONT_FAMILY;
    for (const [code, x] of [
      ['ID', 128],
      ['EN', 384]
    ]) {
      g.fillStyle = code.toLowerCase() === language ? '#eeeae1' : '#898e93';
      g.fillText(code, x, 57);
    }
    const texture = mkTex(plate);
    texture.anisotropy = 1;
    return texture;
  }

  const plates = { id: printLanguage('id'), en: printLanguage('en') };
  const rim = renderer
    ? new THREE.CylinderGeometry(
        rimRadius + 0.0003,
        rimRadius + 0.0003,
        0.03,
        40,
        1,
        true,
        -0.69,
        1.38
      )
    : undefined;
  const legend = new THREE.Mesh(
    rim,
    new THREE.MeshBasicMaterial({
      map: plates[initialLang],
      transparent: true,
      depthWrite: false,
      toneMapped: false
    })
  );
  legend.position.y = 0.022;
  mount.add(legend);

  return { mount, meridian, earth, legend, plates, globeRadius, rimRadius };
}
