// Lanyard strap weave texture, Verlet physics, twist spring chain, and ribbon mesh updates.

import { FONT_FAMILY } from './config.js?v=85';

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
  geometry.setAttribute(
    'normal',
    new THREE.BufferAttribute(new Float32Array(positions.length), 3).setUsage(
      THREE.DynamicDrawUsage
    )
  );
  return { geometry, positions, uvs, stride };
}

// Same result as computeVertexNormals(), without allocating a vector per corner.
export function updateStrapNormals(geometry, positions) {
  if (!geometry.attributes.normal) {
    geometry.computeVertexNormals();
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

function invMass(i, count) {
  return i === 0 ? 0 : i === count ? 0.14 : 1;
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
  damping = 0.935,
  dt,
  monitorBounds,
  cardDrop,
  tmp
}) {
  for (let i = 1; i <= count; i++) {
    const p = points[i];
    const q = previous[i];
    if (i === count && drag) {
      q.copy(p);
      continue;
    }
    tmp.subVectors(p, q).multiplyScalar(damping);
    q.copy(p);
    p.add(tmp);
    p.y += gravity * dt * dt;
  }
  const { left, right, bottom, top, front } = monitorBounds;
  for (let it = 0; it < 24; it++) {
    points[0].copy(anchor);
    if (drag) points[count].copy(dragTarget);
    for (let i = 0; i < count; i++) {
      const a = points[i];
      const b = points[i + 1];
      tmp.subVectors(b, a);
      const len = tmp.length() || 1e-6;
      // Over-relax each correction to match the original 70-pass resting length at 60 Hz.
      const diff = (1.471 * (len - segmentLength)) / len;
      const wa = invMass(i, count);
      const wb = drag && i + 1 === count ? 0 : invMass(i + 1, count);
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

export function createLanyard({
  THREE,
  V,
  mL,
  mR,
  mB,
  mF,
  mT,
  software,
  renderer,
  surface,
  strapMap,
  scene,
  artworkTexture,
  maxAniso,
  PAL,
  reduce,
  cardG,
  CLIP,
  CH,
  input
}) {
  /* Lanyard strap: Verlet physics and ribbon geometry */
  const N = 26,
    RL = 1.05,
    SEG = RL / N,
    A = new V(mL + 0.11, mT + 0.012, mF + 0.022);
  const P = [],
    Q = [];
  for (let i = 0; i <= N; i++) {
    const p = new V(A.x, A.y - i * SEG, A.z + 0.022);
    P.push(p);
    Q.push(p.clone());
  }
  const G = -30,
    DT = 1 / 60,
    tmp = new V();
  const dragT = new V();
  // Walk across the front and back in opposite directions so both prints read the same way.
  // Canvas needs the two edges and center line only. Keep the same longitudinal curve.
  const RM = 96,
    across = software ? 2 : 8;
  const {
    geometry: rGeo,
    positions: rPos,
    uvs: rUv,
    stride
  } = createRopeGeometry(THREE, RM, across);
  const weaveTile = createWeaveTile(surface);
  const strapM = new THREE.MeshStandardMaterial({ roughness: 0.86 });
  strapM.onBeforeCompile = strapMap;
  strapM.customProgramCacheKey = () => 'printed';
  const strap = new THREE.Mesh(rGeo, strapM);
  strap.castShadow = true;
  strap.frustumCulled = false;
  scene.add(strap);
  const drawStrap = (palette) =>
    createStrapTexture({
      surface,
      weaveTile,
      artworkTexture,
      palette,
      anisotropy: Math.min(8, maxAniso),
      RepeatWrapping: THREE.RepeatWrapping
    });
  const straps = { light: drawStrap(PAL.light), dark: drawStrap(PAL.dark) };
  const HW = 0.042,
    ZV = new V(0, 0, 1),
    XV = new V(1, 0, 0),
    tg = new V(),
    wv = new V(),
    pt = new V();
  const curve = new THREE.CatmullRomCurve3();
  const clipAxis = new V(),
    fabricNormal = new V(),
    fabricPoint = new V();
  // The clip drives a damped chain of angular springs. The top fold absorbs the turn.
  const sections = 12,
    turns = new Float64Array(sections + 1),
    speeds = new Float64Array(sections);

  const twist = { turns, speeds, sections, dt: 0, angle: 0, reduce, lerp: THREE.MathUtils.lerp };
  function stepTwist(dt, angle) {
    twist.dt = dt;
    twist.angle = angle;
    return stepTwistChain(twist);
  }
  const lengths = new Float32Array(201),
    scratchA = new V(),
    scratchB = new V();
  function updStrap(pts, angle) {
    const c = curve;
    c.points = pts;
    c.getPoint(0, scratchA);
    for (let i = 1; i <= 200; i++) {
      c.getPoint(i / 200, scratchB);
      lengths[i] = lengths[i - 1] + scratchB.distanceTo(scratchA);
      scratchA.copy(scratchB);
    }
    const Lt = lengths[200];
    let sample = 1;
    clipAxis.copy(XV).negate().applyQuaternion(cardG.quaternion);
    for (let i = 0; i <= RM; i++) {
      const t = i / RM,
        remaining = (1 - t) * Lt;
      const distance = t * Lt;
      while (sample < 200 && lengths[sample] < distance) sample++;
      const low = lengths[sample - 1];
      const u = (sample - 1 + (distance - low) / (lengths[sample] - low || 1)) / 200;
      c.getPoint(u, pt);
      c.getPoint(Math.max(0, u - 0.0001), scratchA);
      c.getPoint(Math.min(1, u + 0.0001), scratchB);
      tg.subVectors(scratchB, scratchA).normalize();
      wv.crossVectors(tg, ZV);
      if (wv.lengthSq() < 1e-3) wv.copy(XV).negate();
      wv.normalize();
      // The tangent points down. Twist the free end and seat its edges inside the rotating clip.
      // Confine the twist below the monitor rim. The lower strap turns as one with the clip.
      // Spread the turn over the upper two thirds at nearly constant twist per unit length.
      // Ease only the ends so the middle does not bunch up.
      const span = THREE.MathUtils.clamp((t - 0.17) / 0.56, 0, 1);
      const edge = Math.min(span, 1 - span),
        ramp = 0.15;
      const progress = (edge < ramp ? (edge * edge) / (2 * ramp) : edge - ramp / 2) / (1 - ramp);
      const twist = span < 0.5 ? progress : 1 - progress;
      const grip = 1 - THREE.MathUtils.smoothstep(remaining, 0, SEG);
      let roll = 0;
      if (twist > 0) {
        const u = sections * THREE.MathUtils.smoothstep(t, 0.17, 0.88),
          j = Math.floor(u);
        const rotation =
          j === sections ? angle : THREE.MathUtils.lerp(turns[j], turns[j + 1], u - j);
        roll = rotation * twist;
        wv.applyAxisAngle(tg, -roll);
        wv.lerp(clipAxis, grip).normalize();
      }
      // Cup the webbing through the upper fold, preserving its arc length as it turns edge-on.
      const halfWidth = HW - 0.006 * grip;
      const bend = 1.08 * Math.sin(roll) * Math.sin(Math.PI * twist);
      const radius = Math.abs(bend) > 0.0001 ? halfWidth / bend : 0;
      fabricNormal.crossVectors(wv, tg).normalize();
      if (twist > 0 && pt.y > mB) pt.z = Math.max(pt.z, mF + 0.006 + halfWidth * Math.abs(wv.z));
      for (let j = 0; j <= across; j++) {
        const s = (2 * j) / across - 1,
          theta = s * bend;
        const lateral = radius ? radius * Math.sin(theta) : halfWidth * s;
        const depth = radius ? radius * (1 - Math.cos(theta)) : 0;
        fabricPoint.copy(pt).addScaledVector(wv, lateral).addScaledVector(fabricNormal, depth);
        const frontIndex = i * stride + j,
          backIndex = i * stride + stride - 1 - j;
        const thickness = 0.0018;
        fabricPoint.addScaledVector(fabricNormal, thickness).toArray(rPos, frontIndex * 3);
        fabricPoint.addScaledVector(fabricNormal, -2 * thickness).toArray(rPos, backIndex * 3);
      }
    }
    // Only picking reads the sphere, and the raycaster rebuilds it on demand.
    rGeo.boundingSphere = null;
    if (renderer) {
      rGeo.attributes.position.needsUpdate = true;
      updateStrapNormals(rGeo, rPos);
    }
  }
  const pre = [
    new V(A.x, mT - 0.07, -mF - 0.012),
    new V(A.x, mT + 0.016, -mF + 0.01),
    new V(A.x, mT + 0.018, mF - 0.01)
  ];
  const monitorBounds = { left: mL, right: mR, bottom: mB, top: mT, front: mF };
  const simulation = {
    points: P,
    previous: Q,
    count: N,
    anchor: A,
    drag: false,
    damping: 0.935,
    dragTarget: dragT,
    segmentLength: SEG,
    gravity: G,
    dt: DT,
    monitorBounds,
    cardDrop: CLIP + CH,
    tmp
  };
  function stepRope() {
    simulation.drag = input.drag;
    simulation.damping = reduce && !input.drag ? 0.55 : 0.935;
    stepVerletRope(simulation);
  }
  return {
    N,
    RL,
    A,
    P,
    Q,
    DT,
    tmp,
    dragT,
    RM,
    across,
    rPos,
    rUv,
    stride,
    strapM,
    strap,
    straps,
    HW,
    ZV,
    sections,
    turns,
    stepTwist,
    updStrap,
    pre,
    stepRope
  };
}
