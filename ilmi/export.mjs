// Run after build.mjs with the portfolio served locally. Only uses public portfolio content.

import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const fromOS = createRequire(join(resolve(process.argv[2]), 'package.json'));
const { chromium } = fromOS('@playwright/test');
// The 3D scene starts far sooner on the GPU than with software rendering.
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_EXE,
  args: ['--enable-gpu']
});
try {
  const p = await browser.newPage({
    viewport: { width: 1600, height: 933 },
    colorScheme: 'light',
    reducedMotion: 'reduce'
  });
  await p.goto('http://localhost:8765/');
  await p.waitForSelector('html.gl', { timeout: 60000 });
  await p.keyboard.press('PageDown');
  const os = p.frameLocator('#monitor-os');
  await os.locator('.bio').waitFor();
  const frame = await (await p.locator('#monitor-os').elementHandle()).contentFrame();
  // The desk is a static preview. Keep its menu out from under the strap and fullscreen control.
  await p.addStyleTag({
    content:
      'html{scrollbar-gutter:auto;overflow:hidden}#monitor-os{transform:none!important;clip-path:none!important;opacity:1!important;z-index:100!important}'
  });
  await frame.waitForFunction(() => innerWidth === 1600 && innerHeight === 933);
  const previews = new Bun.CryptoHasher('sha256');
  async function capture(file, element) {
    const png = await element.screenshot({ animations: 'disabled' });
    const webp = await p.evaluate(async (encoded) => {
      const bmp = new Image();
      bmp.src = 'data:image/png;base64,' + encoded;
      await bmp.decode();
      const cv = document.createElement('canvas');
      cv.width = bmp.width;
      cv.height = bmp.height;
      cv.getContext('2d').drawImage(bmp, 0, 0);
      return cv.toDataURL('image/webp', 0.92).split(',')[1];
    }, png.toString('base64'));
    const bytes = Buffer.from(webp, 'base64');
    previews.update(bytes);
    await writeFile(join(import.meta.dir, file), bytes);
  }
  for (const lang of ['id', 'en']) {
    if (lang === 'en') await p.evaluate(() => document.getElementById('language').click());
    await frame.waitForFunction((lang) => document.documentElement.lang === lang, lang);
    for (const theme of ['light', 'dark']) {
      await os.locator('[data-app-id="about"]').click();
      await p.mouse.move(1, 1);
      await p.evaluate((theme) => {
        if (document.documentElement.dataset.theme !== theme)
          document.getElementById('theme').click();
      }, theme);
      await frame.waitForFunction(
        (theme) => document.documentElement.classList.contains('dark') === (theme === 'dark'),
        theme
      );
      await frame.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((i) => i.decode()));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      const key = theme + '-' + lang;
      await capture('desk-' + key + '.webp', frame.locator('.shell'));
      // Only the Finder window changes when scrolling on the desk monitor.
      await os.locator('[data-app-id="finder"]').click();
      const finder = frame
        .locator('.shell>div.fixed')
        .filter({ has: frame.locator('.finder-app') });
      const items = finder.locator('.file');
      await finder.waitFor();
      const count = await items.count();
      for (let i = 0; i < count; i++) {
        await items.nth(i).click();
        await p.mouse.move(1, 1);
        await finder
          .locator('.project h2')
          .filter({ hasText: await items.nth(i).textContent() })
          .waitFor();
        if (await finder.locator('.project').evaluate((el) => el.scrollHeight > el.clientHeight))
          throw Error('Finder text overflow');
        await finder.locator('.project-art img').evaluate((img) => img.decode());
        if (Number(await items.nth(i).getAttribute('data-entry')) !== i)
          throw Error('Finder order differs from portfolio');
        await capture('finder-' + key + '-' + i + '.webp', finder);
      }
      await finder.getByLabel('Close', { exact: true }).click();
      await finder.waitFor({ state: 'detached' });
      console.log(key, count, 'projects');
    }
    if (process.argv.includes('--previews-only')) continue;
    await os.locator('[data-app-id="preview"]').click();
    const paper = await os.locator('.paper').evaluate((el) => el.outerHTML);
    const sheet = await browser.newPage();
    const base = new URL('/ilmi/', p.url());
    await sheet.setContent(
      '<!doctype html><html lang="' +
        lang +
        '"><head><base href="' +
        base +
        '"><meta charset="utf-8"><title>Zul Ilmi Ihsan · CV</title><link rel="stylesheet" href="shell.css"><link rel="stylesheet" href="portfolio.css"></head><body>' +
        paper +
        '</body></html>'
    );
    await sheet.emulateMedia({ media: 'print' });
    await sheet.evaluate(() => document.fonts.ready);
    await sheet.pdf({
      path: join(import.meta.dir, 'Zul-Ilmi-Ihsan-' + lang.toUpperCase() + '.pdf'),
      format: 'A4',
      preferCSSPageSize: true,
      printBackground: true
    });
    await sheet.close();
    await os.locator('.window-header').last().getByLabel('Close', { exact: true }).click();
    await os.locator('.paper').waitFor({ state: 'detached' });
  }
  // Publish the new cache key only after all monitor images have been written.
  const index = join(import.meta.dir, '../index.html');
  const html = await readFile(index, 'utf8');
  const marker = /data-preview-rev="[a-f0-9]+"/;
  if (!marker.test(html)) throw Error('Missing monitor preview revision in index.html');
  const revision = previews.digest('hex').slice(0, 16);
  await writeFile(index, html.replace(marker, 'data-preview-rev="' + revision + '"'));
  console.log('Monitor previews', revision);
} finally {
  await browser.close();
}
