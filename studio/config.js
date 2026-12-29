export const MONITOR = {
  x: 0.16,
  y: 1.06,
  width: 2,
  height: 1.22,
  depth: 0.07,
  displayWidth: 1.92,
  displayHeight: 1.12
};
export const CAMERA = { fov: 30, near: 0.34, far: 36 };
export const KEYBOARD = { width: 1.5, height: 0.068, depth: 0.5, z: 0.86, capY: 0.056 };
export const FINDER_RECT = [300, 147, 1064, 545];
export const ASSET_VERSIONS = { model: 4, room: 65, deskParts: 20 };

// Shared constants, theme palettes, layout geometry metrics, and 2D canvas helpers.

export const FONT_FAMILY = '"Plus Jakarta Sans","Segoe UI",system-ui,sans-serif';

export const PALETTE = {
  light: {
    c: '#2856a7',
    shade: '#1d427d',
    highlight: '#3969b6',
    ink: '#ffffff',
    soft: '#e9eef8',
    fg: '#17191d',
    fg2: '#485553',
    line: 'rgba(23,25,29,.15)'
  },
  dark: {
    c: '#f2ca49',
    shade: '#e8b63e',
    highlight: '#f8d86a',
    ink: '#17191d',
    soft: '#272d2e',
    fg: '#efefed',
    fg2: '#bcc1c0',
    line: 'rgba(255,255,255,.14)'
  }
};

export const CARD = {
  width: 0.26,
  height: 0.385,
  clip: 0.045,
  widthPx: 600,
  heightPx: Math.round((600 * 0.385) / 0.26)
};

export const BARCODE = {
  x0: 40,
  x1: CARD.widthPx - 40,
  y0: CARD.heightPx - 151,
  y1: CARD.heightPx - 62
};

export function isBarcode(x, y) {
  return x >= BARCODE.x0 && x <= BARCODE.x1 && y >= BARCODE.y0 && y <= BARCODE.y1;
}

export function createBackRegions([mail, linkedIn, github]) {
  return [
    { x0: 396, x1: 552, y0: 76, y1: 232, link: linkedIn },
    { x0: 32, x1: 568, y0: 588, y1: 680, link: mail },
    { x0: 32, x1: 568, y0: 680, y1: 772, link: linkedIn },
    { x0: 32, x1: 568, y0: 772, y1: 864, link: github }
  ];
}

export const SCREEN = {
  width: 1600,
  height: Math.round((1600 * MONITOR.displayHeight) / MONITOR.displayWidth),
  slideCount: 6
};

export const SPECIAL_KEYS = {
  Esc: 'Escape',
  '-': 'Minus',
  '=': 'Equal',
  Del: 'Backspace',
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '|': 'Backslash',
  Caps: 'CapsLock',
  ':': 'Semicolon',
  '"': 'Quote',
  ',': 'Comma',
  '.': 'Period',
  '/': 'Slash'
};

export function roundedRect(g, x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) {
    g.roundRect(x, y, w, h, r);
    return;
  }
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function fitImage(g, image, x, y, w, h) {
  const scale = Math.min(w / image.width, h / image.height);
  const dw = image.width * scale;
  const dh = image.height * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  g.drawImage(image, dx, dy, dw, dh);
  return { x: dx, y: dy, w: dw, h: dh };
}

export function drawText(g, text, x, y, size, weight = 500, color) {
  g.font = `${weight} ${size}px ${FONT_FAMILY}`;
  if (color) g.fillStyle = color;
  g.fillText(text, x, y);
}

export function drawAccent(g, w, h, palette) {
  const wash = g.createLinearGradient(0, h, w * 0.85, 0);
  wash.addColorStop(0, palette.shade);
  wash.addColorStop(1, palette.highlight);
  g.fillStyle = wash;
  g.fillRect(0, 0, w, h);
}
