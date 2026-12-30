// Soft procedural contact shadows for desk hardware, mouse footprint, and swinging badge.

import { roundedRect } from './config.js?v=85';

export function createDeskShadows({
  THREE,
  renderer,
  nativeAA,
  surface,
  mkTex,
  globePos,
  monitorX,
  mouse,
  scene
}) {
  const shade = surface();
  if (renderer) {
    shade.width = 1024;
    shade.height = 512;
    // Tight contact shadows keep the desk objects grounded under soft light.
    const ctx = shade.getContext('2d');
    ctx.fillStyle = '#120d09';
    // Broad penumbra under the display and the objects facing away from the window.
    const penumbras = [
      [globePos.x + 0.06, globePos.z - 0.04, 0.51, 0.3, 0.41],
      [0.38, -0.13, 2.75, 1.04, 0.34],
      [monitorX, 0.06, 1.26, 0.62, 0.32],
      [0.18, 0.84, 1.66, 0.63, 0.32]
    ];
    for (const [x, z, w, h, opacity] of penumbras) {
      ctx.save();
      ctx.translate((x + 1.8) * 256, (z + 0.65) * 256);
      ctx.scale(w * 128, h * 128);
      const falloff = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
      falloff.addColorStop(0, `rgba(16,10,6,${opacity})`);
      falloff.addColorStop(1, 'rgba(16,10,6,0)');
      ctx.fillStyle = falloff;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    const contacts = [
      [globePos.x, globePos.z, 0.196, 0.196],
      [monitorX, -0.05, 0.8, 0.46],
      [monitorX, 0.86, 1.5, 0.5]
    ];
    for (const [x, z, w, h] of contacts) {
      for (const [blur, alpha] of [
        [11, 0.3],
        [3, 0.64]
      ]) {
        if ('filter' in ctx) ctx.filter = `blur(${blur}px)`;
        else {
          ctx.shadowColor = 'rgba(0,0,0,0.65)';
          ctx.shadowBlur = blur * 2;
        }
        ctx.globalAlpha = alpha;
        roundedRect(
          ctx,
          (x + 1.8 - w / 2) * 256,
          (z + 0.65 - h / 2) * 256,
          w * 256,
          h * 256,
          w === h ? w * 128 : 8
        );
        ctx.fill();
      }
    }
  }

  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 2),
    new THREE.MeshBasicMaterial({
      map: mkTex(shade),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    })
  );
  // Direct canvas blending uses display colors. Match the softer linear shadow
  // strength and keep it constant across motion and idle frames.
  if (nativeAA) contact.material.opacity = 0.68;
  contact.position.set(0.2, 0.001, 0.35);
  contact.rotation.x = -Math.PI / 2;
  scene.add(contact);

  const footprint = surface();
  footprint.width = 128;
  footprint.height = 256;
  const pen = footprint.getContext('2d');
  pen.fillStyle = '#16171b';
  for (const blur of [14, 5]) {
    if ('filter' in pen) pen.filter = `blur(${blur}px)`;
    else {
      pen.shadowColor = 'rgba(0,0,0,0.65)';
      pen.shadowBlur = blur * 2;
    }
    pen.globalAlpha = blur === 14 ? 0.34 : 0.5;
    roundedRect(pen, 24, 48, 80, 160, 38);
    pen.fill();
  }
  const mouseShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.345, 0.69),
    contact.material.clone()
  );
  mouseShadow.material.map = mkTex(footprint);
  mouseShadow.rotation.x = -Math.PI / 2;
  mouseShadow.position.set(0, 0.001, 0);
  mouse.add(mouseShadow);

  // Diffuse occlusion under the lower edge follows the badge as it swings.
  const penumbra = surface();
  penumbra.width = 128;
  penumbra.height = 64;
  const brush = penumbra.getContext('2d');
  brush.scale(2, 1);
  const fade = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, '#1d1a18aa');
  fade.addColorStop(0.52, '#1d1a184a');
  fade.addColorStop(1, '#1d1a1800');
  brush.fillStyle = fade;
  brush.fillRect(0, 0, 64, 64);

  const cardShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), contact.material.clone());
  cardShadow.material.map = mkTex(penumbra);
  cardShadow.rotation.x = -Math.PI / 2;
  scene.add(cardShadow);

  return { footprint, mouseShadow, penumbra, cardShadow };
}
