// Shared by the local scripts: command line, site address and PNG to WebP conversion.
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

export const BASE_URL = (process.env.BASE_URL || 'http://localhost:8765').replace(/\/$/, '');

export function loadPlaywright(script) {
  if (!process.argv[2]) {
    console.error('Usage: bun ilmi/' + script + ' <path to the iLmi source tree>');
    process.exit(1);
  }
  return createRequire(join(resolve(process.argv[2]), 'package.json'))('@playwright/test');
}

// Chromium encodes the WebP, so no image dependency is needed.
export async function toWebp(page, png, quality) {
  const data = await page.evaluate(
    async ([encoded, quality]) => {
      const bmp = new Image();
      bmp.src = 'data:image/png;base64,' + encoded;
      await bmp.decode();
      const cv = document.createElement('canvas');
      cv.width = bmp.width;
      cv.height = bmp.height;
      cv.getContext('2d').drawImage(bmp, 0, 0);
      return cv.toDataURL('image/webp', quality).split(',')[1];
    },
    [png.toString('base64'), quality]
  );
  return Buffer.from(data, 'base64');
}
