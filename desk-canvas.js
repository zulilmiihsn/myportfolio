import { MONITOR, roundedRect } from './studio/config.js?v=81';

const ATLAS_RECTS = {
  globe: [0, 0, 510, 630],
  pendant: [520, 0, 550, 400],
  keyboard: [99, 692, 1830, 57],
  mouse: [1100, 0, 432, 448],
  clasp: [1540, 0, 450, 450]
};
function context2d(canvas, options) {
  const context = canvas.getContext('2d', options);
  if (!context) throw new Error('Desk canvas unavailable');
  return context;
}
// Canvas fallback for browsers without a usable WebGL context. The camera, mesh
// transforms, picking and strap simulation are shared with the WebGL renderer.
export function createDeskPainter({
  cv,
  cam,
  V,
  artwork,
  screen,
  display,
  wallpaper,
  mount,
  earth,
  legend,
  pendant,
  lampHome,
  lampDiameter,
  bloom,
  wallDay,
  wallNight,
  wallMix,
  roomFrame,
  cardShadow,
  penumbra,
  cardG,
  fc,
  bc,
  front,
  back,
  CW,
  CH,
  mouse,
  footprint,
  stride,
  RM,
  across,
  rPos,
  rUv,
  strapM,
  activeKeys,
  satinLight,
  options
}) {
  let lastSwing, lastX, lastZ, lastPitch, hadKeys;
  let minX, minY, maxX, maxY;
  const [day, night] = artwork;
  const base = cv.getContext('2d', { alpha: false });
  let g = base,
    panelLeft = 0,
    panelTop = 0,
    lastPanelZ;
  if (!g || !day || !night) throw new Error('Desk artwork unavailable');
  // During a fade the lighting can use fewer pixels, but the text must stay
  // at display resolution. Rasterize just the visible glass when it changes.
  const glass = document.createElement('canvas');
  glass.className = 'monitor-detail';
  glass.setAttribute('aria-hidden', 'true');
  glass.hidden = true;

  const panel = glass.getContext('2d');
  if (!panel) throw new Error('Monitor canvas unavailable');
  let panelDirty = true,
    reflectionDirty = false,
    lastPlate,
    lastReflection,
    lastReflectionVersion;
  // Only diffuse light lives in this smaller buffer. Keep printed artwork,
  // silhouettes and contact shadows at the display's full resolution.
  const room = document.createElement('canvas');
  const bg = context2d(room, { alpha: false });
  const closeup = document.createElement('canvas');
  const closeupContext = closeup.getContext('2d', { alpha: false });
  let closeupReady = false;
  let fullWidth = 0,
    fullHeight = 0,
    quickWidth = 0,
    quickHeight = 0;
  let motionPixels = 1280 * 720,
    lastMotion = 0,
    samples = 0,
    late = 0;
  // Adjust the next transition, never the one being displayed. Ignore the
  // first frames (image decode) and isolated stalls rather than chasing FPS.
  function motionSize(now, full) {
    if (full) {
      lastMotion = 0;
      return;
    }
    if (!lastMotion) {
      if (samples >= 6) {
        if (late > samples * 0.15) motionPixels = Math.max(960 * 540, motionPixels * 0.85);
        else if (late === 0) motionPixels = Math.min(fullWidth * fullHeight, motionPixels * 1.15);
      }
      const scale = Math.min(1, Math.sqrt(motionPixels / (fullWidth * fullHeight)));
      quickWidth = Math.round(fullWidth * scale);
      quickHeight = Math.round(fullHeight * scale);
      samples = late = 0;
    } else if (now - lastMotion < 250) {
      if (++samples > 2 && now - lastMotion > 21) late++;
    }
    lastMotion = now;
  }
  let changed = true,
    lastLight = -1,
    previousCard = null,
    lastZCamera;
  // Downsample the artwork once per change. A single bilinear sample of the
  // original 1200px card loses most of the lettering in the wide shot.
  const levels = new WeakMap();
  // Refresh existing levels for fixed-size dynamic artwork. Keeping the
  // backing surfaces avoids allocating new raster targets during a gesture.
  function refreshLevels(source) {
    const chain = levels.get(source);
    if (!chain) return;
    for (let i = 1; i < chain.length; i++) {
      const layer = chain[i],
        target = context2d(layer);
      target.clearRect(0, 0, layer.width, layer.height);
      target.drawImage(chain[i - 1], 0, 0, layer.width, layer.height);
    }
  }
  function scaled(source, width) {
    let chain = levels.get(source);
    if (!chain) {
      chain = [source];
      levels.set(source, chain);
    }
    let level = 0;
    // Stop before the next level would need to be enlarged on screen.
    while (chain[level].width / 2 >= Math.max(48, width)) {
      const input = chain[level++];
      if (chain[level]) continue;
      const layer = document.createElement('canvas');
      layer.width = Math.ceil(input.width / 2);
      layer.height = Math.ceil(input.height / 2);
      context2d(layer).drawImage(input, 0, 0, layer.width, layer.height);
      chain.push(layer);
    }
    return chain[level];
  }
  let projectedWidth = 0;
  const p = new V();
  function project(x, y, z, node) {
    p.set(x, y, z);
    if (node) p.applyMatrix4(node.matrixWorld);
    p.project(cam);
    if (g === panel)
      return [((1 + p.x) * fullWidth) / 2 - panelLeft, ((1 - p.y) * fullHeight) / 2 - panelTop];
    return [((1 + p.x) * cv.width) / 2, ((1 - p.y) * cv.height) / 2];
  }
  // Map the artwork to its projected local axes. Use a narrow strip for each
  // section of the ribbon so a real twist passes through edge-on.
  function place(a, b, c, w, h) {
    g.setTransform(
      (b[0] - a[0]) / w,
      (b[1] - a[1]) / w,
      (c[0] - a[0]) / h,
      (c[1] - a[1]) / h,
      a[0],
      a[1]
    );
  }
  function plane(x, y, z, w, h, node, flat = false) {
    const origin = project(x - w / 2, y + (flat ? 0 : h / 2), z - (flat ? h / 2 : 0), node);
    const right = project(x + w / 2, y + (flat ? 0 : h / 2), z - (flat ? h / 2 : 0), node);
    const lower = project(x - w / 2, y - (flat ? 0 : h / 2), z + (flat ? h / 2 : 0), node);
    const far = project(x + w / 2, y - (flat ? 0 : h / 2), z + (flat ? h / 2 : 0), node);
    // Center the affine approximation between the projected near and far edges.
    const dx = (far[0] - lower[0] - right[0] + origin[0]) / 4,
      dy = (far[1] - lower[1] - right[1] + origin[1]) / 4;
    origin[0] -= dx;
    origin[1] -= dy;
    right[0] += dx;
    right[1] += dy;
    lower[0] += dx;
    lower[1] += dy;
    place(origin, right, lower, w, h);
    projectedWidth = Math.hypot(right[0] - origin[0], right[1] - origin[1]);
    g.translate(w / 2, h / 2);
  }
  const map = earth.material.map.image;
  // Decode the second material atlas before the first toggle. Keep the
  // original available for the close-up, with the same mip chain for motion.
  scaled(day, 256);
  scaled(night, 256);
  const globe = document.createElement('canvas');
  const globeCtx = context2d(globe);
  const latitudes = new Float64Array(512),
    widths = new Float64Array(512);
  let previousYaw, previousTilt, globeLight;
  function paintGlobe(size) {
    const diameter = size <= 100 ? 128 : size <= 196 ? 256 : 512,
      radius = diameter / 2;
    const { x: tilt, y: yaw } = earth.rotation;
    // Zooming out can sample the existing globe and its smaller pyramid levels.
    if (yaw === previousYaw && tilt === previousTilt && globe.width >= diameter) return;
    if (globe.width !== diameter) {
      globe.width = globe.height = diameter;
      globeLight = globeCtx.createRadialGradient(
        radius * 0.57,
        radius * 0.42,
        8,
        radius,
        radius,
        radius + 2
      );
      globeLight.addColorStop(0, '#f3fbff38');
      globeLight.addColorStop(0.56, '#22304741');
      globeLight.addColorStop(1, '#071121b0');
      levels.delete(globe);
      // Latitude and chord width depend on the raster size, not the spin.
      for (let row = 0; row < diameter; row++) {
        const v = (row + 0.5 - radius) / radius;
        latitudes[row] = Math.asin(-v);
        widths[row] = Math.sqrt(1 - v * v) * diameter;
      }
    }
    previousYaw = yaw;
    previousTilt = tilt;
    // Reproject the local equirectangular map into narrow latitude bands.
    const ctx = globeCtx;
    ctx.clearRect(0, 0, diameter, diameter);
    const center = (((0.25 - yaw / (Math.PI * 2)) % 1) + 1) % 1;
    const span = map.width / 2,
      near = ((center + 0.75) % 1) * map.width,
      far = (near + span) % map.width;
    for (let row = 0; row < diameter; row++) {
      const lat = latitudes[row] + tilt;
      // Crossing a pole mirrors latitude and shifts longitude by half a turn.
      const overPole = Math.abs(lat) > Math.PI / 2;
      const latitude = overPole ? Math.sign(lat) * Math.PI - lat : lat;
      const sy = (0.5 - latitude / Math.PI) * map.height;
      const start = overPole ? far : near,
        first = Math.min(span, map.width - start);
      const width = widths[row],
        left = radius - width / 2;
      ctx.drawImage(map, start, sy, first, 1, left, row, (width * first) / span, 1);
      if (first < span)
        ctx.drawImage(
          map,
          0,
          sy,
          span - first,
          1,
          left + (width * first) / span,
          row,
          width * (1 - first / span),
          1
        );
    }
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = globeLight;
    ctx.fillRect(0, 0, diameter, diameter);
    ctx.globalCompositeOperation = 'source-over';
    // Repaint existing smaller levels in place instead of allocating a new
    // chain of canvases on every turn. The globe has transparent corners.
    refreshLevels(globe);
  }
  // Use the four projected corners for horizontal metal edges. The image
  // transform alone is affine and cannot make the far side narrower.
  function outline(x, y, z, w, h) {
    const corners = [
      project(x - w / 2, y, z - h / 2),
      project(x + w / 2, y, z - h / 2),
      project(x + w / 2, y, z + h / 2),
      project(x - w / 2, y, z + h / 2)
    ];
    const radius = Math.max(1, (corners[1][0] - corners[0][0]) * 0.01);
    g.resetTransform();
    g.beginPath();
    g.moveTo((corners[3][0] + corners[0][0]) / 2, (corners[3][1] + corners[0][1]) / 2);
    corners.forEach((p, i) => {
      g.arcTo(...p, ...corners[(i + 1) % 4], radius);
    });
    g.closePath();
    plane(x, y, z, w, h, null, true);
  }
  function paintStrap(smoothEdge) {
    const point = (i) => project(rPos[i * 3], rPos[i * 3 + 1], rPos[i * 3 + 2]);
    const texture = scaled(
      strapM.map.image,
      Math.max(60, ((g === panel ? fullHeight : cv.height) / cam.position.z) * 0.13)
    );
    g.save();
    plane(0, 0, 0, 2, 1.22, screen);
    g.beginPath();
    g.rect(-1, -0.61, 2, 1.22);
    g.clip();
    g.resetTransform();
    g.beginPath();
    let width = 0;
    for (let i = 0; i <= RM; i += 3) {
      const j = i * stride;
      if (rPos[j * 3 + 2] < 0.029 || rPos[j * 3 + 1] < 0.46) continue;
      const [x, y] = point(j + across / 2);
      if (!width) width = Math.abs(point(j)[0] - point(j + across)[0]);
      g.lineTo(x + 0.22 * width, y + 0.24 * width);
    }
    if (width > 0) {
      g.lineCap = 'round';
      g.strokeStyle = '#0c101618';
      g.lineWidth = width * 0.95;
      g.stroke();
    }
    g.restore();
    // Clip the strip overlaps to one continuous edge on the broad face.
    // Leave folds that turn edge-on to the individual projected strips.
    let firstRow = 0;
    if (smoothEdge) {
      while (
        firstRow < RM &&
        (rPos[firstRow * stride * 3 + 1] > 1.7 || rPos[firstRow * stride * 3 + 2] < 0.029)
      )
        firstRow++;
    }
    const edges = [];
    let direction = 0,
      continuous = smoothEdge && firstRow < RM;
    for (let i = firstRow; i <= RM && continuous; i++) {
      const a = point(i * stride),
        b = point(i * stride + across);
      const side = Math.sign(b[0] - a[0]);
      if (!side || (direction && side !== direction)) continuous = false;
      direction = side;
      edges.push([a, b]);
    }
    if (continuous) {
      g.save();
      g.resetTransform();
      g.beginPath();
      g.moveTo(...edges[0][0]);
      for (const [a] of edges) g.lineTo(...a);
      for (let i = edges.length - 1; i >= 0; i--) g.lineTo(...edges[i][1]);
      g.closePath();
      g.clip();
    }
    let lastRow = -1,
      left,
      right;
    for (let i = 0; i < RM; i++) {
      const j = i * stride;
      if (rPos[j * 3 + 1] > 1.7 || rPos[j * 3 + 2] < 0.029) continue;
      const row = continuous ? edges[i - firstRow] : null,
        next = continuous ? edges[i - firstRow + 1] : null;
      let [a, b] = row || (i === lastRow ? [left, right] : [point(j), point(j + across)]);
      let [c, d] = next || [point(j + stride), point(j + stride + across)];
      left = c;
      right = d;
      lastRow = i + 1;
      if (
        Math.max(a[1], b[1], c[1], d[1]) < 0 ||
        Math.min(a[1], b[1], c[1], d[1]) > g.canvas.height
      )
        continue;
      // The back of the band has its own print facing the reader.
      if ((b[0] - a[0]) * (c[1] - a[1]) > (b[1] - a[1]) * (c[0] - a[0]))
        [a, b, c, d] = [b, a, d, c];
      const sy = (1 - rUv[2 * (j + stride) + 1]) * texture.height;
      const h = (rUv[2 * (j + stride) + 1] - rUv[2 * j + 1]) * texture.height;
      if (h <= 0) continue;
      const dx = (d[0] - c[0] - b[0] + a[0]) * 0.5,
        dy = (d[1] - c[1] - b[1] + a[1]) * 0.5;
      const ax = a[0] - dx / 2,
        ay = a[1] - dy / 2,
        bx = b[0] + dx / 2,
        by = b[1] + dy / 2;
      const stripWidth = Math.abs(bx - ax);
      if (stripWidth < 0.1) continue;
      // V increases down the strap. Map the top of each source strip to its lower edge.
      const x = c[0] + dx / 2,
        y = c[1] + dy / 2;
      g.setTransform(
        (bx - ax) / texture.width,
        (by - ay) / texture.width,
        (ax - x) / h,
        (ay - y) / h,
        x,
        y
      );
      const offset = ((sy % texture.height) + texture.height) % texture.height;
      // Extend adjacent strips by one screen pixel, including on high-DPI displays.
      const span = h + Math.min(h * 0.35, h / Math.max(1, Math.abs(ay - y)));
      const first = Math.min(span, texture.height - offset);
      const bleed = continuous ? texture.width * Math.min(0.18, 2 / Math.max(1, stripWidth)) : 0;
      g.drawImage(
        texture,
        0,
        offset,
        texture.width,
        first,
        -bleed,
        0,
        texture.width + bleed * 2,
        first
      );
      if (first < span)
        g.drawImage(
          texture,
          0,
          0,
          texture.width,
          span - first,
          -bleed,
          first,
          texture.width + bleed * 2,
          span - first
        );
      const visible = Math.min(1, stripWidth / (width || 1));
      const tint = 0.32 * (1 - visible);
      if (tint > 0.012) {
        g.fillStyle = 'rgba(22,19,20,' + tint + ')';
        g.fillRect(0, 0, texture.width, h);
      }
    }
    if (continuous) g.restore();
  }
  let previousLight = [];
  function backdrop(daylight) {
    const w = Math.ceil(cv.width / 3),
      h = Math.ceil(cv.height / 3);
    if (room.width !== w || room.height !== h) {
      room.width = w;
      room.height = h;
    }
    // Align both surfaces with the back edge, even when the camera orbits.
    const a = project(-4, 0, -0.9),
      b = project(4, 0, -0.9);
    const unit = project(0, 0, -0.9)[1] - project(0, 1, -0.9)[1];
    // A card flip or typing does not change the room's illumination.
    // Cache the broad halo at room resolution. The lamp itself moves in full resolution.
    const lamp = daylight > 0 ? project(0, -0.11, 0, pendant) : [0, 0];
    const lampX = Math.round((lamp[0] * w) / cv.width),
      lampY = Math.round((lamp[1] * h) / cv.height);
    const light = [
      cv.width,
      cv.height,
      ...a,
      ...b,
      unit,
      lampX,
      lampY,
      daylight,
      wallMix.value,
      options.sky?.warm,
      options.sky?.brightness
    ];
    if (light.every((value, i) => value === previousLight[i])) return;
    previousLight = light;
    bg.setTransform(w / cv.width, 0, 0, h / cv.height, 0, 0);
    const { x, top, z, width, height } = roomFrame;
    const left = project(x - width / 2, top, z),
      right = project(x + width / 2, top, z);
    const bottom = project(x - width / 2, top - height, z);
    bg.transform(
      (right[0] - left[0]) / wallDay.width,
      (right[1] - left[1]) / wallDay.width,
      (bottom[0] - left[0]) / wallDay.height,
      (bottom[1] - left[1]) / wallDay.height,
      left[0],
      left[1]
    );
    // Extend the top texel like WebGL's clamp-to-edge on tall screens.
    function drawWall(map) {
      if (Math.max(left[1], right[1]) > -2)
        bg.drawImage(map, 0, 0, map.width, 1, 0, -map.height, map.width, map.height + 1);
      if (left[0] > -2)
        bg.drawImage(map, 0, 0, 1, map.height, -map.width, 0, map.width + 1, map.height);
      if (right[0] < cv.width + 2)
        bg.drawImage(map, map.width - 1, 0, 1, map.height, map.width - 1, 0, map.width, map.height);
      if (bottom[1] < cv.height)
        bg.drawImage(
          map,
          0,
          map.height - 1,
          map.width,
          1,
          0,
          map.height - 1,
          map.width,
          map.height
        );
      bg.drawImage(map, 0, 0);
    }
    if (wallMix.value < 1) drawWall(wallNight);
    if (wallMix.value > 0) {
      bg.globalAlpha = wallMix.value;
      drawWall(wallDay);
      bg.globalAlpha = 1;
    }
    bg.setTransform(w / cv.width, 0, 0, h / cv.height, 0, 0);
    bg.transform((b[0] - a[0]) / 8, (b[1] - a[1]) / 8, 0, unit, a[0], a[1]);
    const gradient = bg.createLinearGradient(0, 0, 0, 1.2);
    const mix = (r, b) => Math.round(r + (b - r) * daylight);
    gradient.addColorStop(0, 'rgb(' + mix(44, 128) + ',' + mix(46, 122) + ',' + mix(52, 116) + ')');
    gradient.addColorStop(
      0.12,
      'rgb(' + mix(62, 193) + ',' + mix(64, 187) + ',' + mix(74, 179) + ')'
    );
    gradient.addColorStop(1, 'rgb(' + mix(69, 214) + ',' + mix(72, 210) + ',' + mix(82, 203) + ')');
    bg.fillStyle = gradient;
    bg.beginPath();
    bg.rect(-16, -2 / unit, 40, 24);
    bg.fill();
    const side = bg.createLinearGradient(1.9, 0, 6.3, 0.45);
    side.addColorStop(0, '#fff6e825');
    side.addColorStop(0.6, '#221d2319');
    side.addColorStop(1, '#191b232b');
    bg.fillStyle = side;
    bg.fill();
    bg.globalAlpha = (0.12 * options.sky.warm + 0.08 * (1 - options.sky.brightness)) * daylight;
    bg.fillStyle = options.sky.warm > 0.35 ? '#edbc87' : '#455677';
    bg.fill();
    bg.globalAlpha = 1;
    if (daylight > 0) {
      bg.globalAlpha = 0.41 * daylight;
      bg.drawImage(bloom, 4 + lampHome.x - 1.1, -0.38, 2.2, 1.02);
      const x = (lampX * cv.width) / w,
        y = (lampY * cv.height) / h;
      bg.setTransform(w / cv.width, 0, 0, h / cv.height, 0, 0);
      bg.globalAlpha = 0.46 * daylight;
      bg.drawImage(bloom, x - unit * 0.5, y - unit * 0.38, unit, 1.1 * unit);
      bg.globalAlpha = 1;
    }
  }
  const lip = g.createLinearGradient(0, -0.013, 0, 0.013);
  lip.addColorStop(0, '#a5a6ac');
  lip.addColorStop(0.24, '#78797f');
  lip.addColorStop(1, '#353638');
  const metal = g.createLinearGradient(-0.38, -0.23, 0.42, 0.1);
  for (const [u, c] of [
    [0, '#525356'],
    [0.35, '#808186'],
    [0.47, '#646568'],
    [0.64, '#8b8c90'],
    [1, '#68696b']
  ])
    metal.addColorStop(u, c);
  const alloy = g.createLinearGradient(-0.085, 0, 0.085, 0.012);
  for (const [u, c] of [
    [0, '#3f4248'],
    [0.1, '#636569'],
    [0.55, '#737578'],
    [0.88, '#505255'],
    [1, '#424448']
  ])
    alloy.addColorStop(u, c);
  function part(daylight, [x, y, w, h], width, height, row = 0) {
    // Preserve at least one source pixel per destination pixel for thin metal rims.
    function draw(sheet) {
      const layer = scaled(sheet, (projectedWidth * sheet.width) / w);
      const ratio = layer.width / sheet.width;
      g.drawImage(
        layer,
        x * ratio,
        (y + row * 50) * ratio,
        w * ratio,
        h * ratio,
        -width / 2,
        -height / 2,
        width,
        height
      );
    }
    if (daylight < 0.01) draw(night);
    else if (daylight > 0.99) draw(day);
    else {
      draw(night);
      g.globalAlpha = daylight;
      draw(day);
      g.globalAlpha = 1;
    }
  }
  function damage(x, y, width, height) {
    g.rect(x, y, width, height);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + width);
    maxY = Math.max(maxY, y + height);
  }
  function region(x, y, z, width, height, toTop = false) {
    const [cx, cy] = project(x, y, z);
    const scale = (cv.height * display.projectionScale) / (2 * (cam.position.z - z));
    const top = toTop ? 0 : Math.floor(cy - height * scale);
    damage(
      Math.floor(cx - (width * scale) / 2),
      top,
      Math.ceil(width * scale) + 2,
      Math.ceil(cy + height * scale) - top
    );
  }
  function visibleBox(x, y, z, halfWidth, halfHeight, halfDepth) {
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (const dx of [-halfWidth, halfWidth])
      for (const dy of [-halfHeight, halfHeight])
        for (const dz of [-halfDepth, halfDepth]) {
          const [px, py] = project(x + dx, y + dy, z + dz);
          // Objects crossing the near plane are handed back to Canvas.
          if (p.z < -1 || !Number.isFinite(px + py)) return true;
          left = Math.min(left, px);
          right = Math.max(right, px);
          top = Math.min(top, py);
          bottom = Math.max(bottom, py);
        }
    return right >= minX - 2 && left <= maxX + 2 && bottom >= minY - 2 && top <= maxY + 2;
  }
  function paintScreen() {
    plane(0, 0, 0, MONITOR.displayWidth, MONITOR.displayHeight, screen);
    g.fillStyle = '#252629';
    g.beginPath();
    roundedRect(g, -1, -0.61, 2, 1.22, 0.015);
    g.rect(-0.965, -0.565, 1.93, 1.13);
    g.fill('evenodd');
    g.fillStyle = '#ffffff47';
    g.fillRect(-0.987, -0.606, 1.974, 0.004);
    g.strokeStyle = '#141518';
    g.lineWidth = 0.016;
    g.strokeRect(-0.966, -0.566, 1.932, 1.132);
    g.fillStyle = '#c6c6bf';
    g.fillRect(0.885, 0.587, 0.021, 0.003);
    g.drawImage(scaled(display.image, projectedWidth * 1.06), -0.96, -0.56, 1.92, 1.12);
  }
  function paintBadge(daylight, smoothEdge) {
    paintStrap(smoothEdge);
    const face = project(0, 0, 0, front),
      right = project(0.1, 0, 0, front);
    const flipped = right[0] < face[0];
    plane(0, 0, 0, CW, CH, flipped ? back : front);
    // The printed artwork already includes the laminate and rim.
    g.drawImage(scaled(flipped ? bc : fc, Math.max(projectedWidth, 48)), -CW / 2, -CH / 2, CW, CH);
    plane(0, -0.025, 0.012, 0.09, 0.09, cardG);
    part(daylight, ATLAS_RECTS.clasp, 0.09, 0.09);
  }
  function paint(daylight, full, cardMoved, stationary, now) {
    if (fullWidth <= 0 || fullHeight <= 0) return;
    motionSize(now, full);
    const w = full ? fullWidth : quickWidth,
      h = full ? fullHeight : quickHeight;
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
      changed = true;
    }
    cam.updateMatrixWorld();
    // Only these transforms are used by Canvas artwork and pointer picking.
    mount.updateMatrixWorld();
    screen.updateMatrixWorld();
    pendant.updateMatrixWorld();
    mouse.updateMatrixWorld();
    cardG.updateMatrixWorld();
    g.resetTransform();
    // Resizing the drawing buffer resets all Canvas 2D sampling settings.
    g.imageSmoothingQuality = 'low';
    // The same projection drives picking and drawing. Keep both old and new
    // bounds so an animated object never leaves pixels behind.
    const detail = stationary && wallpaper.value === 0 && !cardMoved;
    if (detail === glass.hidden) {
      glass.hidden = !detail;
      panelDirty = changed = true;
    }
    const all =
      !full || changed || !previousCard || lastLight !== daylight || lastZCamera !== cam.position.z;
    const plate = legend.material.map.image;
    const card = full && !detail && (all || cardMoved) ? cardBounds() : previousCard;
    minX = w;
    minY = h;
    maxX = 0;
    maxY = 0;
    if (!all) {
      g.save();
      g.beginPath();
      if (cardMoved) {
        if (previousCard) {
          const left = Math.min(previousCard.left, card.left);
          damage(left, 0, Math.max(previousCard.right, card.right) - left, h);
          if (previousCard.shadow) damage(...previousCard.shadow);
        }
        if (card.shadow) damage(...card.shadow);
      }
      if (
        plate !== lastPlate ||
        earth.rotation.y !== previousYaw ||
        earth.rotation.x !== previousTilt
      )
        region(mount.position.x, 0.24, mount.position.z, 0.37, 0.37);
      if (reflectionDirty && satinLight.visible) region(0.16, 0.001, 0.72, 2.8, 0.42);
      if (pendant.rotation.z !== lastSwing)
        region(lampHome.x, lampHome.y, lampHome.z, lampDiameter + 0.24, lampDiameter, true);
      if (
        mouse.position.x !== lastX ||
        mouse.position.z !== lastZ ||
        mouse.rotation.x !== lastPitch
      )
        region(1.19, 0.035, 0.86, 1.06, 0.47);
      if (activeKeys.size || hadKeys) region(0.16, 0.055, 0.86, 1.93, 0.4);
      g.clip();
    } else {
      minX = minY = 0;
      maxX = w;
      maxY = h;
    }
    const globeMoved = earth.rotation.y !== previousYaw || earth.rotation.x !== previousTilt;
    const lampMoved = pendant.rotation.z !== lastSwing;
    const canCache = closeupContext && full && stationary && wallpaper.value === 1;
    if (all || globeMoved || lampMoved || !stationary) closeupReady = false;
    changed = reflectionDirty = false;
    lastPlate = plate;
    lastLight = daylight;
    previousCard = card;
    lastZCamera = cam.position.z;
    lastSwing = pendant.rotation.z;
    lastX = mouse.position.x;
    lastZ = mouse.position.z;
    lastPitch = mouse.rotation.x;
    hadKeys = activeKeys.size > 0;
    if (canCache && closeupReady) {
      // The close-up camera and furniture stay fixed during a card flip.
      // Restore the dirty region from the cached scene before drawing the card.
      const x = Math.max(0, minX),
        y = Math.max(0, minY);
      const width = Math.min(w, maxX) - x,
        height = Math.min(h, maxY) - y;
      if (width > 0 && height > 0) {
        g.drawImage(closeup, x, y, width, height, x, y, width, height);
        paintBadge(daylight, stationary && !cardMoved);
      }
      g.resetTransform();
      if (!all) g.restore();
      return;
    }
    if (all) backdrop(daylight);
    const saveCloseup = canCache && all && !cardMoved;
    try {
      if (saveCloseup) {
        if (closeup.width !== w || closeup.height !== h) {
          closeup.width = w;
          closeup.height = h;
        }
        g = closeupContext;
        g.resetTransform();
      }
      g.drawImage(room, 0, 0, cv.width, cv.height);
      if (cardShadow.visible) {
        const { position, scale, material } = cardShadow;
        plane(position.x, position.y, position.z, scale.x, scale.y, null, true);
        g.globalAlpha = material.opacity;
        g.drawImage(penumbra, -scale.x / 2, -scale.y / 2, scale.x, scale.y);
        g.globalAlpha = 1;
      }
      if (satinLight.visible) {
        plane(satinLight.position.x, 0.001, 0.72, 2.12, 1.35, null, true);
        g.globalAlpha = satinLight.material.opacity;
        g.drawImage(satinLight.material.map.image, -1.06, -0.675, 2.12, 1.35);
        g.globalAlpha = 1;
      }
      // Project each contact separately to avoid drift across the large foreshortened desk.
      for (const [x, z, w, h, opacity] of [
        [0.38, -0.12, 2.95, 1.22, 0.42],
        [0.19, -0.05, 1.32, 0.74, 0.43],
        [-1.08, -0.33, 0.55, 0.38, 0.46],
        [-1.14, -0.29, 0.27, 0.27, 0.86],
        [0.18, 0.85, 1.94, 0.81, 0.46]
      ]) {
        plane(x, 0.001, z, w, h, null, true);
        g.globalAlpha = opacity;
        g.drawImage(penumbra, -w / 2, -h / 2, w, h);
      }
      g.globalAlpha = 1;
      if (visibleBox(mount.position.x, 0.22, mount.position.z, 0.19, 0.24, 0.17)) {
        plane(0, 0.2, 0, 0.34, 0.42, mount);
        part(daylight, ATLAS_RECTS.globe, 0.34, 0.42);
        const rim = g.getTransform().transformPoint({ x: 0, y: -0.043 });
        // Each mark follows its own tangent of the round base.
        const plateRadius = 0.0983,
          labelWidth = 0.056,
          labelHeight = 0.024,
          labelTop = 0.0475;
        for (let i = 0; i < 2; i++) {
          const angle = (i - 0.5) * 0.65;
          const point = (u, y) =>
            project(
              plateRadius * Math.sin(angle) + u * Math.cos(angle),
              y,
              plateRadius * Math.cos(angle) - u * Math.sin(angle),
              mount
            );
          const left = point(-labelWidth / 2, labelTop),
            right = point(labelWidth / 2, labelTop);
          place(
            left,
            right,
            point(-labelWidth / 2, labelTop - labelHeight),
            labelWidth,
            labelHeight
          );
          const image = scaled(plate, 2 * Math.hypot(right[0] - left[0], right[1] - left[1]));
          g.drawImage(
            image,
            (i * image.width) / 2,
            0,
            image.width / 2,
            image.height,
            0,
            0,
            labelWidth,
            labelHeight
          );
        }
        const ball = project(0, 0.244, 0, mount),
          edge = project(0, 0.123, 0, mount);
        const r = Math.hypot(edge[0] - ball[0], edge[1] - ball[1]);
        if (ball[0] + r > 0) {
          paintGlobe(r * 2);
          g.setTransform(1, 0, 0, 1, rim.x, rim.y);
          g.rotate(0.31);
          g.drawImage(scaled(globe, r * 2), -r, -r, r * 2, r * 2);
          g.fillStyle = 'rgba(13,20,29,' + 0.22 * (1 - daylight) + ')';
          g.beginPath();
          g.arc(0, 0, r, 0, Math.PI * 2);
          g.fill();
        }
      }
      if (
        visibleBox(
          pendant.position.x,
          pendant.position.y + 0.9,
          pendant.position.z,
          lampDiameter * 0.65,
          1.12,
          lampDiameter * 0.65
        )
      ) {
        plane(0, 0, 0, 1, 1, pendant);
        g.fillStyle = '#25262a';
        g.fillRect(-0.014, -50, 0.028, 49.79);
        g.fillStyle = '#343438';
        g.fillRect(-0.012, -0.27, 0.024, 0.12);
        // Source artwork includes the clear margin around the shade.
        part(daylight, ATLAS_RECTS.pendant, 0.44 / 0.45, 0.32 / 0.45);
      }
      // Project the aluminum foot and upright separately from the moving display.
      plane(0.16, 0.001, -0.05, 1.06, 0.65, null, true);
      g.globalAlpha = 0.55;
      g.drawImage(footprint, -0.53, -0.325, 1.06, 0.65);
      g.globalAlpha = 1;
      plane(0.16, 0.017, 0.18, 0.8, 0.027);
      g.fillStyle = lip;
      g.beginPath();
      roundedRect(g, -0.4, -0.0135, 0.8, 0.027, 0.01);
      g.fill();
      outline(0.16, 0.031, -0.05, 0.8, 0.46);
      g.fillStyle = metal;
      g.fill();
      g.fillStyle = 'rgba(24,24,26,' + 0.31 * (1 - daylight) + ')';
      g.fill();
      plane(0.16, 0.031, 0.18, 0.8, 0.004);
      g.fillStyle = '#e3e5ebaa';
      g.fillRect(-0.385, -0.002, 0.77, 0.004);
      plane(0.16, 0.032, -0.08, 0.44, 0.26, null, true);
      g.drawImage(penumbra, -0.22, -0.18, 0.44, 0.26);
      plane(0.16, 0.27, -0.08, 0.17, 0.48);
      g.fillStyle = alloy;
      g.fillRect(-0.085, -0.24, 0.17, 0.47);
      g.fillStyle = 'rgba(24,24,26,' + 0.29 * (1 - daylight) + ')';
      g.fillRect(-0.085, -0.24, 0.17, 0.47);
      g.fillStyle = '#242428';
      g.beginPath();
      roundedRect(g, -0.101, 0.22, 0.202, 0.022, 0.007);
      g.fill();
      if (!detail) paintScreen();
      if (visibleBox(0.16, 0.035, 0.86, 1.04, 0.05, 0.43)) {
        plane(0.16, 0.001, 0.86, 1.96, 0.72, null, true);
        g.globalAlpha = 0.58;
        g.drawImage(footprint, -0.98, -0.36, 1.96, 0.72);
        g.globalAlpha = 1;
        plane(0.16, 0.021, 1.11, 1.497, 0.038);
        g.fillStyle = lip;
        g.beginPath();
        roundedRect(g, -0.7485, -0.019, 1.497, 0.038, 0.012);
        g.fill();
        outline(0.16, 0.035, 0.86, 1.5, 0.5);
        g.fillStyle = metal;
        g.fill();
        g.fillStyle = 'rgba(235,234,232,' + (0.12 + 0.36 * daylight) + ')';
        g.fill();
        plane(0.16, 0.035, 1.11, 1.48, 0.003);
        g.fillStyle = '#ffffff88';
        g.fillRect(-0.738, -0.002, 1.476, 0.004);
        outline(0.16, 0.037, 0.86, 1.44, 0.464);
        g.fillStyle = '#424447';
        g.fill();
        // Each keyboard row has its own foreshortening.
        for (let row = 0; row < 5; row++) {
          const z = 0.878 + (row - 2) * 0.085;
          plane(0.16, 0.055, z, 1.41, 0.094, null, true);
          part(daylight, ATLAS_RECTS.keyboard, 1.41, 0.094, row);
        }
        plane(0.16, 0.045, 0.86, 1.44, 0.46, null, true);
        for (const key of activeKeys) {
          g.fillStyle = 'rgba(30,32,38,' + key.depth * 21 + ')';
          g.fillRect(
            (key.x * 1.44) / 1100 - 0.72,
            (key.y * 0.46) / 340 - 0.23,
            (key.w * 1.44) / 1100,
            0.07
          );
        }
      }
      if (visibleBox(mouse.position.x, 0.03, mouse.position.z, 0.23, 0.06, 0.38)) {
        plane(0, 0, 0, 0.34, 0.66, mouse, true);
        g.drawImage(footprint, -0.17, -0.33, 0.34, 0.66);
        plane(0, 0.018, 0, 0.27, 0.62, mouse, true);
        part(daylight, ATLAS_RECTS.mouse, 0.27, 0.62);
      }
    } finally {
      g = base;
    }
    if (saveCloseup) {
      closeupReady = true;
      g.resetTransform();
      g.drawImage(closeup, 0, 0);
    }
    if (!detail) paintBadge(daylight, stationary && !cardMoved);
    else if (panelDirty || lastPanelZ !== cam.position.z) {
      // The silhouette and desktop are stationary during a light change.
      // Reuse one transparent, pixel-aligned layer for the display and badge.
      const [cx, cy] = project(0, 0, 0, screen);
      const pixels =
        (fullHeight * display.projectionScale) / (2 * (cam.position.z - screen.position.z));
      panelLeft = Math.floor((cx * fullWidth) / w - 1.23 * pixels);
      panelTop = Math.floor((cy * fullHeight) / h - 0.73 * pixels);
      const pw = Math.ceil(2.31 * pixels),
        ph = Math.ceil(1.84 * pixels);
      if (glass.width !== pw || glass.height !== ph) {
        glass.width = pw;
        glass.height = ph;
      }
      const x = options.viewport.width / fullWidth,
        y = options.viewport.height / fullHeight;
      Object.assign(glass.style, {
        left: panelLeft * x + 'px',
        top: panelTop * y + 'px',
        width: pw * x + 'px',
        height: ph * y + 'px'
      });
      panel.resetTransform();
      panel.clearRect(0, 0, pw, ph);
      g = panel;
      try {
        paintScreen();
        paintBadge(daylight, stationary && !cardMoved);
      } finally {
        g = base;
      }
      panelDirty = false;
      lastPanelZ = cam.position.z;
    }
    g.resetTransform();
    if (!all) g.restore();
  }
  function cardBounds() {
    let left = Infinity,
      right = -Infinity;
    for (let i = 0; i <= RM; i += 4) {
      const j = 3 * i * stride;
      const [x] = project(rPos[j], rPos[j + 1], rPos[j + 2]);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
    const padding =
      (cv.height * display.projectionScale) / (2 * (cam.position.z - cardG.position.z - 0.14));
    left -= 0.095 * padding;
    right += 0.15 * padding;
    for (const x of [-CW / 2, CW / 2])
      for (const y of [-CH / 2, CH / 2]) {
        const [edge] = project(x, y, 0, front);
        left = Math.min(left, edge - 0.014 * padding);
        right = Math.max(right, edge + 0.014 * padding);
      }
    let shadow;
    if (cardShadow.visible) {
      const { position, scale } = cardShadow;
      // Use the same affine projection as the shadow itself, including the
      // foreshortening at the edges of the close-up.
      plane(position.x, position.y, position.z, scale.x, scale.y, null, true);
      const { a, b, c, d, e, f } = g.getTransform();
      const hw = (Math.abs(a) * scale.x + Math.abs(c) * scale.y) / 2;
      const hh = (Math.abs(b) * scale.x + Math.abs(d) * scale.y) / 2;
      shadow = [
        Math.floor(e - hw) - 1,
        Math.floor(f - hh) - 1,
        Math.ceil(hw * 2) + 4,
        Math.ceil(hh * 2) + 4
      ];
      g.resetTransform();
    }
    return { left: Math.floor(left - 2), right: Math.ceil(right + 2), shadow };
  }
  paint.resize = (w, h) => {
    fullWidth = w;
    fullHeight = h;
    // Keep a stable buffer size for each zoom or fade; restore native detail
    // on the last frame. Local animation always uses the full buffer.
    lastMotion = samples = late = 0;
    panelDirty = changed = true;
  };
  paint.card = (variant) => {
    // A translation only changes the back. The next flip reads it directly.
    const sameFront = fc === variant.front;
    fc = variant.front;
    bc = variant.back;
    if (sameFront && !glass.hidden && front.matrixWorld.elements[0] > 0) return;
    panelDirty = true;
    if (glass.hidden) changed = true;
  };
  paint.monitorChanged = () => {
    // The new card, strap and monitor artwork share the same theme and
    // language. Commit them together when the desktop has finished decoding.
    const reflection = satinLight.material.map;
    if (lastReflection !== reflection || lastReflectionVersion !== reflection.version)
      reflectionDirty = true;
    lastReflection = reflection;
    lastReflectionVersion = reflection.version;
    panelDirty = true;
    if (glass.hidden) changed = true;
  };
  paint.invalidate = (...sources) => {
    if (glass.hidden || !sources.length) changed = true;
    if (!sources.length) panelDirty = true;
    for (const source of sources) levels.delete(source);
  };
  paint.prepareMonitor = (source) => {
    // Bake the glass reflection into both monitor images so the fade keeps
    // the same highlight, even when the high-resolution layer is hidden.
    const context = context2d(source);
    context.drawImage(sheen, 0, 0, source.width, source.height);
    refreshLevels(source);
  };
  const sheen = document.createElement('canvas');
  sheen.width = 192;
  sheen.height = 112;
  const ctx = context2d(sheen);
  const gradient = ctx.createLinearGradient(0, sheen.height * 0.3, sheen.width, sheen.height * 0.6);
  gradient.addColorStop(0, '#0c152610');
  gradient.addColorStop(0.5, '#0c152600');
  gradient.addColorStop(0.7, '#ffffff14');
  gradient.addColorStop(0.745, '#ffffff0b');
  gradient.addColorStop(0.8, '#ffffff17');
  gradient.addColorStop(1, '#ffffff03');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, sheen.width, sheen.height);
  cv.after(glass);
  paint.destroy = () => glass.remove();
  return paint;
}
