import { validate } from './store.js';

const api = 'https://robotender.ru/ladi/';
export const webApp = 'https://albert-tech.github.io/ladi/';
const provider = 'https://5apps.com';
const storage = 'https://storage.5apps.com/';
const handshake = 'ladi.sign-in';
const userPattern = /^[a-z0-9_-]{1,64}$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const limit = 24 * 1024 * 1024;
const options = {
  credentials: 'omit',
  cache: 'no-store',
  redirect: 'error',
  referrerPolicy: 'no-referrer',
};
async function http(url, init = {}) {
  const local = url.startsWith(api);
  const name = local ? 'Robotender' : '5apps';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(url, { ...options, ...init, signal: controller.signal });
    if (local) {
      if (response.status === 503 && url === api + 'config')
        throw Error('Подключение Яндекс ID ещё не завершено. Гостевой режим доступен.');
      if (response.status === 401 && url === api + 'session' && init.method === 'POST')
        throw Error('Яндекс не подтвердил вход. Повторите вход с начала.');
      if (response.status === 502) throw Error('Яндекс ID не ответил. Повторите вход позже.');
      if (response.status === 413) throw Error('Песенник больше 8 МБ. Сохраните ZIP.');
      if (response.status === 507) throw Error('Недостаточно места на Robotender. Сохраните ZIP.');
      if (response.status === 429) throw Error('Слишком много запросов. Повторите через минуту.');
    }
    if (response.status === 401 || response.status === 403)
      throw Error('Нет доступа к папке «Ладов». Войдите заново.');
    if (response.status === 413 || response.status === 507) throw Error('Не хватает места в 5apps.');
    if (!response.ok && ![304, 404, 412].includes(response.status))
      throw Error('Ответ ' + name + ' — HTTP ' + response.status);
    if (+response.headers.get('Content-Length') > limit)
      throw Error('Песенник больше 24 МБ. Загрузка остановлена.');
    return { response, text: await response.text() };
  } catch (e) {
    if (e.name === 'AbortError') throw Error(name + ' не ответил за 25 секунд.');
    if (e instanceof TypeError) throw Error('Нет связи с ' + name + '. Проверьте интернет.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// Keep the credential separate from songs, ZIP backups and the portable file.
export function session(value) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('ladi-access', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('current');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const t = db.transaction('current', value === undefined ? 'readonly' : 'readwrite');
      const s = t.objectStore('current');
      const op =
        value === undefined ? s.get('account') : value ? s.put(value, 'account') : s.delete('account');
      t.oncomplete = () => {
        db.close();
        resolve(op.result);
      };
      t.onabort = () => {
        db.close();
        reject(t.error);
      };
    };
  });
}
const yandexFlow = 'ladi.yandex';
function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}
export async function beginYandex() {
  const { response, text } = await http(api + 'config');
  if (!response.ok) throw Error('Сервис входа недоступен.');
  const config = parseData(text);
  if (
    !/^[a-zA-Z0-9_-]{12,100}$/.test(config.clientId) ||
    config.redirect !== webApp ||
    location.origin + location.pathname !== webApp
  )
    throw Error('Для входа откройте сайт Ладов.');
  const state = crypto.randomUUID();
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = base64url(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))),
  );
  sessionStorage.setItem(yandexFlow, JSON.stringify({ state, verifier, at: Date.now() }));
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: config.clientId,
    redirect_uri: webApp,
    scope: 'login:email',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  location.assign('https://oauth.yandex.ru/authorize?' + params);
}
function takeYandex(params) {
  history.replaceState(null, '', location.pathname);
  const pending = JSON.parse(sessionStorage.getItem(yandexFlow) || 'null');
  sessionStorage.removeItem(yandexFlow);
  if (
    !pending?.state ||
    pending.state !== params.get('state') ||
    Date.now() - pending.at > 20 * 60 * 1000
  )
    throw Error('Сеанс Яндекса истёк или не совпал. Начните вход заново.');
  if (!params.get('code') || params.has('error')) throw Error('Вход через Яндекс отменён.');
  return { provider: 'yandex', code: params.get('code'), verifier: pending.verifier };
}
async function yandexSession({ code, verifier }) {
  const { text, response } = await http(api + 'session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, verifier }),
  });
  if (!response.ok) throw Error('Сервис входа недоступен.');
  const { id, token, label } = parseData(text);
  if (!uuid.test(id) || !/^[a-zA-Z0-9_-]{43}$/.test(token) || typeof label !== 'string')
    throw Error('Не удалось проверить ответ сервера.');
  return { id, provider: 'yandex', user: 'ya-' + id, label, token };
}
export async function signOut(account) {
  if (account?.provider !== 'yandex') return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const r = await fetch(api + 'session', {
      ...options,
      method: 'DELETE',
      headers: authorize(account),
      signal: controller.signal,
    });
    if (!r.ok && r.status !== 401) throw Error();
  } finally {
    clearTimeout(timer);
  }
}
export async function beginLogin(value) {
  const user = value
    .trim()
    .toLowerCase()
    .replace(/@5apps\.com$/, '');
  if (!userPattern.test(user))
    throw Error('Введите имя пользователя 5apps, например gitarist или gitarist@5apps.com.');
  const url =
    provider + '/.well-known/webfinger?resource=' + encodeURIComponent('acct:' + user + '@5apps.com');
  const { response, text } = await http(url);
  if (!response.ok) throw Error('Имя не найдено. Проверьте имя и подключение Storage в 5apps.');
  const endpoint = provider + '/rs/oauth/' + user;
  const found = parseData(text).links?.some(
    (item) => item.href === storage + user && Object.values(item.properties || {}).includes(endpoint),
  );
  if (!found) throw Error('Для этого имени не найдено хранилище 5apps Storage.');
  const state = crypto.randomUUID();
  sessionStorage.setItem(handshake, JSON.stringify({ user, state, at: Date.now() }));
  const params = new URLSearchParams({
    response_type: 'token',
    client_id: location.origin,
    redirect_uri: location.origin + location.pathname,
    scope: 'ladi:rw',
    state,
  });
  location.assign(endpoint + '?' + params);
}

