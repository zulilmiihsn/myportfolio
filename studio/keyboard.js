// Mechanical keyboard legend atlas, merged beveled keycap geometry, and press animation.

import { FONT_FAMILY, KEYBOARD, roundedRect, SPECIAL_KEYS } from './config.js?v=83';

const KEY_ROWS = [
  'Esc 1 2 3 4 5 6 7 8 9 0 - = Del',
  'Tab Q W E R T Y U I O P [ ] |',
  'Caps A S D F G H J K L : " Enter',
  'Shift Z X C V B N M , . / Shift',
  'Ctrl Meta Alt Space Alt Meta Ctrl'
];

export function createKeyboardSystem({
  THREE,
  RoundedBoxGeometry,
  renderer,
  scene,
  surface,
  mkTex,
  detailMap,
  maxAniso,
  monitorX,
  reduce,
  play,
  requestFrame
}) {
  const keyRects = [];
  const keyMap = new Map();
  const activeKeys = new Set();
  let g, capFill;
  if (renderer) {
    const atlasCanvas = surface();
    atlasCanvas.width = 2200;
    atlasCanvas.height = 680;
    g = atlasCanvas.getContext('2d');
    g.setTransform(2, 0, 0, 2, 0, 0);

    g.fillStyle = '#737782';
    g.fillRect(0, 0, 1100, 340);
    capFill = g.createLinearGradient(0, 0, 0, 340);
    capFill.addColorStop(0, '#d4d7dc');
    capFill.addColorStop(1, '#abb0b9');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 24px ' + FONT_FAMILY;
  }
  KEY_ROWS.forEach((row, r) => {
    const labels = row.split(' ');
    const weights = labels.map((l) => (l === 'Space' ? 6 : l.length > 1 ? 1.55 : 1));
    const unit = 1072 / weights.reduce((a, b) => a + b, 0);
    const y = 14 + r * 62;
    let x = 18;
    labels.forEach((label, i) => {
      const w = unit * weights[i] - 8;
      let code = SPECIAL_KEYS[label] || label;
      if (/^[A-Z]$/.test(label)) code = 'Key' + label;
      if (/^\d$/.test(label)) code = 'Digit' + label;
      if (['Shift', 'Ctrl', 'Alt', 'Meta'].includes(label)) {
        code = (label === 'Ctrl' ? 'Control' : label) + (i < 3 ? 'Left' : 'Right');
      }
      if (!renderer) keyMap.set(code, { held: false, depth: 0, until: 0, x, y, w });
      else keyRects.push([x, y, w, code]);
      if (renderer) {
        g.fillStyle = capFill;
        roundedRect(g, x, y, w, 52, 8);
        g.fill();
        g.fillStyle = '#111418';
        if (label !== 'Space') g.fillText(label, x + w / 2, y + 25, w - 8);
      }
      x += w + 8;
    });
  });

  let positions, keyLight;
  const keyVertices = [];
  if (renderer) {
    const keyTexture = mkTex(g.canvas);
    // The key legends are seen at a grazing angle even at the widest camera position.
    keyTexture.anisotropy = Math.min(8, maxAniso);

    // Each raised key uses its legend from the same atlas in one draw call.

    const keyNormals = [];
    const keyUV = [];
    const keyShapes = new Map();

    for (const [x, y, w, code] of keyRects) {
      const kw = (w * 1.44) / 1100;
      const kh = (0.46 * 52) / 340;

      // The legends differ but caps of equal width share the same bevel.
      if (!keyShapes.has(kw)) keyShapes.set(kw, new RoundedBoxGeometry(kw, 0.024, kh, 1, 0.006));
      const { position, normal } = keyShapes.get(kw).attributes;
      keyMap.set(code, {
        start: keyVertices.length,
        count: position.count * 3,
        held: false,
        depth: 0,
        until: 0,
        x,
        y,
        w
      });
      for (let i = 0; i < position.count; i++) {
        const u = position.getX(i) / kw + 0.5;
        const v = position.getZ(i) / kh + 0.5;
        const taper = 1 - 0.08 * (position.getY(i) / 0.024 + 0.5);
        keyVertices.push(
          ((x + w / 2) * 1.44) / 1100 - 0.72 + position.getX(i) * taper,
          position.getY(i),
          ((y + 26) * 0.46) / 340 - 0.23 + position.getZ(i) * taper
        );
        keyNormals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
        // Inset texture samples to prevent dark atlas gutters bleeding onto key edges.
        keyUV.push((x + 3 + u * (w - 6)) / 1100, 1 - (y + 3 + v * 46) / 340);
      }
    }
    for (const shape of keyShapes.values()) shape.dispose();
    keyShapes.clear();

    const caps = new THREE.BufferGeometry();
    caps.setAttribute('position', new THREE.Float32BufferAttribute(keyVertices, 3));
    caps.setAttribute('normal', new THREE.Float32BufferAttribute(keyNormals, 3));
    caps.setAttribute('uv', new THREE.Float32BufferAttribute(keyUV, 2));
    keyLight = new THREE.BufferAttribute(
      new Uint8Array(keyVertices.length).fill(255),
      3,
      true
    ).setUsage(THREE.DynamicDrawUsage);
    caps.setAttribute('color', keyLight);

    const keys = new THREE.Mesh(
      caps,
      new THREE.MeshStandardMaterial({
        color: 0xe7eaed,
        map: keyTexture,
        roughness: 0.56,
        vertexColors: true
      })
    );
    keys.material.onBeforeCompile = detailMap;
    keys.position.set(monitorX, KEYBOARD.capY, KEYBOARD.z);
    keys.castShadow = true;
    scene.add(keys);

    positions = caps.attributes.position.setUsage(THREE.DynamicDrawUsage);
  }

  function pressKey(e, canRespond) {
    if (!canRespond || e.repeat || e.isComposing) return;
    const key = keyMap.get(e.code === 'Delete' ? 'Backspace' : e.code);
    if (!key || key.held) return;
    key.held = true;
    key.until = performance.now() + 90;
    activeKeys.add(key);
    if (!e.ctrlKey && !e.altKey && !e.metaKey) play('keyDown');
    requestFrame();
  }

  function releaseKey(e) {
    const key = keyMap.get(e.code === 'Delete' ? 'Backspace' : e.code);
    if (key?.held) {
      key.held = false;
      play('keyUp');
      requestFrame();
    }
  }

  function releaseKeys() {
    for (const key of activeKeys) {
      key.held = false;
      key.until = 0;
    }
    if (activeKeys.size) requestFrame();
  }

  function moveKeys(now, dt) {
    let moving = false;
    for (const key of activeKeys) {
      const down = key.held || now < key.until || (!key.depth && key.until > 0);
      const target = down ? 0.015 : 0;
      if (key.depth === target && key.held) continue;
      key.depth = reduce ? target : THREE.MathUtils.damp(key.depth, target, 45, dt);
      if (Math.abs(key.depth - target) < 0.00025) key.depth = target;
      if (renderer) {
        for (let j = key.start + 1; j < key.start + key.count; j += 3) {
          positions.array[j] = keyVertices[j] - key.depth;
        }
        keyLight.array.fill(255 - Math.round(6500 * key.depth), key.start, key.start + key.count);
        keyLight.addUpdateRange(key.start, key.count);
        keyLight.needsUpdate = true;
        positions.addUpdateRange(key.start, key.count);
        positions.needsUpdate = true;
        renderer.shadowMap.needsUpdate = true;
      }
      if (!target && !key.depth) activeKeys.delete(key);
      else if (!key.held || target !== key.depth) moving = true;
    }
    return moving;
  }

  return { activeKeys, pressKey, releaseKey, releaseKeys, moveKeys };
}
