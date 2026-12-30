import { createCanvasGlobe } from './canvas-globe.js?v=85';
import { context2d } from './canvas-layers.js?v=85';
import { MONITOR, roundedRect } from './config.js?v=85';

const ATLAS_RECTS = {
  globe: [0, 0, 510, 630],
  pendant: [520, 0, 550, 400],
  keyboard: [99, 692, 1830, 57],
  mouse: [1100, 0, 432, 448],
  clasp: [1540, 0, 450, 450]
};
export function createCanvasParts(
  objects,
  layers,
  project,
  visibleBox,
  base,
  panel,
  getFullHeight
) {
  const {
    rPos,
    strapM,
    cv,
    cam,
    screen,
    RM,
    stride,
    across,
    rUv,
    display,
    front,
    CW,
    CH,
    back,
    cardG,
    cardShadow,
    penumbra,
    satinLight,
    pendant,
    lampDiameter,
    footprint,
    activeKeys,
    mouse,
    artwork
  } = objects;
  const { room, levels, scaled, refreshLevels } = layers;
  let g = base;
  const [day, night] = artwork;
  let projectedWidth = 0;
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
  // Decode the second material atlas before the first toggle. Keep the
  // original available for the close-up, with the same mip chain for motion.
  scaled(day, 256);
  scaled(night, 256);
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
      Math.max(60, ((g === panel ? getFullHeight() : cv.height) / cam.position.z) * 0.13)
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
  function paintBadge(daylight, smoothEdge, fc, bc) {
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

  const globe = createCanvasGlobe(
    objects,
    { context2d, levels, refreshLevels, project, place, plane, scaled, part, visibleBox },
    ATLAS_RECTS.globe
  );
  function paintFurniture(daylight, detail, plate) {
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
    globe.draw(g, daylight, plate);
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
  }
  return {
    paintBadge,
    paintFurniture,
    paintScreen,
    plane,
    globe,
    setTarget(context) {
      g = context;
    }
  };
}
