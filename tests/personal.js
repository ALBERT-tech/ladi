import { launch, url, sound } from './browser.js';
import assert from 'node:assert/strict';
const live = process.argv.includes('--live');
const base = live ? 'https://albert-tech.github.io/ladi/' : url;
const browser = await launch(),
  errors = [];
const backend = new Map();
let denied = false;
const fake = async (route) => {
  const req = route.request(),
    u = new URL(req.url());
  const headers = {
    'Access-Control-Allow-Origin': new URL(base).origin,
    'Access-Control-Expose-Headers': 'ETag',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-Match, If-None-Match',
    'Access-Control-Allow-Methods': 'GET,PUT,OPTIONS',
  };
  function answer(status, body = '', extra = {}) {
    return route.fulfill({ status, headers: { ...headers, ...extra }, body });
  }
  if (req.method() === 'OPTIONS') return answer(200);
  if (u.pathname === '/.well-known/webfinger') {
    const user = u.searchParams.get('resource').slice(5).split('@')[0];
    return answer(
      200,
      JSON.stringify({
        links: [
          {
            href: 'https://storage.5apps.com/' + user,
            properties: { oauth: 'https://5apps.com/rs/oauth/' + user },
          },
        ],
      }),
    );
  }
  if (u.pathname.startsWith('/rs/oauth/')) {
    const name = u.pathname.split('/').pop();
    assert.equal(u.searchParams.get('scope'), 'ladi:rw');
    assert.equal(u.searchParams.get('redirect_uri'), base);
    return answer(302, '', {
      location: base + '#access_token=mock-' + name + '&state=' + u.searchParams.get('state'),
    });
  }
  const user = u.pathname.split('/')[1];
  assert.equal(u.pathname, '/' + user + '/ladi/library.json');
  if (denied || req.headers().authorization !== 'Bearer mock-' + user) return answer(401);
  const old = backend.get(user);
  const tag = '"' + old?.n + '"';
  if (req.method() === 'PUT') {
    if (old ? req.headers()['if-match'] !== tag : req.headers()['if-none-match'] !== '*')
      return answer(412);
    const raw = req.postData();
    assert.doesNotMatch(raw, /audioName|audioType|access_token|mock-|5apps\.com/);
    backend.set(user, { data: JSON.parse(raw), n: (old?.n || 0) + 1 });
    return answer(201);
  }
  if (!old) return answer(404);
  if (req.headers()['if-none-match'] === tag) return answer(304);
  return answer(200, JSON.stringify(old.data), { ETag: tag });
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn) {
  for (let i = 0; i < 80; i++) {
    if (await fn()) return;
    await sleep(100);
  }
  throw Error(String(fn));
}
async function device(mobile) {
  const c = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 840 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  await c.route('https://5apps.com/**', fake);
  await c.route('https://storage.5apps.com/**', fake);
  const p = await c.newPage();
  p.setDefaultTimeout(7500);
  p.on('pageerror', (err) => errors.push(err.message));
  await p.goto(base);
  const click = (a) =>
    p
      .locator('[data-action=' + a + ']:visible')
      .last()
      .click();
  const shot = (n) => p.screenshot({ path: 'qa-output/profile-' + n + '.png', animations: 'disabled' });
  const open = async () => {
    if (mobile && !(await p.locator('#layout.open').count())) await click('library');
  };
  const hide = async () => {
    if (mobile && (await p.locator('#layout.open').count()))
      await p.click('#veil', { position: { x: 382, y: 250 } });
  };
  const profile = async () => {
    await open();
    await p.click('#profile');
  };
  async function login(name) {
    await profile();
    await p.click('.legacyLogin summary');
    await p.fill('#loginName', name);
    if (mobile) await shot('login');
    await p.click('#loginForm button');
    await p.waitForSelector('#syncState');
    assert.equal(p.url(), base);
    assert.ok((await p.textContent('#modal')).includes(name + '@5apps.com'));
  }
  await p.waitForSelector('h1');
  return { c, p, click, open, hide, profile, login, shot };
}
const title = 'Тест куплетов';
const version = title + ' · мой вариант';
const cloud = () => backend.get('strum')?.data.entries;
try {
  const { p, c, open, hide, click, profile, shot, login } = await device(true);
  await click('new');
  await p.fill('#title', title);
  await p.fill(
    '#body',
    '{c: Куплет 1}\n[Am]Синие [F]волны\n[C]Тёплый [G]вечер\n\n{c: Куплет 2}\nЗвонкие струны\nЗвёздный берег',
  );
  await p.click('#editForm [type=submit]');
  await p.check('#verseHints');
  await shot('before');
  await click('raise');
  const first = p.locator('#sheet .inferred').first();
  const n = await p.locator('#sheet .inferred').count();
  assert.ok(n >= 2);
  await first.click();
  await shot('chord');
  await p.fill('#chordEdit input', 'zzz');
  await p.click('#chordEdit .primary');
  await p.waitForSelector('#formError:not(:empty)');
  await p.fill('#chordEdit input', 'D7');
  await p.click('#chordEdit .primary');
  await p.waitForSelector('h1:text-is("' + version + '")');
  assert.equal(await p.locator('#sheet .inferred').count(), n - 1);
  assert.equal(await p.locator('[data-part][data-chord=D7]').count(), 1);
  await p.uncheck('#verseHints');
  assert.equal(await p.locator('[data-part][data-chord=D7]').count(), 1);
  await p.check('#verseHints');
  await first.click();
  await p.click('#chordEdit [name=remove]');
  await p.waitForSelector('#chordEdit', { state: 'hidden' });
  assert.equal(await p.locator('#sheet .inferred').count(), n - 2);
  await click('more');
  await click('original');
  assert.equal(await p.locator('#sheet .inferred').count(), n);
  await p.click('.editDraft');
  assert.ok((await p.inputValue('#body')).includes('[Am]Звонкие'));
  await click('close');
  await open();
  await click('favs');
  await p.getByText(version, { exact: true }).first().click();
  await shot('after');
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await c.setOffline(true);
  await p.reload();
  await p.waitForSelector('[data-part][data-chord=D7]');
  assert.equal(await p.locator('#sheet .inferred').count(), n - 2);
  await c.setOffline(false);
  console.log(
    'PASS mobile single occurrence, transpose, invalid input, delete, original, favourite, offline',
  );
  await click('audio');
  await p.setInputFiles('#audioInput', { name: 'sample.wav', buffer: sound(), mimeType: 'audio/wav' });
  await p.waitForSelector('#total:text-is("0:08")');
  await login('strum');
  assert.equal(cloud().length, 0);
  await shot('copy');
  await click('copyGuest');
  await until(() => cloud().length === 2);
  await hide();
  const id = cloud().find((e) => e.song.personal).id;
  assert.equal(cloud().find((e) => e.id === id).song.fav, true);
  await open();
  await p.locator('[data-song="' + id + '"]').click();
  await p.waitForSelector('#total:text-is("0:08")');
  const b = await device(false);
  await b.login('strum');
  await b.click('close');
  await b.p.locator('[data-song="' + id + '"]').click();
  await b.p.waitForSelector('[data-part][data-chord=D7]');
  assert.ok(!(await b.p.textContent('.tempo')).includes('Запись'));
  await b.click('heart');
  await until(() => !cloud().find((e) => e.id === id).song.fav);
  await profile();
  await p.click('#syncNow');
  await until(() => awaitable(p, '#profile[data-state=done]'));
  await click('close');
  await hide();
  await p.locator('[data-action=heart][aria-label="В избранное"]').waitFor();
  console.log('PASS explicit migration, two browser profiles, favourite removal');
  await c.setOffline(true);
  await click('edit');
  await p.fill('#title', 'Правка на телефоне');
  await p.click('#editForm [type=submit]');
  await p.waitForSelector('h1:text-is("Правка на телефоне")');
  await p.reload();
  await p.waitForSelector('h1:text-is("Правка на телефоне")');
  await b.click('edit');
  await b.p.fill('#title', 'Правка на компьютере');
  await b.p.click('#editForm [type=submit]');
  await until(() => cloud().some((e) => e.song.title === 'Правка на компьютере'));
  await c.setOffline(false);
  await until(() => cloud().some((e) => e.song.title.startsWith('Правка на телефоне')));
  assert.ok(cloud().some((e) => e.song.title === 'Правка на компьютере'));
  await until(() => awaitable(p, '#profile[data-state=done]'));
  const copy = cloud().find((e) => e.song.title.startsWith('Правка на телефоне'));
  assert.notEqual(copy.id, id);
  assert.equal(cloud().find((e) => e.id === id).song.title, 'Правка на компьютере');
  await open();
  await p.locator('[data-song="' + copy.id + '"]').click();
  await p.waitForSelector('#total:text-is("0:08")');
  console.log('PASS offline concurrent changes survived reconnect, audio local only');
  denied = true;
  await profile();
  await p.click('#syncNow');
  await p.waitForSelector('#syncState[data-state=error]');
  await shot('denied');
  denied = false;
  await p.click('#syncNow');
  await p.waitForSelector('#syncState[data-state=done]');
  await click('logout');
  await click('endSession');
  await p.waitForSelector('#profile:not([data-state])', { state: 'attached' });
  await login('another');
  assert.equal(backend.get('another').data.entries.length, 0);
  assert.equal(await p.locator('[data-song="' + id + '"]').count(), 0);
  await p.check('#justFav');
  await click('copyGuest');
  await until(() => backend.get('another').data.entries.length === 1);
  assert.equal(backend.get('another').data.entries[0].song.title, version);
  console.log('PASS 401, recovery, logout, isolated second account');
  await p.goto(base + '#account');
  await p.waitForSelector('#syncState');
  assert.match(await p.textContent('#modal'), /another@5apps.com/);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
async function awaitable(page, selector) {
  return (await page.locator(selector).count()) > 0;
}