// 5apps advertises the remoteStorage 1.0 OAuth endpoint. Never accept a
// provider/host from the callback, a pasted token or an unsolicited redirect.
export function takeCallback() {
  const params = new URLSearchParams(location.search);
  if (params.has('code') || params.has('error')) return takeYandex(params);
  const hash = new URLSearchParams(location.hash.slice(1));
  if (!hash.has('access_token') && !hash.has('error')) return null;
  history.replaceState(null, '', location.pathname);
  const pending = JSON.parse(sessionStorage.getItem(handshake) || 'null');
  sessionStorage.removeItem(handshake);
  if (
    !pending ||
    !userPattern.test(pending.user) ||
    !pending.state ||
    pending.state !== hash.get('state') ||
    Date.now() - pending.at > 20 * 60 * 1000
  )
    throw Error('Сеанс входа не совпал или истёк. Повторите вход из библиотеки.');
  const token = hash.get('access_token');
  if (hash.has('error') || !token || /\s/.test(token))
    throw Error('Доступ не предоставлен. Данные не отправлены.');
  return { user: pending.user, token };
}

const fields =
  'id title artist key bpm body fav shift zoom cover offset demo created web noKey verseHints personal originalId sourceWeb unconfirmed lab labName sourcePath lineSync practice collection midiPractice cueMap referenceSeconds referenceAlbum'.split(
    ' ',
  );
