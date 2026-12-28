import { tracks, timedURL } from '../src/timed.js';
import { attachKaraoke } from './karaoke.js';
import { parseHits, extract } from './parsers.js';
import { sourceURL } from '../src/directory.js';
const urls = { akk: 'https://akkordus.ru/a/search', my: 'https://mychords.net/ru/ajax/autocomplete' };
const cache = new Map(),
  progress = new Map(),
  last = new Map();
const delay = (t) => new Promise((r) => setTimeout(r, t));
async function remote(url, q) {
  const host = new URL(url).hostname;
  const previous = last.get(host) || 0;
  const start = Math.max(Date.now(), previous + 850);
  if (start > Date.now() + 6000) throw Error('Источник занят. Повторите позже.');
  last.set(host, start);
  await delay(start - Date.now());
  const settings = {
    headers: { 'Accept-Language': 'ru' },
    redirect: 'error',
    signal: AbortSignal.timeout(10500),
  };
  if (q) {
    settings.method = 'POST';
    settings.body = new URLSearchParams({ q });
    Object.assign(settings.headers, {
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json',
    });
  }
  const res = await fetch(url, settings);
  if (!res.ok) {
    if ([403, 429].includes(res.status))
      last.set(host, Date.now() + Math.max(30, Number(res.headers.get('retry-after')) || 30) * 1000);
    throw Error(
      'HTTP ' + res.status + ([403, 429].includes(res.status) ? ' · сайт ограничил запросы' : ''),
    );
  }
  const parts = [];
  let total = 0;
  for await (const part of res.body) {
    total += part.length;
    if (total > 2_500_000) throw Error('Ответ превысил 2,5 МБ');
    parts.push(part);
  }
  return Buffer.concat(parts).toString('utf8');
}
export async function lookup(provider, action, value) {
  if (!['ig', 'my', 'akk'].includes(provider) || !['search', 'song'].includes(action))
    throw Error('Нет такого источника');
  const query = value.trim();
  if (!query || query.length > 360) throw Error('Проверьте запрос');
  const key = JSON.stringify([provider, action, query]);
  const old = cache.get(key);
  if (old?.until > Date.now()) return { ...old.data, cached: true };
  if (progress.has(key)) return progress.get(key);
  const search = action === 'search';
  const promise = (async () => {
    if (search && (!urls[provider] || query.length < 2 || query.length > 110))
      throw Error('Введите от 2 до 110 символов');
    const raw = await remote(
      search ? urls[provider] : sourceURL(provider, query),
      search ? query : null,
    );
    const data = {
      ...(search ? parseHits(provider, raw) : { song: extract(provider, query, raw) }),
      checked: Date.now(),
    };
    if (!search && provider === 'ig' && tracks[query]) {
      try {
        data.song = attachKaraoke(data.song, query, await remote(timedURL(query), null));
      } catch (err) {
        data.song.timingError = err.message;
      }
    }
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    cache.set(key, { data, until: Date.now() + (search ? 300000 : 900000) });
    return data;
  })();
  progress.set(key, promise);
  try {
    return await promise;
  } finally {
    progress.delete(key);
  }
}
export async function sourceRequest(req, res) {
  const send = (code, obj) => {
    res.writeHead(code, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(JSON.stringify(obj));
  };
  if (
    req.method !== 'GET' ||
    req.headers['x-ladi-request'] !== '1' ||
    (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
  )
    return send(403, { error: 'Только из приложения' });
  const params = new URL(req.url, 'http://127.0.0.1/').searchParams;
  try {
    send(200, await lookup(params.get('source'), params.get('action'), params.get('value') || ''));
  } catch (err) {
    const reason =
      err.name === 'TimeoutError'
        ? 'Нет ответа за 10 секунд'
        : err instanceof SyntaxError
          ? 'Вместо данных источник вернул неизвестный формат'
          : err.message === 'fetch failed'
            ? 'Ошибка подключения · ' + (err.cause?.code || 'источник недоступен')
            : err.message;
    send(502, { error: reason });
  }
}
