// Fullscreen six-slide portfolio presentation canvas renderer.

import { drawAccent, drawText, fitImage, SCREEN } from './config.js?v=81';

export function renderPresentationSlide({
  canvas,
  index,
  palette,
  portrait,
  prints,
  contacts,
  english,
  tr,
  screenLinks
}) {
  const [mail, linkedIn, github] = contacts;
  const [menuImg, bannerImg, standImg] = prints;
  const g = canvas.getContext('2d');
  const W = SCREEN.width;
  const H = SCREEN.height;
  const total = SCREEN.slideCount;
  const leftMargin = 300;

  g.setTransform(g.canvas.width / W, 0, 0, g.canvas.height / H, 0, 0);
  g.imageSmoothingQuality = 'high';
  g.textBaseline = 'alphabetic';

  const drawFooter = (color) => {
    g.fillStyle = color;
    drawText(g, `${index + 1} / ${total}`, W - 150, H - 56, 30, 600);
  };

  if (index === 0) {
    drawAccent(g, W, H, palette);
    g.fillStyle = palette.ink;
    const left = portrait ? 112 : leftMargin;
    if (portrait) {
      const ph = (662 * portrait.height) / portrait.width;
      g.drawImage(portrait, 930, H - ph, 662, ph);
    }
    drawText(g, tr('Portofolio 2026', 'Portfolio 2026'), left, 128, 32, 600);
    drawText(g, tr('Halo, saya Ilmi.', 'Hi, I’m Ilmi.'), left, 430, 111, 750);
    drawText(g, 'Product Engineer &', left, 523, 46, 600);
    drawText(g, 'Forward Deployed Engineer', left, 584, 46, 600);
    drawText(
      g,
      tr('Saya juga mengambil proyek desain grafis.', 'I also take on graphic design projects.'),
      left,
      670,
      34,
      500
    );
    if (portrait) drawText(g, `${index + 1} / ${total}`, left, H - 56, 30, 600);
    else drawFooter(palette.ink);
    return;
  }

  if (index === 1) {
    g.fillStyle = palette.soft;
    g.fillRect(0, 0, W, H);
    g.fillStyle = palette.c;
    drawText(g, tr('Aplikasi, 2025', 'App, 2025'), leftMargin, 150, 34, 600);
    g.fillStyle = palette.fg;
    drawText(g, 'ZatiarasPOS', leftMargin, 300, 130, 800);
    const description = english
      ? [
          'I built a web and Android point-of-sale app',
          'for my family’s business, Zatiaras Juice.',
          'It tracks sales, expenses and financial reports.'
        ]
      : [
          'Aplikasi kasir web dan Android untuk Zatiaras',
          'Juice, usaha jus keluarga saya: transaksi,',
          'pengeluaran, dan laporan keuangan.'
        ];
    description.forEach((line, i) => {
      drawText(g, line, leftMargin, 400 + i * 60, 42, 500);
    });
    g.fillStyle = palette.fg2;
    drawText(g, 'SvelteKit   Supabase   IndexedDB   Kotlin', leftMargin, 650, 34, 500);
    drawFooter(palette.fg);
    return;
  }

  if (index === 2) {
    g.fillStyle = palette.soft;
    g.fillRect(0, 0, W, H);
    if (menuImg) fitImage(g, menuImg, leftMargin - 40, 70, W - leftMargin - 30, H - 200);
    g.fillStyle = palette.fg;
    drawText(
      g,
      tr(
        'Menu Zatiaras Juice, outlet Samarinda, 50 x 34 cm',
        'Zatiaras Juice menu, Samarinda store, 50 × 34 cm'
      ),
      leftMargin - 40,
      H - 56,
      30,
      500
    );
    drawFooter(palette.c);
    return;
  }

  if (index === 3) {
    g.fillStyle = palette.soft;
    g.fillRect(0, 0, W, H);
    let y = 70;
    if (bannerImg) {
      const rect = fitImage(g, bannerImg, leftMargin - 40, y, W - leftMargin - 30, 260);
      y = rect.y + rect.h + 24;
    }
    if (standImg) {
      fitImage(g, standImg, leftMargin - 40, y, (W - leftMargin - 30) * 0.62, H - y - 130);
    }
    g.fillStyle = palette.fg;
    drawText(
      g,
      tr(
        'Spanduk Corner 300 x 80 cm, banner jus alpukat 250 x 150 cm',
        'Corner sign 300 × 80 cm, avocado banner 250 × 150 cm'
      ),
      leftMargin - 40,
      H - 56,
      30,
      500
    );
    drawFooter(palette.c);
    return;
  }

  if (index === 4) {
    g.fillStyle = palette.soft;
    g.fillRect(0, 0, W, H);
    g.fillStyle = palette.fg;
    drawText(g, tr('Proyek lain', 'Other projects'), leftMargin, 170, 84, 800);
    const rows = english
      ? [
          ['Portal Arsip Pintar', '2026', 'LAN RI East Kalimantan. Apps Script, Sheets, Drive'],
          ['Beli Motor SAH', '2026', 'Logo, feed and website. Next.js, Supabase'],
          ['Facebook Marketplace automation', '2026', 'Client project. Rust, JavaScript'],
          ['Customer support bot', '2026', 'n8n, Twilio API, LLM'],
          ['OCR and Chrome extension', '2025', 'Internship at BPS Kota Malang. Python']
        ]
      : [
          ['Portal Arsip Pintar', '2026', 'LAN RI Kaltim. Apps Script, Sheets, Drive'],
          ['Beli Motor SAH', '2026', 'Logo, feed, dan web. Next.js, Supabase'],
          ['Otomasi Facebook Marketplace', '2026', 'Proyek klien. Rust, JavaScript'],
          ['Bot layanan pelanggan', '2026', 'n8n, Twilio API, LLM'],
          ['Alat OCR dan ekstensi Chrome', '2025', 'Magang BPS Kota Malang. Python']
        ];
    rows.forEach((row, i) => {
      const y = 280 + i * 115;
      g.fillStyle = palette.line;
      g.fillRect(leftMargin, y - 50, W - leftMargin - 120, 2);
      g.fillStyle = palette.fg;
      drawText(g, row[0], leftMargin, y + 4, 44, 600);
      drawText(g, row[1], W - 240, y + 4, 40, 500);
      g.fillStyle = palette.fg2;
      drawText(g, row[2], leftMargin, y + 54, 32, 500);
    });
    drawFooter(palette.fg);
    return;
  }

  drawAccent(g, W, H, palette);
  g.fillStyle = palette.ink;
  drawText(g, tr('Ayo ngobrol.', 'Let’s talk.'), leftMargin, 264, 132, 800);
  for (const [link, y] of [
    [mail, 390],
    [linkedIn, 488],
    [github, 586]
  ]) {
    drawText(g, link.textContent, leftMargin, y, 46, 600);
    const width = g.measureText(link.textContent).width;
    g.fillRect(leftMargin, y + 12, width, 2);
    screenLinks.push({
      link,
      x0: leftMargin - 16,
      x1: leftMargin + width + 16,
      y0: y - 60,
      y1: y + 29
    });
  }
  drawFooter(palette.ink);
}
