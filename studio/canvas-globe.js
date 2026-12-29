export function createCanvasGlobe(
  { earth, mount },
  { context2d, levels, refreshLevels, project, place, plane, scaled, part, visibleBox },
  rect
) {
  const map = earth.material.map.image;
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
  return {
    get moved() {
      return earth.rotation.y !== previousYaw || earth.rotation.x !== previousTilt;
    },
    draw(g, daylight, plate) {
      if (visibleBox(mount.position.x, 0.22, mount.position.z, 0.19, 0.24, 0.17)) {
        plane(0, 0.2, 0, 0.34, 0.42, mount);
        part(daylight, rect, 0.34, 0.42);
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
    }
  };
}
