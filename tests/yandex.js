import { launch } from './browser.js';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { once } from 'node:events';
const live = process.argv.includes('--live');
const base = 'https://albert-tech.github.io/ladi/';
const api = 'https://robotender.ru/ladi/';
const server = spawn('python', ['-B', 'tests/yandex_server.py'], {
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
});
const browser = await launch();
try {
  const port = Number(String(await once(server.stdout, 'data')).trim());
  assert.ok(port);
  const errors = [];
  let posts = 0,
    deleted = 0,
    writes = 0;
  async function device(mobile) {
    const ctx = await browser.newContext({
      viewport: mobile ? { width: 360, height: 800 } : { width: 1280, height: 840 },
      isMobile: mobile,
      hasTouch: mobile,
      serviceWorkers: 'block',
    });
    if (!live)
      await ctx.route(base + '**', async (r) => {
        const file = new URL(r.request().url()).pathname.split('/').pop() || 'index.html';
        assert.ok(/^[a-z0-9.-]+$/.test(file));
        return r.fulfill({ path: 'dist/' + file });
      });
    await ctx.route('https://oauth.yandex.ru/**', async (r) => {
      const params = new URL(r.request().url()).searchParams;
      assert.equal(params.get('client_id'), 'test-example-client');
      assert.equal(params.get('scope'), 'login:email');
      assert.equal(params.get('redirect_uri'), base);
      assert.equal(params.get('code_challenge_method'), 'S256');
      const code = params.get('code_challenge');
      return r.fulfill({
        contentType: 'text/html',
        body:
          '<script>location.replace(' +
          JSON.stringify(base + '?code=' + code + '&state=' + params.get('state')) +
          ')</script>',
      });
    });
    await ctx.route(api + '**', async (r) => {
      const req = r.request();
      const path = req.url().slice(api.length);
      const resp = await r.fetch({
        url: 'http://127.0.0.1:' + port + '/' + path,
        headers: { ...req.headers(), origin: new URL(base).origin },
      });
      if (resp.status() >= 400) console.log(path, resp.status(), (await resp.text()).slice(0, 70));
      if (req.method() === 'POST') posts++;
      if (req.method() === 'DELETE' && resp.status() === 204) deleted++;
      if (req.method() === 'PUT' && resp.status() === 204) writes++;
      await r.fulfill({ response: resp });
    });
    const p = await ctx.newPage();
    p.setDefaultTimeout(7500);
    p.on('pageerror', (err) => errors.push(err.message));
    await p.goto(base + '#account');
    await p.waitForSelector('#yandexLogin');
    if (mobile) await p.screenshot({ path: 'qa-output/yandex-login.png' });
    await p.click('#yandexLogin');
    await p.waitForSelector('#syncState[data-state=done]').catch(async (e) => {
      console.log(
        errors,
        await p.locator('#snack').textContent(),
        await p.locator('#syncState').allTextContents(),
      );
      throw e;
    });
    assert.equal(p.url(), base);
    assert.match(await p.textContent('#modal'), /test@example.test/);
    await p.click('#modal [data-action=close]');
    return p;
  }
  const a = await device(true);
  await a.locator('[data-action=new]:visible').last().click();
  await a.fill('#title', 'Тест Яндекс ID');
  await a.fill('#body', '[D]Река [Am]и берег');
  await a.click('#editForm [type=submit]');
  await a.waitForSelector('h1:text-is("Тест Яндекс ID")');
  await a.click('[data-action=heart]');
  await a.waitForSelector('#profile[data-state=done]', { state: 'attached' });
  const b = await device(false);
  await b.click('[data-action=favs]');
  await b.locator('.track', { hasText: 'Тест Яндекс ID' }).click();
  await b.waitForSelector('h1:text-is("Тест Яндекс ID")');
  await b.click('#profile');
  await b.click('[data-action=logout]');
  await b.click('[data-action=endSession]');
  await b.waitForSelector('#profile:not([data-state])');
  await b.goto(base + '?code=not-ours&state=unused');
  await b.waitForSelector('#profile:not([data-state])');
  assert.equal(b.url(), base);
  assert.equal(posts, 2);
  assert.equal(deleted, 1);
  assert.ok(writes > 0);
  assert.deepEqual(errors, []);
  console.log(
    'PASS Yandex flow (simulated provider), PKCE, API, two Chrome profiles, logout, ignored unsolicited callback',
  );
} finally {
  server.kill();
  await browser.close();
}
