import { launch, inspect } from './browser.js';
import assert from 'node:assert/strict';
const browser = await launch();
try {
  const p = await browser.newPage({ acceptDownloads: true });
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.setDefaultTimeout(5000);
  const click = (a) =>
    p
      .locator('[data-action="' + a + '"]:visible')
      .first()
      .click();
  await p.goto('http://127.0.0.1:4178/');
  await p.waitForSelector('#sheet .chord');
  await click('new');
  await p.fill('#title', 'Перенос');
  await p.fill('#artist', 'Проверка');
  await p.fill('#body', '[Am]До первого [G]аккорда');
  await p.click('#editForm button[type=submit]');
  await p.waitForSelector('h1:text-is("Перенос")');
  await click('backup');
  const [dl] = await Promise.all([p.waitForEvent('download'), click('exportAll')]);
  await dl.saveAs('qa-output/move.zip');
  await inspect(p);
  assert.notEqual(await p.locator('h1').textContent(), 'Перенос');
  await click('backup');
  await p.setInputFiles('#restoreFile', 'qa-output/move.zip');
  await p.waitForSelector('h1:text-is("Перенос")');
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await p.context().setOffline(true);
  await p.reload();
  await p.waitForSelector('h1:text-is("Перенос")');
  assert.deepEqual(await p.locator('#sheet .chord').allTextContents(), ['Am', 'G']);
  assert.deepEqual(errors, []);
  console.log('PASS 4178 → ZIP → 4180 → offline');
} finally {
  await browser.close();
}
