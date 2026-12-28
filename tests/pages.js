import { launch } from './browser.js';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname } from 'node:path';
import assert from 'node:assert/strict';
const live = process.argv.includes('--live');
const server = createServer((req, res) => {
  const file = req.url.split('?')[0].replace(/^\/ladi\//, '') || 'index.html';
  if (!/^[a-z0-9.-]+$/.test(file)) {
    res.writeHead(404);
    res.end();
    return;
  }
  try {
    const raw = readFileSync('dist/' + file);
    res.writeHead(200, {
      'Content-Type':
        {
          '.js': 'text/javascript',
          '.css': 'text/css',
          '.html': 'text/html',
          '.svg': 'image/svg+xml',
          '.webmanifest': 'application/manifest+json',
        }[extname(file)] || 'application/octet-stream',
    });
    res.end(raw);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
if (!live) await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = live
  ? 'https://albert-tech.github.io/ladi/'
  : 'http://127.0.0.1:' + server.address().port + '/ladi/';
const browser = await launch(),
  errors = [];
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const p = await ctx.newPage();
p.setDefaultTimeout(12500);
p.on('pageerror', (e) => errors.push(String(e)));
const snap = (n) => p.screenshot({ path: 'qa-output/' + n + '.png', animations: 'disabled' });
const click = (a) =>
  p
    .locator('[data-action="' + a + '"]:visible')
    .last()
    .click();
try {
  await p.goto(base + '#songs');
  await p.waitForSelector('[data-provider=plain]');
  await snap('pages-search');
  for (const [query, title] of [
    ['Кино Кукушка', 'Кукушка'],
    ['КиШ Лесник', 'Лесник'],
    ['ДДТ Что такое осень', 'Что такое осень'],
    ['Сплин Выхода нет', 'Выхода нет'],
    ['Цой Группа крови', 'Группа крови'],
  ]) {
    await p.fill('#webq', query);
    await p.locator('#siteForm button').click();
    const first = p.locator('.result').first();
    assert.equal(await first.getAttribute('data-provider'), 'plain');
    await first.click();
    await p.waitForSelector('.sampleSheet,#retryPreview');
    if (await p.locator('#retryPreview').count())
      throw Error(await p.locator('#preview p').last().textContent());
    const n = await p.locator('.sampleSheet .chord').count();
    assert.ok(n > 2);
    if (title === 'Кукушка') {
      await snap('pages-sample');
      await p.selectOption('#arrangement', '1');
    }
    await p.click('#importWeb');
    await p.waitForSelector('h1:text-is("' + title + '")');
    assert.ok((await p.locator('#sheet .chord').count()) > 2);
    assert.ok((await p.locator('#sheet .line').count()) > 2);
    await p.locator('#sheet .chord').first().click();
    await p.waitForSelector('.bigChord');
    await click('close');
    console.log('PASS', query, n);
    if (title !== 'Группа крови') await click('findSongs');
  }
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await p.reload();
  await p.waitForSelector('h1:text-is("Группа крови")');
  await snap('pages-open');
  await click('findSongs');
  await p.click('[data-kind=timed]');
  await p.waitForSelector('[data-provider=choco]');
  await snap('pages-choco');
  await p.fill('#webq', 'Oasis Wonderwall');
  await p.locator('[data-provider=choco]').first().click();
  await p.waitForSelector('#importWeb');
  await snap('pages-choose');
  await p.click('#importWeb');
  await p.waitForSelector('h1:text-is("Wonderwall")');
  assert.ok((await p.locator('[data-cue]').count()) > 20);
  await click('play');
  await p.waitForTimeout(600);
  await click('play');
  await click('findSongs');
  await p.click('[data-kind=timed]');
  await p.click('[data-mode=midi]');
  await p.locator('[data-provider=midi]').first().click();
  await p.click('#importWeb');
  await p.waitForSelector('h1:text-is("Дожди-пистолеты")');
  await p.reload();
  await p.waitForSelector('h1:text-is("Дожди-пистолеты")');
  await click('findSongs');
  await p.click('[data-kind=timed]');
  await p.click('[data-mode=timed]');
  await p.locator('[data-provider=ig]').first().click();
  await p.waitForSelector('#readPlain');
  if (existsSync('private/Лады — русский рок.zip')) {
    await p.click('#preview [data-action=backup]');
    await p.setInputFiles('#restoreFile', 'private/Лады — русский рок.zip');
    await p.waitForSelector('h1:text-is("Группа крови")');
    assert.equal((await p.locator('#sheet .chord').count()) > 5, true);
    await p.waitForSelector('#sheet .note');
    assert.match(await p.locator('#sheet .note').textContent(), /Таймкоды/);
    console.log('PASS offline Russian ZIP');
  }
  console.log('PASS offline ChoCo and MIDI');
  assert.deepEqual(errors, []);
  console.log('PASS', base, 'offline');
} catch (err) {
  await snap('pages-fail');
  console.log(errors);
  throw err;
} finally {
  await browser.close();
  if (!live) server.close();
}
