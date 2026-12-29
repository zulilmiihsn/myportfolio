export function createBadge({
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
}) {
  /* nametag */
  const fTex = artworkTexture(fc),
    bTex = artworkTexture(bc);
  const cardG = new THREE.Group();
  scene.add(cardG);
  cardG.add(clip);
  // One rounded outline for the laminated core and both prints, including during a flip.
  const outline = new THREE.Shape();
  {
    const sh = outline,
      w = CW,
      h = CH,
      r = 0.0165,
      x = -w / 2,
      y = -h / 2;
    sh.moveTo(x + r, y);
    sh.lineTo(x + w - r, y);
    sh.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
    sh.lineTo(x + w, y + h - r);
    sh.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    sh.lineTo(x + r, y + h);
    sh.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    sh.lineTo(x, y + r);
    sh.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  }
  // Canvas draws the laminated rim in the print itself. Keep its rounded hit
  // area, with a single side wall for picking the edge during a flip.
  const core = new THREE.ExtrudeGeometry(outline, {
    depth: 0.0048,
    bevelEnabled: !!renderer,
    bevelThickness: 0.0014,
    bevelSize: 0.0012,
    bevelSegments: 4,
    curveSegments: 20
  });
  core.translate(0, 0, -0.0024);
  const cardBody = new THREE.Mesh(
    core,
    new THREE.MeshStandardMaterial({ color: 0xdadce0, roughness: 0.32 })
  );
  cardBody.position.y = -CLIP - CH / 2;
  cardBody.castShadow = true;
  cardG.add(cardBody);
  const faceGeo = new THREE.ShapeGeometry(outline, 20),
    ps = faceGeo.attributes.position,
    uv = faceGeo.attributes.uv;
  for (let i = 0; i < ps.count; i++) uv.setXY(i, ps.getX(i) / CW + 0.5, ps.getY(i) / CH + 0.5);
  // Standard material shares the textured shader with the rest of the scene
  // and avoids double-PMREM clearcoat cost across the close-up card face.
  const laminate = { color: 0xf6f7f8, roughness: 0.38, envMapIntensity: 0.52 };
  const front = new THREE.Mesh(faceGeo, new THREE.MeshStandardMaterial({ ...laminate, map: fTex }));
  front.position.set(0, -CLIP - CH / 2, 0.0039);
  cardG.add(front);
  const back = new THREE.Mesh(faceGeo, new THREE.MeshStandardMaterial({ ...laminate, map: bTex }));
  back.position.set(0, -CLIP - CH / 2, -0.0039);
  back.rotation.y = Math.PI;
  cardG.add(back);
  front.material.onBeforeCompile = back.material.onBeforeCompile = printedMap;
  front.material.customProgramCacheKey = back.material.customProgramCacheKey = () => 'printed';

  art.connect({ fTex, bTex, front, back, artworkTexture });
  return { front, back, cardBody, cardG, core };
}
