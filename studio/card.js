// Nametag front and back artwork painting and QR code preparation.

import { CARD, drawAccent, drawText, roundedRect } from './config.js?v=84';

export function prepareLinkedInQR(qr, href) {
  if (!qr) return null;
  try {
    const code = qr(0, 'M');
    code.addData(href);
    code.make();
    return code;
  } catch {
    // The printed LinkedIn link remains usable without a QR code.
    return null;
  }
}

// Personal Z mark, from a 841 x 814 artboard that starts at (212, 237).
const MARK_FOLD = 'M232 486Q272 440 345 434L778 438L685 488H232Z';
const MARK_BODY =
  'M232 486L312 318Q342 258 420 257H910Q972 258 978 298Q976 330 935 356L778 438L345 434Q272 440 232 486ZM268 1000Q300 990 340 956L430 886Q500 862 570 813H919L751 1031H322Q276 1031 268 1000ZM936 815L1033 813L942 984Q915 1031 850 1031H772ZM978 298Q988 318 986 355V470Q984 505 945 546L570 815Q500 862 430 886L340 956Q298 992 268 1000Q247 975 249 930V884Q251 842 288 800Q303 784 330 766L935 356Q976 330 978 298Z';

function printMark(g, color, x, y, width) {
  g.save();
  g.translate(x, y);
  g.scale(width / 841, width / 841);
  g.translate(-212, -237);
  g.fillStyle = color;
  g.fill(new Path2D(MARK_BODY));
  g.globalAlpha = 0.55;
  g.fill(new Path2D(MARK_FOLD));
  g.restore();
}

function printClasp(g, palette) {
  const x = CARD.widthPx / 2;
  const shade = g.createRadialGradient(x - 5, 20, 9, x - 8, 26, 74);
  shade.addColorStop(0, 'rgba(8,9,10,.52)');
  shade.addColorStop(1, 'rgba(8,9,10,0)');
  g.fillStyle = shade;
  g.fillRect(0, 0, CARD.widthPx, 104);

  g.fillStyle = '#141719';
  roundedRect(g, x - 56, 26, 112, 18, 9);
  g.fill();

  printMark(g, palette.ink, 44, 46, 54);
}

function paintContacts({
  bg,
  palette,
  dark,
  cardScale,
  linkedInQR,
  mail,
  linkedIn,
  backRegions,
  tr
}) {
  const W = CARD.widthPx;
  bg.save();
  drawAccent(bg, W, 494, palette);

  const rings = bg.createLinearGradient(0, 96, 0, 434);
  rings.addColorStop(0, 'transparent');
  rings.addColorStop(0.5, dark ? '#80561550' : '#ffffff58');
  rings.addColorStop(1, 'transparent');
  bg.lineWidth = 1.6;
  bg.strokeStyle = rings;
  for (let radius = 231; radius <= 321; radius += 18) {
    bg.beginPath();
    bg.arc(W / 2, 248, radius, 0, Math.PI * 2);
    bg.stroke();
  }

  printClasp(bg, palette);
  bg.textAlign = 'right';
  drawText(bg, '2026', W - 48, 59, 24, 700, palette.ink);
  bg.textAlign = 'left';
  const ink = palette.ink;
  drawText(bg, tr('Di lapangan', 'In the field'), 44, 164, 46, 780, ink);
  drawText(bg, 'Samarinda, ID', 47, 207, 28, 550, ink);
  bg.fillStyle = ink;
  bg.globalAlpha = 0.4;
  bg.fillRect(48, 264, W - 96, 2);
  bg.fillRect(296, 296, 2, 156);
  bg.globalAlpha = 1;
  drawText(bg, '4', 44, 375, 104, 800, ink);
  drawText(bg, '5', 328, 375, 104, 800, ink);
  drawText(bg, tr('cabang', 'outlets'), 48, 419, 32, 650, ink);
  drawText(bg, tr('pengguna', 'users'), 332, 419, 32, 650, ink);
  drawText(bg, 'ZatiarasPOS', 48, 458, 28, 550, ink);
  drawText(bg, 'Portal Arsip', 332, 458, 28, 550, ink);

  if (linkedInQR) {
    // Keep each module aligned with source pixels, with a four-module quiet zone.
    const n = linkedInQR.getModuleCount();
    const unit = Math.floor((156 * cardScale) / (n + 8)) / cardScale;
    const x = Math.round((474 - (n * unit) / 2) * cardScale) / cardScale;
    const y = Math.round((154 - (n * unit) / 2) * cardScale) / cardScale;
    bg.fillStyle = '#ffffff';
    roundedRect(bg, 396, 76, 156, 156, 12);
    bg.fill();
    bg.fillStyle = '#101923';
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        if (linkedInQR.isDark(row, col)) {
          bg.fillRect(x + col * unit, y + row * unit, unit, unit);
        }
      }
    }
  } else {
    drawText(bg, 'in', 430, 195, 96, 800, palette.ink);
  }

  drawText(
    bg,
    tr('Remote atau di Samarinda', 'Remote or in Samarinda'),
    48,
    556,
    32,
    650,
    '#243048'
  );
  for (const { link, y0, y1 } of backRegions) {
    if (y0 < 494) continue;
    const mid = (y0 + y1) / 2;
    bg.fillStyle = '#d2d6da';
    bg.fillRect(48, y0, W - 96, 2);

    bg.save();
    bg.translate(48, mid);
    bg.strokeStyle = dark ? '#252e40' : palette.shade;
    bg.lineWidth = 3.4;
    bg.lineCap = 'round';
    bg.lineJoin = 'round';
    if (link === mail) {
      roundedRect(bg, 0, -13, 36, 26, 5);
      bg.stroke();
      bg.beginPath();
      bg.moveTo(2, -10);
      bg.lineTo(18, 2);
      bg.lineTo(34, -10);
      bg.stroke();
    } else if (link === linkedIn) {
      drawText(bg, 'in', 0, 14, 40, 800, bg.strokeStyle);
    } else {
      bg.stroke(new Path2D('M9 -10 L0 0 L9 10 M27 -10 L36 0 L27 10 M22 -15 L14 15'));
    }
    bg.stroke(new Path2D('M481 10 L501 -10 M483 -10 H501 V8'));
    bg.restore();

    drawText(bg, link.textContent.trim(), 100, mid + 10, 29, 650, '#1e2838');
  }
  bg.restore();
}

