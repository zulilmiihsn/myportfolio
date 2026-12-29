// Renders the stills shown while the 3D scene starts. Run after export.mjs with the site served locally.

import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BASE_URL, loadPlaywright, toWebp } from './cli.mjs';

const { chromium } = loadPlaywright('opening.mjs');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXE,
  args: ['--enable-gpu']
});
try {
  for (const [shape, width, height] of [
    ['wide', 1920, 900],
    ['tall', 800, 2000]
  ]) {
    const p = await browser.newPage({
      viewport: { width, height },
      colorScheme: 'light',
      reducedMotion: 'reduce'
    });
    // Midday light sits between the morning and evening tints of the live scene.
    await p.clock.setFixedTime(new Date(2026, 0, 1, 11));
    await p.goto(BASE_URL + '/');
    await p.waitForSelector('html.gl', { timeout: 60000 });
    for (const lang of ['id', 'en']) {
      if (lang === 'en') await p.evaluate(() => document.getElementById('language').click());
      for (const theme of ['light', 'dark']) {
        await p.evaluate((theme) => {
          if (document.documentElement.dataset.theme !== theme)
            document.getElementById('theme').click();
        }, theme);
        // The badge, monitor and lamp each finish their own theme change.
        await p.waitForTimeout(4000);
        const style = await p.addStyleTag({
          content:
            'body *{visibility:hidden!important}#gl{visibility:visible!important}html{scrollbar-width:none}'
        });
        const png = await p.screenshot();
        await style.evaluate((el) => el.remove());
        const webp = await toWebp(p, png, 0.86);
        const file = `start-${shape}-${theme}-${lang}.webp`;
        await writeFile(join(import.meta.dir, '../assets', file), webp);
        console.log(file, Math.round(webp.length / 1024) + ' KB');
      }
    }
    await p.close();
  }
} finally {
  await browser.close();
}
