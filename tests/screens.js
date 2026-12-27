import { launch, inspect } from './browser.js';
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await inspect(page);
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [393, 852],
    [360, 740],
    [820, 1060],
    [1060, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    console.log(
      width,
      await page.evaluate(() =>
        ['#layout', '#toolbar', '#sheet', '#rail .grid', '#transport', '#reader'].map((s) => {
          const el = document.querySelector(s);
          return [el.clientWidth, el.scrollWidth, el.clientHeight, el.scrollHeight];
        }),
      ),
    );
    await page.screenshot({ path: 'qa-output/' + width + '.png' });
  }
} finally {
  await browser.close();
}
