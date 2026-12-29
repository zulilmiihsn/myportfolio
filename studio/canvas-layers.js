export function context2d(canvas, options) {
  const context = canvas.getContext('2d', options);
  if (!context) throw new Error('Desk canvas unavailable');
  return context;
}
export function createCanvasLayers(
  { cv, pendant, wallMix, options, roomFrame, wallDay, wallNight, bloom, lampHome },
  project
) {
  // Only diffuse light lives in this smaller buffer. Keep printed artwork,
  // silhouettes and contact shadows at the display's full resolution.
  const room = document.createElement('canvas');
  const bg = context2d(room, { alpha: false });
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
  const prepareMonitor = (source) => {
    // Bake the glass reflection into both monitor images so the fade keeps
    // the same highlight, even when the high-resolution layer is hidden.
    const context = context2d(source);
    context.drawImage(sheen, 0, 0, source.width, source.height);
    refreshLevels(source);
  };
  return { room, levels, scaled, refreshLevels, backdrop, prepareMonitor };
}