function paintFront({ fg, palette, dark, portrait }) {
  const W = CARD.widthPx;
  const H = CARD.heightPx;
  const bandHeight = 494;

  drawAccent(fg, W, bandHeight, palette);
  fg.save();
  fg.beginPath();
  fg.rect(0, 0, W, bandHeight);
  fg.clip();

  const glow = fg.createRadialGradient(352, 440, 44, 352, 440, 510);
  glow.addColorStop(0, dark ? '#fff3bd' : '#b4d6f9');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  fg.fillStyle = glow;
  fg.fillRect(0, 0, W, bandHeight);

  fg.strokeStyle = dark ? '#70490830' : '#ffffff40';
  fg.lineWidth = 1.5;
  for (const radius of [292, 310, 328]) {
    fg.beginPath();
    fg.arc(302, 478, radius, Math.PI, Math.PI * 2);
    fg.stroke();
  }

  if (portrait) {
    fg.imageSmoothingQuality = 'high';
    fg.drawImage(portrait, -24, 74, 630, (630 * portrait.height) / portrait.width);
  } else {
    printMark(fg, palette.ink, W / 2 - 110, 190, 220);
  }
  fg.restore();

  printClasp(fg, palette);
  fg.textBaseline = 'alphabetic';
  fg.save();
  fg.letterSpacing = '-1.7px';
  fg.wordSpacing = '5px';
  drawText(fg, 'Zul Ilmi Ihsan', 44, bandHeight + 84, 78, 780, '#151b25');
  fg.letterSpacing = '-.5px';
  fg.wordSpacing = '1px';
  drawText(fg, 'Product Engineer', 48, bandHeight + 139, 35, 650, '#273447');
  drawText(fg, 'Forward Deployed Engineer', 48, bandHeight + 182, 35, 550, '#364052');
  fg.restore();

  fg.fillStyle = '#d2d6da';
  fg.fillRect(48, H - 179, W - 96, 2);

  let seed = 7;
  const nextRand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  fg.fillStyle = '#17191d';
  for (let x = 48; x < W - 48; ) {
    const barW = 2 + Math.floor(nextRand() * 3) * 3;
    if (x + barW > W - 48) break;
    fg.fillRect(x, H - 140, barW, 64);
    x += barW + 2 + Math.floor(nextRand() * 3) * 2;
  }

  drawText(fg, 'Samarinda, ID', 48, H - 34, 24, 600, '#344052');
}

export function paintCardFaces({
  fg,
  bg,
  palette,
  dark,
  cardScale,
  portrait,
  linkedInQR,
  mail,
  linkedIn,
  backRegions,
  tr,
  software,
  lite,
  backOnly = false
}) {
  const W = CARD.widthPx;
  const H = CARD.heightPx;
  const faces = backOnly ? [bg] : [fg, bg];
  for (const g of faces) {
    g.setTransform(cardScale, 0, 0, cardScale, 0, 0);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, H);
  }

  if (!backOnly) paintFront({ fg, palette, dark, portrait });
  paintContacts({
    bg,
    palette,
    dark,
    cardScale,
    linkedInQR,
    mail,
    linkedIn,
    backRegions,
    tr
  });

  // Soft specular falloff along the edges of the laminated print.
  for (const g of faces) {
    const film = g.createLinearGradient(0, 0, W, H * 0.42);
    film.addColorStop(0, 'rgba(35,28,20,.12)');
    film.addColorStop(0.55, 'rgba(35,28,20,.025)');
    film.addColorStop(0.87, 'rgba(255,250,230,.1)');
    film.addColorStop(1, 'rgba(255,250,230,0)');
    g.fillStyle = film;
    g.fillRect(0, 0, W, H);
    g.lineWidth = 1.3;
    g.strokeStyle = 'rgba(250,248,235,.4)';
    roundedRect(g, 2, 2, W - 4, H - 4, 36);
    g.stroke();

    if (!lite && software) {
      // Cache the rounded silhouette with the artwork, including its printed edge.
      g.save();
      if (dark) {
        g.fillStyle = 'rgba(25,23,22,.27)';
        g.fillRect(0, 0, W, H);
      }
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = '#fff';
      roundedRect(g, 0, 0, W, H, 38);
      g.fill();
      g.restore();
    }
  }
}
