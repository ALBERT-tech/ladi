import { launch, url } from './browser.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const browser = await launch(),
  errors = [];
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  acceptDownloads: true,
});
const p = await ctx.newPage();
p.on('pageerror', (err) => errors.push(err.message));
p.setDefaultTimeout(7500);
const snap = (n) => p.screenshot({ path: 'qa-output/read-' + n + '.png', animations: 'disabled' });
const click = (a) =>
  p
    .locator('[data-action="' + a + '"]:visible')
    .last()
    .click();
const scroll = () => p.locator('#reader').evaluate((el) => el.scrollTop);
const press = () => p.click('.scroll-switch');
const speed = (v) =>
  p.locator('#scrollSpeed').evaluate((el, n) => {
    el.value = n;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
const lift = (t) =>
  p.locator('#seek').evaluate((el, n) => {
    el.value = n;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, t);
const live = process.argv.includes('--live');
const waitSong = (title) =>
  p.waitForFunction((t) => document.querySelector('h1')?.textContent === t, title);
const moveTo = (f) =>
  p.locator('#reader').evaluate((el, f) => (el.scrollTop = f * (el.scrollHeight - el.clientHeight)), f);
try {
  await p.goto((live ? 'https://albert-tech.github.io/ladi/' : url) + '#songs');
  await p.waitForSelector('#webq');
  await p.fill('#webq', 'Кино Кукушка');
  await p.locator('[data-provider=plain]').first().click();
  await p.waitForSelector('#previewHints');
  assert.equal(await p.isChecked('#previewHints'), false);
  await p.check('#previewHints');
  assert.ok((await p.locator('.sampleSheet .inferred').count()) > 10);
  await snap('preview');
  await p.uncheck('#previewHints');
  await p.click('#importWeb');
  await waitSong('Кукушка');
  const n = await p.locator('#sheet .chord').count();
  assert.equal(await p.isChecked('#verseHints'), false);
  assert.equal(await p.locator('#sheet .inferred').count(), 0);
  await p.check('#verseHints');
  await p.waitForSelector('#sheet .inferred');
  const extras = await p.locator('#sheet .inferred').count();
  assert.ok(extras > 10);
  await p.click('#verseOption .jumpHint');
  await p.waitForTimeout(750);
  assert.ok((await scroll()) > 200);
  await snap('hint');
  await p.locator('#sheet .inferred').first().click();
  await p.waitForSelector('.bigChord');
  await click('close');
  const ch = await p.locator('#sheet .inferred').first().textContent();
  await click('raise');
  assert.notEqual(await p.locator('#sheet .inferred').first().textContent(), ch);
  await click('reset');
  await click('edit');
  const original = await p.inputValue('#body');
  await click('close');
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await p.reload();
  await waitSong('Кукушка');
  assert.equal(await p.isChecked('#verseHints'), true);
  assert.equal(await p.locator('#sheet .inferred').count(), extras);
  await click('more');
  const [dl] = await Promise.all([p.waitForEvent('download'), click('downloadSong')]);
  const exported = readFileSync(await dl.path(), 'utf8');
  assert.equal((exported.match(/\[[^\]]+\]/g) || []).length, n);
  await p.uncheck('#verseHints');
  assert.equal(await p.locator('#sheet .chord').count(), n);
  await click('edit');
  assert.equal(await p.inputValue('#body'), original);
  await click('close');
  console.log('PASS preview + hints, transpose, original export and offline', n, extras);
  for (const width of [320, 390, 1366]) {
    await p.setViewportSize({ width, height: width === 320 ? 648 : 844 });
    await p.waitForTimeout(380);
    await moveTo(0);
    await press();
    await speed(50);
    await p.waitForTimeout(770);
    const y = await scroll();
    assert.ok(y > 18 && y < 130, 'scroll ' + width + ' ' + y);
    await snap('scroll-' + width);
    assert.equal(
      await p.locator('#toolbar').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      true,
      'toolbar ' + width,
    );
    await press();
    const stopped = await scroll();
    await p.waitForTimeout(380);
    assert.equal(await scroll(), stopped);
    await press();
    await p.waitForTimeout(420);
    assert.ok((await scroll()) > stopped + 6);
    await p.locator('#reader').evaluate((el) => (el.scrollTop = el.scrollHeight));
    await p.waitForSelector('.scroll-switch[aria-pressed=false]');
    await press();
    assert.ok((await scroll()) < 30);
    await press();
    console.log('PASS scroll at ' + width + 'px', y);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(350);
  await p.check('#verseHints');
  await click('play');
  await lift(0.8);
  await p.waitForSelector('.chord.live.inferred');
  await p.uncheck('#verseHints');
  assert.equal(await p.locator('.inferred').count(), 0);
  if ((await p.locator('.play').getAttribute('data-playing')) === 'true') await click('play');
  await click('new');
  await p.fill('#title', 'Синхронно');
  await p.fill(
    '#body',
    Array.from(
      { length: 24 },
      (_, i) => '[00:' + String(i * 2).padStart(2, '0') + '.00][Am]Проверка прокрутки ' + (i + 1),
    ).join('\n'),
  );
  await p.click('#editForm [type=submit]');
  await waitSong('Синхронно');
  await click('play');
  await lift(0.7);
  await p.waitForTimeout(750);
  assert.ok((await scroll()) > 400);
  await p.waitForSelector('.scroll-switch.sync');
  await press();
  await moveTo(0);
  await lift(0.8);
  await p.waitForTimeout(600);
  assert.equal(await scroll(), 0);
  await press();
  await p.waitForTimeout(750);
  assert.ok((await scroll()) > 400);
  await click('play');
  assert.deepEqual(errors, []);
  console.log('PASS follow marks, stop and resume');
} catch (err) {
  console.log(errors);
  await snap('fail');
  throw err;
} finally {
  await browser.close();
}
