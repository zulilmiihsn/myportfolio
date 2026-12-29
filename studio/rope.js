// Lanyard strap weave texture, Verlet physics, twist spring chain, and ribbon mesh updates.

import { FONT_FAMILY } from './config.js?v=81';

export function createWeaveTile(surface) {
  const tile = surface();
  tile.width = 32;
  tile.height = 32;
  const ctx = tile.getContext('2d');
  for (let y = 0; y < 32; y += 4) {
    ctx.fillStyle = y % 8 ? 'rgba(250,250,248,.095)' : 'rgba(18,24,32,.08)';
    for (let x = 0; x < 32; x += 4) {
      ctx.fillRect(x + (y % 8 ? 2 : 0), y, 2, 1.4);
    }
  }
  ctx.fillStyle = 'rgba(20,26,34,.055)';
  for (let x = 0; x < 32; x += 4) {
    ctx.fillRect(x, 0, 1, 32);
  }
  return tile;
}

export function createStrapTexture({
  surface,
  weaveTile,
  artworkTexture,
  palette,
  anisotropy,
  RepeatWrapping
}) {
  const canvas = surface();
  canvas.width = 256;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d');
  const weavePattern = ctx.createPattern(weaveTile, 'repeat');

  ctx.fillStyle = palette.c;
  ctx.fillRect(0, 0, 256, 2048);

  const weave = ctx.createLinearGradient(0, 0, 256, 0);
  const stops = [
    [0, '#10182075'],
    [0.05, '#ffffff36'],
    [0.12, '#11172222'],
    [0.76, '#ffffff08'],
    [0.95, '#ffffff3b'],
    [1, '#10182075']
  ];
  for (const [u, tint] of stops) weave.addColorStop(u, tint);
  ctx.fillStyle = weave;
  ctx.fillRect(0, 0, 256, 2048);

  ctx.save();
  ctx.globalAlpha = 0.76;
  ctx.fillStyle = weavePattern;
  ctx.fillRect(0, 0, 256, 2048);
  ctx.restore();

  ctx.save();
  ctx.translate(128, 1024);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = palette.ink;
  ctx.font = `600 74px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ZUL ILMI IHSAN', 0, 4);
  ctx.restore();

  ctx.fillStyle = 'rgba(222,220,212,.43)';
  for (let y = 0; y < 2048; y += 29) {
    ctx.fillRect(14, y, 3, 17);
    ctx.fillRect(239, y, 3, 17);
  }

  const texture = artworkTexture(canvas);
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = anisotropy;
  return texture;
}

export function createRopeGeometry(THREE, segments, across) {
  const stride = 2 * (across + 1);
  const count = (segments + 1) * stride;
  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    for (let j = 0; j < stride; j++) {
      const a = i * stride + j;
      const b = i * stride + ((j + 1) % stride);
      uvs[a * 2] = (j % (across + 1)) / across;
      // Keep the two printed names on the broad faces at 24% and 80% of the strap.
      uvs[a * 2 + 1] = 0.5 + (i / segments - 0.24) / 0.56;
      if (i < segments) indices.push(a, b, a + stride, b, b + stride, a + stride);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage)
  );
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return { geometry, positions, uvs, stride };
}

// Same result as computeVertexNormals(), without allocating a vector per corner.
export function updateStrapNormals(THREE, geometry, positions) {
  if (!geometry.attributes.normal) {
    geometry.computeVertexNormals();
    geometry.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    return;
  }
  const index = geometry.index.array;
  const normal = geometry.attributes.normal;
  const n = normal.array;
  n.fill(0);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3;
    const b = index[i + 1] * 3;
    const c = index[i + 2] * 3;
    const ux = positions[c] - positions[b];
    const uy = positions[c + 1] - positions[b + 1];
    const uz = positions[c + 2] - positions[b + 2];
    const vx = positions[a] - positions[b];
    const vy = positions[a + 1] - positions[b + 1];
    const vz = positions[a + 2] - positions[b + 2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    n[a] += x;
    n[a + 1] += y;
    n[a + 2] += z;
    n[b] += x;
    n[b + 1] += y;
    n[b + 2] += z;
    n[c] += x;
    n[c + 1] += y;
    n[c + 2] += z;
  }
  for (let i = 0; i < n.length; i += 3) {
    const length = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= length;
    n[i + 1] /= length;
    n[i + 2] /= length;
  }
  normal.needsUpdate = true;
}

export function stepTwistChain({ turns, speeds, sections, dt, angle, reduce, lerp }) {
  if (reduce) {
    turns.fill(angle);
    speeds.fill(0);
    return false;
  }
  const steps = Math.max(1, Math.ceil(dt * 240));
  const h = dt / steps;
  const start = turns[sections];
  const decay = Math.exp(-24 * h);
  for (let step = 1; step <= steps; step++) {
    turns[sections] = lerp(start, angle, step / steps);
    for (let i = 0; i < sections; i++) {
      const torque = turns[i + 1] - turns[i] + (i ? turns[i - 1] - turns[i] : 0);
      speeds[i] = (speeds[i] + torque * 155 * 155 * h) * decay;
    }
    for (let i = 0; i < sections; i++) {
      turns[i] += speeds[i] * h;
    }
  }
  for (let i = 0; i < sections; i++) {
    if (Math.abs(turns[i] - angle) > 0.001 || Math.abs(speeds[i]) > 0.015) return true;
  }
  turns.fill(angle);
  speeds.fill(0);
  return false;
}

export function stepVerletRope({
  points,
  previous,
  count,
  anchor,
  drag,
  dragTarget,
  segmentLength,
  gravity,
  dt,
  monitorBounds,
  cardDrop,
  tmp
}) {
  const invMass = (i) => (i === 0 ? 0 : i === count ? 0.14 : 1);
  for (let i = 1; i <= count; i++) {
    const p = points[i];
    const q = previous[i];
    if (i === count && drag) {
      q.copy(p);
      continue;
    }
    tmp.subVectors(p, q).multiplyScalar(0.935);
    q.copy(p);
    p.add(tmp);
    p.y += gravity * dt * dt;
  }
  const { left, right, bottom, top, front } = monitorBounds;
  for (let it = 0; it < 70; it++) {
    points[0].copy(anchor);
    if (drag) points[count].copy(dragTarget);
    for (let i = 0; i < count; i++) {
      const a = points[i];
      const b = points[i + 1];
      tmp.subVectors(b, a);
      const len = tmp.length() || 1e-6;
      const diff = (len - segmentLength) / len;
      const wa = invMass(i);
      const wb = drag && i + 1 === count ? 0 : invMass(i + 1);
      const sum = wa + wb;
      if (!sum) continue;
      a.addScaledVector(tmp, (diff * wa) / sum);
      b.addScaledVector(tmp, (-diff * wb) / sum);
    }
    for (let i = 1; i <= count; i++) {
      const p = points[i];
      if (p.x > left - 0.04 && p.x < right + 0.04 && p.y > bottom - 0.02 && p.y < top + 0.03) {
        p.z = Math.max(p.z, front + (i === count ? 0.03 : 0.016));
      }
      if (p.y < 0.02) p.y = 0.02;
    }
    const end = points[count];
    const lowest = end.y - cardDrop * 0.98;
    if (lowest < 0.012) end.y += 0.012 - lowest;
  }
}
