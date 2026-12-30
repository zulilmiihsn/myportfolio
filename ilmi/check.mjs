// Browser smoke test against the running portfolio, using iLmi's Playwright dependency.
import assert from 'node:assert/strict';
import { BASE_URL, loadPlaywright } from './cli.mjs';

const { chromium } = loadPlaywright('check.mjs');
// Name modes after the iLmi path to run only those, for example in parallel processes.
const modes =
  process.argv.length > 3 ? process.argv.slice(3) : ['desktop', 'phone', 'canvas', 'missing'];
// The 3D scene can miss its timeout with software rendering.
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXE,
  headless: true,
  args: ['--enable-gpu']
});
try {
  for (const mode of modes) {
    const phone = mode === 'phone';
    const page = await browser.newPage({
      viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 768 },
      hasTouch: phone,
      isMobile: phone,
      colorScheme: 'light',
      reducedMotion: 'reduce'
    });
    page.setDefaultTimeout(15000);
    const errors = [],
      requests = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (r) => requests.push(new URL(r.url()).pathname));
    if (mode === 'canvas')
      await page.addInitScript(() => {
        window.Worker = undefined;
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type === 'webgl2' ? null : get.call(this, type, ...args);
        };
      });
    if (mode === 'missing') await page.route('**/ilmi/desktop.js*', (r) => r.abort());
    await page.goto(BASE_URL + '/?desk=18');
    // The worker can hand off to the main renderer after 20 seconds on a cold start.
    await page.locator('html.gl').waitFor({ timeout: 35000 });
    if (mode === 'canvas')
      assert.equal(await page.locator('html').getAttribute('data-renderer'), 'canvas');
    const monitorRequests = () => requests.filter((path) => path.startsWith('/ilmi/'));
    assert.deepEqual(monitorRequests(), ['/ilmi/desk-light-id.webp']);
    await page.keyboard.press('PageDown');
    await page.locator('html[data-view="1"]').waitFor();
    const monitor = page.frameLocator('#monitor-os');
    const shared = await page.evaluate(() => typeof Element.prototype.moveBefore === 'function');
    if (mode !== 'missing') {
      await monitor.locator('.bio').waitFor();
      if (phone) {
        // Phones auto-open the fullscreen desktop on entering the monitor
        // stage; the embedded desktop no longer drives the interactions.
        await page.locator('#showcase[open]').waitFor({ state: 'attached', timeout: 15000 });
      } else {
        const click = (locator) => locator.click();
        await click(monitor.locator('.shortcuts button').first());
        await click(monitor.locator('.file').nth(1));
        await monitor.locator('.project h2').filter({ hasText: 'Portal Arsip' }).waitFor();
        assert.equal(await page.locator('#showcase[open]').count(), 0);
        // Arrow keys stay in the gallery, with focus in its window or on the page.
        await click(monitor.locator('[data-app-id="photos"]'));
        const photos = monitor.locator('.fixed').filter({ has: monitor.locator('.photos-app') });
        await photos.locator('.files button').first().waitFor();
        await page.keyboard.press('ArrowRight');
        await photos.locator('.files button:focus').waitFor();
        await page.keyboard.press('Enter');
        await photos.getByText('1 / 2').waitFor();
        await page.evaluate(() => document.activeElement.blur());
        await page.keyboard.press('ArrowRight');
        await photos.getByText('2 / 2').waitFor();
        assert.equal(await page.locator('#monitor-os').getAttribute('data-app'), 'photos');
        await click(photos.locator('.toolbar button').first());
        await click(monitor.locator('[data-app-id="about"]'));
        await click(monitor.locator('.launch'));
      }
    } else await page.locator('#expand').click();
    if (mode !== 'missing') {
      const frame = page.frameLocator('#showcase iframe');
      await frame.locator(phone ? '.phone .bio' : '.desktop .bio').waitFor();
      assert.equal(await frame.locator('.bio h1').innerText(), 'Zul Ilmi Ihsan');
      await frame.locator('.bio .primary').click();
      await frame.locator('.project').waitFor();
      assert.equal(
        await frame.locator('.file-picker option').count(),
        await page.locator('#projects details').count()
      );
      assert.equal(await frame.locator('.project-art img').isVisible(), true);
      if (phone) await frame.locator('.file-picker').selectOption({ label: 'iLmi OS' });
      else await frame.locator('.file').filter({ hasText: 'iLmi OS' }).click();
      await frame.locator('.project h2').filter({ hasText: 'iLmi OS' }).waitFor();
      await frame.locator('.file-links button').filter({ hasText: 'Kode sumber' }).click();
      await frame.locator('.web-body a[href*="github.com/zulilmiihsn/ilmi-os"]').waitFor();
      await frame.getByRole('button', { name: 'Buka di Finder' }).click();
      await frame.getByRole('button', { name: 'Spotlight' }).click();
      await frame.locator('.spot input').fill('BPS');
      await frame.locator('.spot input').press('Enter');
      await frame.locator('.project h2').filter({ hasText: 'OCR' }).waitFor();
      if (!phone) {
        await frame.locator('.file-links button').filter({ hasText: 'Malang' }).click();
        await frame.locator('.atlas button').filter({ hasText: 'Berau' }).click();
        await frame.locator('.places .jump').click();
        await frame.locator('.project h2').filter({ hasText: 'Beli Motor SAH' }).waitFor();
        await frame.locator('[data-app-id="contacts"]').click();
        await frame.locator('.card-actions button').first().click();
        await frame.locator('.compose input').fill('Halo & salam');
        assert.match(
          await frame.locator('.toolbar a[href^="mailto:"]').getAttribute('href'),
          /Halo%20%26%20salam/
        );
        await frame.locator('[data-app-id="notes"]').click();
        await frame.locator('.notes-app .side button').nth(1).click();
        await frame.locator('.field-notes h1').filter({ hasText: 'Tentang iLmi' }).waitFor();
        await frame.locator('[data-app-id="settings"]').click();
        await frame.locator('.prefs .side button').filter({ hasText: 'Bahasa' }).click();
        await frame.locator('.group [aria-pressed="true"]').getByText('Indonesia').waitFor();
        await frame.locator('[data-app-id="photos"]').click();
        assert.equal(await frame.locator('.photos-app .files button').count(), 2);
        await frame.getByRole('button', { name: 'Spotlight' }).click();
        await frame.locator('.spot input').fill('Laris Banar: Maskot');
        await frame.locator('.spot input').press('Enter');
        const design = frame.locator('.fixed').filter({ has: frame.locator('.design-app') });
        await design.getByText('2 / 3').waitFor();
        await design.getByRole('button', { name: 'Sebelumnya' }).click();
        await design.getByText('1 / 3').waitFor();
        await page.keyboard.press('ArrowLeft');
        await design.getByText('3 / 3').waitFor();
        await design.locator('.toolbar button').first().click();
        assert.equal(await design.locator('.files button').count(), 3);
        await design.locator('.toolbar button').first().click();
        assert.equal(await design.locator('.files .folder').count(), 4);
        await frame.locator('[data-app-id="preview"]').click();
        assert.equal(
          await frame.locator('.design-download').getAttribute('href'),
          '../assets/portofolio-desain.pdf'
        );
        const download = page.waitForEvent('download');
        await frame.locator('.download').click();
        assert.equal((await download).suggestedFilename(), 'Zul-Ilmi-Ihsan-ID.pdf');
      }
      // Spotlight: Enter on Close closes without opening a result, Escape closes too.
      const spot = frame.locator('.spot');
      const spotlight = frame.getByRole('button', { name: 'Spotlight' });
      await spotlight.click();
      const windows = await frame.locator('.window-content').count();
      await spot.getByRole('button', { name: 'Tutup' }).press('Enter');
      await spot.waitFor({ state: 'detached' });
      assert.equal(await frame.locator('.window-content').count(), windows);
      await spotlight.click();
      await spot.locator('input').press('Escape');
      await spot.waitFor({ state: 'detached' });
      if (!phone) {
        await frame.locator('[data-app-id="terminal"]').click();
        await frame.locator('.terminal-app input').fill('whoami');
        await frame.locator('.terminal-app input').press('Enter');
        await frame.locator('.terminal-app pre').filter({ hasText: 'Samarinda' }).waitFor();
        await frame.locator('[data-app-id="photos"]').click();
        const photos = frame.locator('.photos-app');
        if (!(await photos.locator('.photo').count()))
          await photos.locator('.files button').first().click();
        await photos.locator('.photo').click();
        assert.equal(await photos.locator('.photo').getAttribute('aria-pressed'), 'true');
        // Language and dark mode come from the host page.
        await page.evaluate(() => {
          document.getElementById('language').click();
          document.getElementById('theme').click();
        });
        await frame.locator('html[lang="en"].dark').waitFor();
        await frame.locator('[data-app-id="terminal"][aria-label="Terminal"]').waitFor();
        await frame.locator('[data-app-id="about"][aria-label="About Me"]').waitFor();
        await page.evaluate(() => {
          document.getElementById('language').click();
          document.getElementById('theme').click();
        });
        await frame.locator('html[lang="id"]:not(.dark)').waitFor();
        // The desk assertions below expect Preview to be the active window.
        await frame.locator('[data-app-id="preview"]').click();
      }
      await frame.locator('.bar button').filter({ hasText: 'Slide' }).click();
    }
    await page.waitForFunction(() => document.querySelector('#showcase output').value === '1 / 6');
    await page.locator('#showcase .next').click();
    await page.waitForFunction(() => document.querySelector('#showcase output').value === '2 / 6');
    if (mode === 'missing') await page.locator('#showcase .close').click();
    else {
      await page.locator('#showcase .os-home').click();
      await page.frameLocator('#showcase iframe').locator('.exit').click();
    }
    await page.locator('#showcase[open]').waitFor({ state: 'detached' });
    await page.locator('#showcase iframe').waitFor({ state: 'detached' });
    assert.equal(await page.locator('html').getAttribute('data-view'), '1');
    if (mode === 'canvas' || mode === 'desktop') {
      // Returning from slide 2 must restore the desktop, not leave the slide on the desk.
      if (shared) {
        // The Preview window opened in full screen stays active on return to the desk.
        await page.locator('#workspace #monitor-os[data-app="preview"]').waitFor();
        assert.equal(monitorRequests().filter((path) => path === '/ilmi/desktop.js').length, 1);
      }
      await monitor.locator('[data-app-id="about"]').click();
      await page.locator('#monitor-os[data-app="about"]').waitFor();
      await page.locator('#expand').click();
      const frame = page.frameLocator('#showcase iframe');
      await frame.locator('.desktop .bio').waitFor();
      await frame.locator('.exit').click();
      await page.locator('#showcase iframe').waitFor({ state: 'detached' });
      await page.mouse.move(682, 330);
      await page.mouse.wheel(0, 130);
      await page.locator('#monitor-os[data-app="finder"][data-project="0"]').waitFor();
      assert.equal(await page.evaluate(() => window.scrollY), 0);
      assert.equal(await page.locator('#showcase[open]').count(), 0);
      await page.locator('#expand').click();
      await frame.locator('.project h2').filter({ hasText: 'ZatiarasPOS' }).waitFor();
      await frame.locator('.exit').click();
      await page.locator('#showcase iframe').waitFor({ state: 'detached' });
      await page.keyboard.press('ArrowLeft');
      await page.locator('#monitor-os[data-app="about"]').waitFor();
    }
    await page.keyboard.press('PageDown');
    await page.locator('html[data-view="2"]').waitFor();
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => localStorage.getItem('ilmi:windows:v1')), null);
    console.log('PASS', mode);
    await page.close();
  }
} finally {
  await browser.close();
}