export function sharedSong(s) {
  const copy = Object.fromEntries(fields.filter((k) => s[k] !== undefined).map((k) => [k, s[k]]));
  return validate(copy);
}
export function checkCloud(data) {
  if (data?.format !== 1 || !uuid.test(data.id) || !Array.isArray(data.entries))
    throw Error('Неизвестный формат облачной копии. Запись остановлена.');
  const ids = new Set();
  for (const entry of data.entries) {
    if (
      typeof entry?.id !== 'string' ||
      !/^[a-z0-9-]{1,60}$/i.test(entry.id) ||
      ids.has(entry.id) ||
      !uuid.test(entry.rev) ||
      (entry.song !== null && entry.song?.id !== entry.id)
    )
      throw Error('Облачная копия повреждена. Запись остановлена.');
    if (entry.song) entry.song = sharedSong(entry.song);
    ids.add(entry.id);
  }
  return data;
}
function target(account) {
  if (account.provider === 'yandex') return api + 'library';
  if (!userPattern.test(account.user)) throw Error('Неверное имя 5apps.');
  return storage + account.user + '/ladi/library.json';
}
const authorize = (account) => ({ Authorization: 'Bearer ' + account.token });
async function put(account, data, etag) {
  const body = JSON.stringify(data);
  if (account.provider === 'yandex' && new Blob([body]).size > 8 * 1024 * 1024)
    throw Error('Лимит на Robotender — 8 МБ. Сохраните ZIP.');
  if (new Blob([body]).size > limit) throw Error('Лимит облачной копии — 24 МБ. Сохраните ZIP.');
  const { response } = await http(target(account), {
    method: 'PUT',
    body,
    headers: {
      ...authorize(account),
      'Content-Type': 'application/json',
      ...(etag ? { 'If-Match': etag } : { 'If-None-Match': '*' }),
    },
  });
  if (response.status === 412) return false;
  if (!response.ok) throw Error('Облачное хранилище не приняло изменения.');
  return true;
}
function parseData(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw Error('Облако вернуло нечитаемые данные. Запись остановлена.');
  }
}
let cache;
async function load(account) {
  const headers = authorize(account);
  const known = cache && account.id && cache.id === account.id && cache.user === account.user;
  if (known) headers['If-None-Match'] = cache.remote.etag;
  const { response, text } = await http(target(account), { headers });
  if (response.status === 304 && known) return cache.remote;
  if (response.status === 404) return null;
  if (!response.ok || !response.headers.get('ETag'))
    throw Error('Не удалось проверить версию облачной копии.');
  const data = checkCloud(parseData(text));
  if (account.id && data.id !== account.id)
    throw Error('Хранилище изменилось. Сохраните ZIP и войдите заново.');
  const remote = { data, etag: response.headers.get('ETag') };
  cache = { id: data.id, user: account.user, remote };
  return remote;
}
export async function connect(account) {
  if (account.provider === 'yandex') return yandexSession(account);
  const remote = await load(account);
  if (remote) return { ...account, id: remote.data.id };
  const empty = { format: 1, id: crypto.randomUUID(), entries: [] };
  if (await put(account, empty, null)) return { ...account, id: empty.id };
  const other = await load(account);
  if (!other) throw Error('Не удалось создать песенник в 5apps.');
  return { ...account, id: other.data.id };
}

// Revision IDs survive offline edits and lost responses. Keep both versions
// when two devices edit the same song, even if a clock is inaccurate.
export function merge(data, { songs, heads, dirty }) {
  const remote = new Map(data.entries.map((row) => [row.id, row]));
  let conflicts = 0,
    write = false;
  for (const [id, rev] of dirty) {
    const old = remote.get(id);
    if (old?.rev === rev) continue;
    const song = songs.has(id) ? sharedSong(songs.get(id)) : null;
    if (old && old.rev !== heads.get(id)) {
      if (!song || JSON.stringify(old.song) === JSON.stringify(song)) continue;
      if (remote.has(rev)) continue;
      const suffix = ' · другая правка';
      remote.set(rev, {
        id: rev,
        rev,
        song: {
          ...song,
          id: rev,
          personal: true,
          title: song.title.slice(0, 150 - suffix.length) + suffix,
        },
      });
      conflicts++;
    } else {
      remote.set(id, { id, rev, song });
    }
    write = true;
  }
  return { data: { ...data, entries: [...remote.values()] }, write, conflicts };
}
export async function exchange(account, local) {
  for (let i = 0; i < 3; i++) {
    const remote = await load(account);
    if (!remote) throw Error('Облачная копия не найдена. Сохраните ZIP и проверьте хранилище.');
    const ids = new Set(remote.data.entries.map((e) => e.id));
    if ([...local.heads.keys()].some((id) => !ids.has(id)))
      throw Error('Облачная копия неполная. Запись остановлена.');
    const merged = merge(remote.data, local);
    if (!merged.write || (await put(account, merged.data, remote.etag))) return merged;
  }
  throw Error('Другое устройство тоже сохраняет изменения. Повторите синхронизацию.');
}
