// Local benchmark. Instrument the response in memory, never the shipped render loop.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const { chromium } = createRequire(join(resolve(process.argv[2]), 'package.json'))(
  '@playwright/test'
);
for (const mode of ['worker', 'canvas']) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_EXE,
    args: mode === 'canvas' ? ['--disable-gpu', '--disable-webgl'] : []
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 919 },
      colorScheme: 'light'
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/studio.js*', async (route) => {
      const response = await route.fetch();
      const source = await response.text();
      const body = source.replace(
        'if(animating)requestFrame();',
        "send('timing',[now,animating,cv.width,cv.height]);if(animating)requestFrame();"
      );
      assert.notEqual(source, body);
      await route.fulfill({ response, body });
    });
    await page.route('**/portfolio.js*', async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        "case 'controls':",
        "case 'timing':window.samples.push(data);break;case 'controls':"
      );
      await route.fulfill({ response, body });
    });
    await page.addInitScript((software) => {
      window.samples = [];
      if (!software) return;
      window.Worker = undefined;
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : get.call(this, type, ...args);
      };
    }, mode === 'canvas');
    await page.goto('http://localhost:8765/?desk=28');
    const settle = () => page.waitForFunction(() => samples.length && !samples.at(-1)[1]);
    await settle();
    assert.equal(await page.locator('html').getAttribute('data-renderer'), mode);
    const native = await page.evaluate(() => samples.at(-1).slice(2));
    console.log(mode, native, 'FPS / 95th percentile ms / longest gap ms');
    for (const key of [
      'f',
      'f',
      'PageDown',
      'PageDown',
      'mouse',
      'lamp',
      'language',
      'lamp',
      'language',
      'PageUp'
    ]) {
      await page.waitForTimeout(400);
      await page.evaluate(() => (samples.length = 0));
      if (key === 'mouse') {
        await page.evaluate(
          () =>
            new Promise((resolve) => {
              let n = 0;
              function move(t) {
                document.querySelector('#gl').dispatchEvent(
                  new PointerEvent('pointermove', {
                    clientX: innerWidth * (0.5 + 0.4 * Math.sin(t * 0.005)),
                    clientY: innerHeight * (0.5 + 0.28 * Math.cos(t * 0.007)),
                    isPrimary: true,
                    pointerType: 'mouse',
                    bubbles: true
                  })
                );
                if (++n === 50) resolve();
                else requestAnimationFrame(move);
              }
              requestAnimationFrame(move);
            })
        );
      } else if (key === 'lamp' || key === 'language') {
        await page.evaluate((id) => document.getElementById(id).click(), key);
      } else await page.keyboard.press(key);
      await settle();
      const frames = await page.evaluate(() => samples);
      assert.deepEqual(frames.at(-1).slice(2), native);
      const gaps = frames
        .slice(1)
        .map(([time], i) => time - frames[i][0])
        .sort((a, b) => a - b);
      assert(gaps.length > 0);
      console.log(
        key,
        Math.round((1000 * gaps.length) / (frames.at(-1)[0] - frames[0][0])),
        Math.round(gaps[Math.ceil(0.95 * gaps.length) - 1]),
        Math.round(gaps.at(-1)),
        'min width',
        Math.min(...frames.map((f) => f[2]))
      );
      if (key === 'PageDown' && (await page.locator('html').getAttribute('data-view')) === '1') {
        const frame = page.frameLocator('#monitor-os');
        await page.locator('#monitor-os[data-ready]').waitFor();
        await frame.locator('[data-app-id="finder"]').click();
        await page.locator('#monitor-os[data-live][data-app="finder"]').waitFor();
      }
      if (mode === 'canvas' && key === 'lamp')
        await page.locator('canvas.monitor-detail').waitFor();
    }
    await page.waitForTimeout(400);
    await page.evaluate(() => (samples.length = 0));
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => samples.length), 0, 'Resting desk must not repaint');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
