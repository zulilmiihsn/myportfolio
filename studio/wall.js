// Procedural fallback plaster wall and shared room backdrop projection.

export function paintFallbackWall({ surface, lit, software, lampHome }) {
  // Canvas only samples these diffuse gradients into its downsampled backdrop.
  const density = software ? 96 : 192;
  const wall = surface();
  wall.width = 8 * density;
  wall.height = 4 * density;
  const g = wall.getContext('2d');
  g.setTransform(density, 0, 0, -density, 4 * density, 4 * density);

  const fill = (gradient) => {
    g.fillStyle = gradient;
    g.fillRect(-4, 0, 8, 4);
  };

  function pool(x, y, w, h, color) {
    g.save();
    g.translate(x, y);
    g.scale(w, h);
    const gradient = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, `${color.slice(0, 7)}00`);
    g.fillStyle = gradient;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }

  const plaster = g.createLinearGradient(-2.6, 1.8, 2.8, 0.6);
  plaster.addColorStop(0, lit ? '#dad9d4' : '#3d4450');
  plaster.addColorStop(0.65, lit ? '#b6b4ae' : '#242731');
  plaster.addColorStop(1, lit ? '#999790' : '#17191f');

  // Light from a tall side window, with a soft frame shadow.
  const windowLight = g.createLinearGradient(-2.5, 1.7, -1.87, -0.37);
  const tint = lit ? '#fff9e9' : '#b8d2f5';
  const stops = [
    [0, 0],
    [0.11, 0.75],
    [0.37, 0.88],
    [0.445, 0.37],
    [0.52, 0.81],
    [0.76, 0.65],
    [0.96, 0]
  ];
  for (const [t, k] of stops) {
    const alpha = Math.round(k * (lit ? 206 : 32))
      .toString(16)
      .padStart(2, '0');
    windowLight.addColorStop(t, tint + alpha);
  }
  fill(windowLight);

  const edge = g.createLinearGradient(-1.66, 0, -1.03, -0.085);
  edge.addColorStop(0, '#fff');
  edge.addColorStop(0.5, '#ffffff88');
  edge.addColorStop(1, '#ffffff00');
  g.globalCompositeOperation = 'destination-in';
  fill(edge);
  g.globalCompositeOperation = 'destination-over';
  fill(plaster);
  g.globalCompositeOperation = 'source-over';

  pool(0.44, 0.63, 1.88, 1.27, lit ? '#393734a4' : '#090b13a6');
  pool(-1.03, 0.18, 0.7, 0.43, lit ? '#50483f38' : '#11131d68');

  const corner = g.createLinearGradient(0, 0, 0, 0.68);
  const cornerStops = [
    [0, '86'],
    [0.045, '55'],
    [0.22, '32'],
    [0.56, '11'],
    [1, '00']
  ];
  for (const [t, alpha] of cornerStops) {
    corner.addColorStop(t, `#19181a${alpha}`);
  }
  fill(corner);

  if (lit) {
    pool(lampHome.x, lampHome.y - 0.92, 0.94, 1.03, '#ffd59a77');
    pool(lampHome.x, lampHome.y - 0.36, 0.5, 0.46, '#fff0d9cb');
  } else {
    pool(0.06, 0.49, 1.73, 1.12, '#efbc6621');
  }

  return wall;
}

export function updateRoomFrame({ roomFrame, wallDay, wide, width, height }) {
  const distance = wide.d - roomFrame.z;
  const span = 2 * distance * Math.tan(Math.PI / 12);
  const aspect = width / height;
  const photoAspect = wallDay.width / wallDay.height;
  roomFrame.width = span * Math.max(aspect * 1.085, 0.76 * photoAspect);
  roomFrame.height = Math.min(span * 0.8, roomFrame.width / photoAspect);
  // A portrait crop looks toward the window rather than the bare center.
  const spare = Math.max(0, roomFrame.width - span * aspect * 1.085);
  roomFrame.x = wide.x + (wide.orbit * roomFrame.z) / wide.d + spare * 0.43;
  roomFrame.top =
    wide.y + wide.e + distance * Math.tan(Math.PI / 12 - Math.atan(wide.e / wide.d)) + 0.25;
}
