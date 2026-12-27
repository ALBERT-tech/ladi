import { launch, inspect } from './browser.js';
import assert from 'node:assert/strict';
const browser = await launch();
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  p.setDefaultTimeout(15500);
  await inspect(p);
  for (const q of ['Yesterday', 'Bohemian Rhapsody', 'I Saw Her Standing There']) {
    await p.click('[data-action=catalog]');
    await p.fill('#catalogQuery', q);
    await p.locator('.catItem').first().click();
    await p.waitForFunction(
      () => document.querySelector('[data-cue]') || document.getElementById('formError')?.textContent,
    );
    await p.waitForFunction(
      (title) =>
        document.querySelector('h1')?.textContent === title ||
        document.getElementById('formError')?.textContent,
      q,
    );
    if (await p.locator('#formError').textContent())
      throw Error(await p.locator('#formError').textContent());
    console.log(q, await p.locator('[data-cue]').count());
    await p.screenshot({ path: 'qa-output/' + q + '.png' });
  }
  await p.context().setOffline(true);
  await p.reload();
  await p.waitForSelector('[data-cue]');
  assert.equal(await p.locator('[data-cue]').count(), 60);
  console.log('PASS offline catalog selection');
} finally {
  await browser.close();
}
