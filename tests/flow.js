import { launch, inspect, url } from './browser.js';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const browser = await launch(),
  errors = [];
const context = await browser.newContext({
  viewport: { width: 393, height: 852 },
  isMobile: true,
  hasTouch: true,
  acceptDownloads: true,
});
const p = await context.newPage();
p.setDefaultTimeout(4500);
p.on('pageerror', (e) => errors.push(String(e)));
const click = (a) =>
  p
    .locator('[data-action="' + a + '"]:visible')
    .last()
    .click();
const fill = (id, val) => p.fill('#' + id, val);
const text = (sel) => p.locator(sel).first().textContent();
const file = (id, name, data, type = 'text/plain') =>
  p.locator('#' + id).setInputFiles({ name, buffer: Buffer.from(data), mimeType: type });
function sound() {
  const hz = 16000,
    length = hz * 8,
    buf = Buffer.alloc(44 + length * 2);
  buf.write('RIFF');
  buf.writeUInt32LE(36 + length * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(hz, 24);
  buf.writeUInt32LE(2 * hz, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(length * 2, 40);
  for (let i = 0; i < length; i++)
    buf.writeInt16LE(700 * Math.sin((i * 2 * Math.PI * 220) / hz), 44 + 2 * i);
  return buf;
}
const download = async (action) => {
  const [dl] = await Promise.all([p.waitForEvent('download'), click(action)]);
  const path = 'qa-output/' + dl.suggestedFilename();
  await dl.saveAs(path);
  return path;
};
async function status() {
  await p.waitForSelector('#offline.ready', { state: 'attached' });
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
}
async function waitSong(title) {
  await p.waitForFunction((t) => document.querySelector('h1')?.textContent === t, title);
}
async function seek(progress) {
  await p.locator('#seek').evaluate((el, val) => {
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, progress);
}
try {
  await inspect(p);
  await status();
  await click('raise');
  assert.equal(await text('.key'), 'A#m');
  await click('reset');
  await p.locator('.chord').first().click();
  await click('vnext');
  await click('listen');
  await click('close');
  await click('play');
  await p.waitForFunction(() => document.querySelector('#elapsed').textContent === '0:01');
  await click('next');
  assert.equal(await text('.chord.live'), 'F');
  await click('play');
  await click('new');
  await file(
    'songFile',
    'Тест.cho',
    '{title: Проверка}\n{artist: Учебная}\nAm       G\nСветит   солнце',
  );
  await p.waitForFunction(() => document.querySelector('#title').value === 'Проверка');
  await p.locator('form button[type=submit]').click();
  await waitSong('Проверка');
  await click('audio');
  await file('audioInput', 'пример.wav', sound(), 'audio/wav');
  await p.waitForFunction(() => document.querySelector('#total').textContent === '0:08');
  assert.equal(await p.locator('.chord.live').count(), 0);
  await click('more');
  await click('sync');
  await file('timeFile', 'test.lab', '0 1 N\n1 3 A:min\n3 8 G:maj');
  await p.waitForSelector('#clearLab:visible');
  await fill('offset', '0.5');
  await p.locator('#timeForm button[type=submit]').click();
  await p.waitForSelector('#liveHint:visible');
  await p.waitForSelector('#seek:enabled');
  await seek(0.4);
  assert.equal(await text('.chord.live'), 'Am');
  await seek(0.5);
  assert.equal(await text('.chord.live'), 'G');
  await click('speed');
  await p.locator('[data-speed="0.75"]').click();
  await click('play');
  await p.waitForTimeout(300);
  assert.equal(await p.locator('.play').getAttribute('data-playing'), 'true');
  await click('play');
  await click('heart');
  await click('raise');
  await p.waitForTimeout(200);
  await context.setOffline(true);
  await p.reload();
  await waitSong('Проверка');
  await status();
  await p.waitForSelector('#seek:enabled');
  assert.equal(await text('.key'), 'A#m');
  await seek(0.5);
  assert.equal(await text('.chord.live'), 'G#');
  await click('play');
  await p.waitForFunction(() => document.querySelector('#elapsed').textContent === '0:05');
  await click('play');
  console.log('PASS mobile + WAV + LAB, offset, speed, reload offline, IndexedDB');
  await click('more');
  await click('backup');
  const zip = await download('exportAll');
  if (await p.locator('[data-action=portable]').count()) {
    const html = await download('portable');
    const q = await context.newPage();
    q.on('pageerror', (e) => errors.push(String(e)));
    await q.goto(pathToFileURL(html).href);
    await q.waitForSelector('#seek:enabled', { timeout: 5000 });
    assert.equal(await q.locator('h1').textContent(), 'Проверка');
    assert.equal(await q.locator('#total').textContent(), '0:08');
    await q.close();
    console.log('PASS standalone HTML with audio');
  }
  await click('close');
  await click('more');
  await click('delete');
  await click('confirmDelete');
  await waitSong('Тёплый ветер');
  await click('more');
  await click('backup');
  await p.setInputFiles('#restoreFile', zip);
  await waitSong('Проверка');
  await p.waitForSelector('#seek:enabled');
  await seek(0.5);
  assert.equal(await text('.chord.live'), 'G#');
  console.log('PASS backup + removal + restore');
  await click('more');
  await click('sync');
  await click('tap');
  await p.locator('#tapPlay').click();
  await p.waitForTimeout(300);
  await p.locator('#hit').click();
  await p.waitForTimeout(350);
  await p.keyboard.press('Space');
  await p.locator('#saveHits:enabled').click();
  await p.waitForFunction(() => document.querySelector('#snack').textContent === 'Все метки сохранены');
  await p.waitForSelector('#seek:enabled');
  await seek(0.45);
  assert.equal(await text('.chord.live'), 'G#');
  await click('more');
  const marks = await download('exportLab');
  assert.equal(readFileSync(marks, 'utf8').trim().split('\n').length, 2);
  console.log('PASS tap timing + LAB export');
  if (existsSync('qa-output/reference.lab')) {
    await click('new');
    await p.setInputFiles('#songFile', 'qa-output/reference.lab');
    await p.waitForFunction(() => document.querySelector('#labInfo').textContent.includes('131'));
    await p.locator('#editForm button[type=submit]').click();
    await waitSong('reference');
    assert.equal(await p.locator('[data-cue]').count(), 131);
    await click('play');
    await p.waitForTimeout(450);
    assert.equal(await text('#liveHint [data-chord]'), 'Abm');
    await click('play');
    console.log('PASS 131 events from external LAB');
  }
  assert.deepEqual(errors, []);
} catch (err) {
  console.log(
    'dialog',
    await p.locator('dialog').textContent(),
    await p.locator('#snack').textContent(),
    errors,
  );
  await p.screenshot({ path: 'qa-output/fail.png' });
  throw err;
} finally {
  await browser.close();
}
