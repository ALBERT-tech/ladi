import { sourceRequest } from './net/routes.js';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
const port = process.argv.includes('--previous') ? 4178 : 4180,
  url = 'http://127.0.0.1:' + port + '/';
function launch() {
  if (process.argv.includes('--open'))
    spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {
      windowsHide: true,
      stdio: 'ignore',
      detached: true,
    }).unref();
}
const server = createServer((req, res) => {
  const file = req.url.split('?')[0].slice(1) || 'index.html';
  const type = types[extname(file)];
  if (
    port === 4180 &&
    file === 'api/sources' &&
    ['127.0.0.1:4180', 'localhost:4180'].includes(req.headers.host)
  )
    return sourceRequest(req, res);
  if (
    !['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host) ||
    !type ||
    !/^[-a-z0-9.]+$/.test(file) ||
    !existsSync('dist/' + file)
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, {
    'Content-Type': type,
    'Cache-Control': 'no-cache',
    'X-Ladi': '1',
    'X-Ladi-Version': '0.3',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy':
      "default-src 'self'; connect-src 'self' https://isophonics.net https://lrclib.net https://music.sneznyj.com https://raw.githubusercontent.com https://5apps.com https://storage.5apps.com; img-src 'self' data:; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
  });
  res.end(readFileSync('dist/' + file));
});
server.on('error', async (error) => {
  if (
    error.code === 'EADDRINUSE' &&
    (await fetch(url).catch(() => null))?.headers.get('x-ladi') === '1'
  ) {
    launch();
    return;
  }
  throw error;
});
server.listen(port, '127.0.0.1', () => {
  console.log(url);
  launch();
});
