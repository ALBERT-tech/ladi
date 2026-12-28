import { launch, inspect, url } from './browser.js';
import assert from 'node:assert/strict';
const browser = await launch();
const errors = [];
const context = await browser.newContext({
  viewport: { width: 1366, height: 850 },
  acceptDownloads: true,
});
const p = await context.newPage();
p.on('pageerror', (err) => errors.push(err.message));
p.setDefaultTimeout(22500);
const click = (a) =>
  p
    .locator('[data-action="' + a + '"]:visible')
    .last()
    .click();
const snap = (n) => p.screenshot({ path: 'qa-output/' + n + '.png' });
const card = (provider, n = 0) => p.locator('[data-provider="' + provider + '"]').nth(n);
async function preview(provider, index = 0) {
  await card(provider, index).click();
  await p.waitForSelector('#importWeb,#retryPreview');
  if (await p.locator('#retryPreview').count())
    throw Error(await p.locator('#preview p').last().textContent());
}
async function search(q) {
  await p.fill('#webq', q);
  await p.locator('#siteForm button').click();
  await p.waitForFunction(() => !document.querySelector('#sources').textContent.includes('…'));
  console.log(
    q,
    await p.locator('#sources').textContent(),
    await p.locator('.webWarning').allTextContents(),
  );
}
async function sample(len) {
  const hz = 8000,
    buf = Buffer.alloc(44 + len * hz);
  buf.write('RIFF');
  buf.writeUInt32LE(buf.length - 8, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(hz, 24);
  buf.writeUInt32LE(hz, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(len * hz, 40);
  buf.fill(128, 44);
  await click('audio');
  await p
    .locator('#audioInput')
    .setInputFiles({ name: 'sample.wav', mimeType: 'audio/wav', buffer: buf });
  await p.waitForFunction(
    (l) => document.querySelector('#total').textContent === l,
    Math.floor(len / 60) + ':' + String(len % 60).padStart(2, '0'),
  );
}
const waitSong = (title) =>
  p.waitForFunction((title) => document.querySelector('h1')?.textContent === title, title);
const seek = (f) =>
  p.locator('#seek').evaluate((el, x) => {
    el.value = x;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, f);
try {
  await inspect(p);
  await snap('home2');
  await p.goto(url + '#rock');
  await p.reload();
  await p.waitForSelector('#matches .result');
  await snap('rock');
  assert.equal(await p.locator('.result').count(), 9);
  await p.click('[data-kind=plain]');
  await p.locator('[data-provider=plain]').first().click();
  await p.waitForSelector('.sampleSheet .chord');
  await p.click('#backFind');
  await search('Кино группа крови');
  await snap('kino-results');
  await preview('ig');
  assert.match(await p.locator('.preview').textContent(), /Таймкоды аккордов · 65/);
  await snap('kino-preview');
  await p.click('#importWeb');
  await waitSong('Группа крови');
  await sample(284);
  await seek(0.05);
  assert.equal(await p.locator('.chord.live').count(), 1);
  await click('play');
  await p.waitForTimeout(600);
  await click('play');
  await click('findSongs');
  await search('Сплин выхода нет');
  await preview('my');
  await p.click('#backFind');
  await card('my').first().waitFor();
  await search('ДДТ Что такое осень');
  await preview('akk');
  await p.click('#importLRC');
  await p.waitForSelector('[data-lrc],#formError:not(:empty)');
  await p.locator('[data-lrc]').first().click();
  await waitSong('Что такое осень');
  await sample(297);
  await seek(0.08);
  assert.equal(await p.locator('.line.kara').count(), 1);
  await click('findSongs');
  await p.fill('#webq', 'Сплин Выхода нет');
  await preview('band');
  await p.click('#importWeb');
  await waitSong('Выхода нет');
  console.log('PASS imported LAB, MyChords, Аккордус, LRCLIB lines, band');
  await context.setOffline(true);
  await p.reload();
  await waitSong('Выхода нет');
  await p.locator('.track').filter({ hasText: 'Группа крови' }).first().click();
  await waitSong('Группа крови');
  await p.waitForSelector('#seek:enabled');
  await seek(0.14);
  assert.equal(await p.locator('.chord.live').count(), 1);
  await snap('rock-offline');
  const readable = () =>
    p.evaluate(() =>
      [...document.querySelectorAll('#sheet .chord')].every(
        (e) => e.getBoundingClientRect().right <= e.parentElement.getBoundingClientRect().right + 1,
      ),
    );
  assert.equal(await readable(), true, 'chords fit on desktop');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForFunction(() => document.querySelector('#library').getBoundingClientRect().right <= 1);
  await snap('rock-score');
  assert.equal(await readable(), true, 'chords fit on phone');
  await click('library');
  await p.click('#library [data-action=findSongs]');
  await snap('rock-mob');
  await p.fill('#webq', 'Кино');
  await p.locator('#siteForm button').click();
  await p.waitForSelector('.webWarning');
  await snap('rock-err');
  assert.equal((await p.locator('.result').count()) > 0, true);
  assert.deepEqual(errors, []);
  console.log('PASS offline retrieval and partial failures');
} catch (err) {
  console.log(errors, await p.locator('#formError').allTextContents());
  await snap('rock-fail');
  throw err;
} finally {
  await browser.close();
}
