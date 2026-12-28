import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
const root = 'https://xn--80aahsbi1ccix.xn--p1ai';
const dir = 'qa-output/sources/';
mkdirSync(dir, { recursive: true });
const cached = process.argv.includes('--cached');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(name, url, check) {
  const dest = dir + name;
  if (cached || (process.argv.includes('--resume') && existsSync(dest)))
    return readFileSync(dest, 'utf8');
  await wait(1400);
  const res = await fetch(url, { signal: AbortSignal.timeout(18000), redirect: 'error' });
  if (!res.ok) throw Error('HTTP ' + res.status + ' ' + url);
  const data = await res.text();
  if (!data.includes(check)) throw Error('Неверный формат ' + url);
  writeFileSync(dest, data);
  return data;
}
const entries = (doc) => [...doc.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
const maps = entries(await get('igmap', root + '/sitemap.xml', '<sitemapindex')).filter((h) =>
  h.startsWith(root + '/sitemap-songs-'),
);
if (!maps.length || maps.length > 30) throw Error('Изменилась карта сайта');
const byArtist = {},
  seen = new Set();
for (const [i, url] of maps.entries()) {
  if (!/^\/sitemap-songs-\d+\.xml$/.test(new URL(url).pathname)) throw Error(url);
  const links = entries(await get('igmap' + (i + 1), url, '<urlset'));
  if (!links.length) throw Error('Пустая карта ' + url);
  for (const link of links) {
    const u = new URL(link),
      p = decodeURIComponent(u.pathname);
    if (u.origin !== root || !/^\/[а-яa-z0-9ё-]+\/[а-яa-z0-9ё-]+\/$/iu.test(p)) throw Error(link);
    if (seen.has(p)) continue;
    seen.add(p);
    const [, artist, title] = p.split('/');
    (byArtist[artist] ??= []).push(title);
  }
}
const songs = await get('snez', 'https://music.sneznyj.com/songs/', 'cover-card');
const band = [
  ...songs.matchAll(
    /<a class="cover-card" href="\/songs\/([a-z0-9-]+)\/"[^>]*>[\s\S]*?<span class="cc-title">([^<]+)<\/span>\s*<span class="cc-sub">([^<]+)<\/span>/g,
  ),
].map(([, id, title, artist]) => [id, title, artist]);
if (
  band.length !== songs.split('<a class="cover-card"').length - 1 ||
  seen.size < 30000 ||
  band.length < 100
)
  throw Error('Каталог неполный: ' + [band.length, seen.size]);
const artists = Object.keys(byArtist);
const info = {
  date: new Date().toISOString().slice(0, 10),
  size: seen.size,
  artists: artists.length,
  cyrillic: artists.filter((k) => /[а-яё]/i.test(k)).reduce((acc, k) => acc + byArtist[k].length, 0),
};
console.log(info, 'Снежная музыка', band.length);
const payload = deflateRawSync(JSON.stringify(byArtist), { level: 9 }).toString('base64');
writeFileSync('src/ru-index.json', JSON.stringify({ ...info, band, payload }) + '\n');
