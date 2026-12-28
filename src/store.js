import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { parseLab, chart, isChord } from './music.js';
import demo from './demos.js';
let db, account, changed;
export const onLibraryChange = (fn) => {
  changed = fn;
};
export const portable = typeof document !== 'undefined' && !!document.getElementById('library-pack');
const memory = new Map();
let original;
async function openPortable() {
  const tag = document.getElementById('library-pack');
  const content = tag.textContent.trim();
  tag.textContent = '';
  original = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
  if (!content) return structuredClone(demo);
  const data = Uint8Array.from(atob(content), (ch) => ch.charCodeAt(0));
  return restore(new Blob([data]), []);
}
export async function makePortable(songs) {
  const zip = await backup(songs);
  if (zip.size > 125 * 1024 * 1024)
    throw Error('Для HTML нужно меньше 125 МБ записей. Сохраните полную копию в ZIP.');
  const template = portable
    ? original
    : await fetch('./portable.html').then((r) => {
        if (!r.ok) throw Error('Не удалось получить шаблон');
        return r.text();
      });
  const marker = '<script id="library-pack" type="application/octet-stream">';
  if (!template.includes(marker)) throw Error('Повторите после обновления страницы');
  const encoded = await new Promise((ok, no) => {
    const reader = new FileReader();
    reader.onload = () => ok(reader.result.split(',')[1]);
    reader.onerror = () => no(reader.error);
    reader.readAsDataURL(zip);
  });
  download(
    new Blob([template.replace(marker, () => marker + encoded)], { type: 'text/html;charset=utf-8' }),
    'Лады — мои песни.html',
  );
}
function request(r) {
  return new Promise((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
function tx(write) {
  const t = db.transaction(
    account ? ['songs', 'audio', 'state'] : ['songs', 'audio'],
    write ? 'readwrite' : 'readonly',
  );
  const done = new Promise((ok, no) => {
    t.oncomplete = ok;
    t.onabort = () => no(t.error || Error('Не удалось записать данные'));
  });
  return {
    songs: t.objectStore('songs'),
    audio: t.objectStore('audio'),
    state: account ? t.objectStore('state') : null,
    done,
  };
}
async function library(profile) {
  const r = indexedDB.open(profile ? 'ladi-profile-' + profile : 'ladi-library', 1);
  r.onupgradeneeded = () => {
    const songs = r.result.createObjectStore('songs', { keyPath: 'id' });
    r.result.createObjectStore('audio');
    if (profile) r.result.createObjectStore('state');
    for (const s of demo) songs.add(profile ? { ...s, fav: false } : s);
  };
  return request(r);
}
export async function openDB(profile) {
  if (portable) return openPortable();
  account = profile;
  db = await library(profile);
  return storedSongs();
}
export async function storedSongs() {
  return (await request(tx().songs.getAll())).sort((a, b) => (b.created || 0) - (a.created || 0));
}
// Changes and their upload markers must commit together, including restores and removals.
function mark(t, ids) {
  if (!t.state || !ids.length) return;
  const r = t.state.get('sync');
  r.onsuccess = () => {
    const state = r.result || {},
      dirty = new Map(state.dirty);
    for (const id of ids) dirty.set(id, crypto.randomUUID());
    t.state.put({ ...state, dirty: [...dirty] }, 'sync');
  };
  t.done.then(
    () => changed?.(),
    () => {},
  );
}
export async function snapshot() {
  const t = tx();
  const [songs, meta] = await Promise.all([request(t.songs.getAll()), request(t.state.get('sync'))]);
  return {
    songs: new Map(songs.map((s) => [s.id, s])),
    heads: new Map(meta?.heads),
    dirty: new Map(meta?.dirty),
    last: meta?.last,
  };
}
export async function accept(snapshot, entries, canRefresh) {
  const t = tx(true),
    state = (await request(t.state.get('sync'))) || {};
  const dirty = new Map(state.dirty),
    heads = new Map(state.heads),
    updates = [];
  // A conflict copy uses the local revision as its ID. Carry its recording
  // across before applying a remote deletion to the original.
  const recordings = new Map();
  const copies = new Set(entries.filter((e) => e.song && e.id === e.rev).map((e) => e.id));
  for (const [id, rev] of snapshot.dirty) {
    const source = snapshot.songs.get(id);
    if (source?.audioName && copies.has(rev) && dirty.get(id) === rev) {
      const blob = await request(t.audio.get(id));
      if (blob) recordings.set(rev, { source, blob });
    }
  }
  const now = Date.now();
  let deferred = false;
  for (const entry of entries) {
    const { id, rev, song } = entry;
    if (heads.get(id) === rev) continue;
    if (rev === snapshot.dirty.get(id)) {
      heads.set(id, rev);
      if (dirty.get(id) === rev) dirty.delete(id);
      continue;
    }
    // A user can still be typing, playing or making another edit during a request.
    if (dirty.get(id) !== snapshot.dirty.get(id) || !canRefresh()) {
      deferred = true;
      continue;
    }
    heads.set(id, rev);
    dirty.delete(id);
    const local = snapshot.songs.get(id) || recordings.get(id)?.source;
    if (song) {
      const next = { ...song };
      if (recordings.has(id)) t.audio.put(recordings.get(id).blob, id);
      if (local?.audioName)
        Object.assign(next, { audioName: local.audioName, audioType: local.audioType });
      t.songs.put(next);
    } else {
      t.songs.delete(id);
      t.audio.delete(id);
    }
    updates.push(id);
  }
  const last = deferred || dirty.size ? state.last : now;
  t.state.put({ heads: [...heads], dirty: [...dirty], last }, 'sync');
  await t.done;
  return { updates, last, pending: dirty.size, deferred };
}
export async function guestItems() {
  const guest = await library();
  try {
    const songs = await request(guest.transaction('songs').objectStore('songs').getAll());
    const { songs: existing, heads, dirty } = await snapshot();
    return songs.filter(
      (song) =>
        !heads.has(song.id) &&
        !dirty.has(song.id) &&
        (!existing.has(song.id) ||
          (existing.get(song.id)?.demo &&
            JSON.stringify(song) !== JSON.stringify(demo.find((d) => d.id === song.id)))),
    );
  } finally {
    guest.close();
  }
}
export async function importGuest(onlyFav = false) {
  const candidates = (await guestItems()).filter((s) => !onlyFav || s.fav);
  if (!candidates.length) return [];
  const guest = await library();
  try {
    const files = guest.transaction('audio').objectStore('audio');
    const blobs = await Promise.all(
      candidates.map((s) => (s.audioName ? request(files.get(s.id)) : null)),
    );
    const t = tx(true);
    const meta = await request(t.state.get('sync'));
    const known = new Map([...(meta?.heads || []), ...(meta?.dirty || [])]);
    const added = [];
    for (const [i, s] of candidates.entries()) {
      if (known.has(s.id)) continue;
      if (s.audioName && !blobs[i]) {
        t.songs.put({ ...s, audioName: undefined, audioType: undefined });
      } else {
        t.songs.put(s);
        if (blobs[i]) t.audio.put(blobs[i], s.id);
      }
      added.push(s.id);
    }
    mark(t, added);
    await t.done;
    return added;
  } finally {
    guest.close();
  }
}
export function audioFile(id) {
  if (portable) return Promise.resolve(memory.get(id));
  return request(tx().audio.get(id));
}
export function save(song, blob) {
  if (portable) {
    if (blob) memory.set(song.id, blob);
    else if (blob === null) memory.delete(song.id);
    return Promise.resolve();
  }
  const t = tx(true);
  t.songs.put(song);
  mark(t, [song.id]);
  if (blob === null) t.audio.delete(song.id);
  else if (blob) t.audio.put(blob, song.id);
  return t.done;
}
export function remove(id) {
  if (portable) {
    memory.delete(id);
    return Promise.resolve();
  }
  const t = tx(true);
  t.songs.delete(id);
  mark(t, [id]);
  t.audio.delete(id);
  return t.done;
}
export function download(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
export async function backup(songs) {
  const files = { 'songs.json': strToU8(JSON.stringify({ version: 1, songs })) };
  for (const s of songs)
    if (s.audioName) {
      const blob = await audioFile(s.id);
      if (!blob) throw Error('Не найдена запись «' + s.title + '»');
      files['audio/' + s.id] = new Uint8Array(await blob.arrayBuffer());
    }
  return new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' });
}
export function validate(s) {
  if (!s || typeof s !== 'object' || !/^[a-z0-9-]{1,60}$/i.test(s.id) || typeof s.id !== 'string')
    throw Error('Неверный номер песни');
  for (const k of ['body', 'artist', 'title', 'key'])
    if (typeof s[k] !== 'string') throw Error('Нет поля ' + k);
  if (
    !s.title.trim() ||
    s.title.length > 150 ||
    s.artist.length > 150 ||
    s.body.length > 150000 ||
    !isChord(s.key)
  )
    throw Error('Проверьте название, текст и тональность');
  for (const [k, min, max] of [
    ['bpm', 30, 250],
    ['cover', 0, 4],
    ['shift', -11, 11],
    ['zoom', -3, 6],
  ])
    if (!Number.isInteger(s[k]) || s[k] < min || s[k] > max) throw Error('Некорректная настройка ' + k);
  if (!Number.isFinite(s.offset) || Math.abs(s.offset) > 600)
    throw Error('Сдвиг меток от −600 до +600 с');
  if (s.lab) {
    if (typeof s.lab !== 'string' || s.lab.length > 500000) throw Error('Слишком большая разметка');
    parseLab(s.lab);
  }
  if (s.audioName && typeof s.audioName !== 'string') throw Error('Неизвестный тип записи');
  const score = chart(s.body);
  if (
    s.practice &&
    (!Array.isArray(s.practice) ||
      s.practice.length !== score.chords.length ||
      !s.practice.every((t) => Number.isFinite(t) && t > 0 && t < 32))
  )
    throw Error('Повреждены длительности тактов');
  if (s.lineSync) {
    const p = s.lineSync.points;
    if (
      !Array.isArray(p) ||
      p.length > 1600 ||
      !p.every(
        (e, i) =>
          Number.isFinite(e.start) &&
          Number.isFinite(e.end) &&
          e.start >= 0 &&
          e.end > e.start &&
          (!i || e.start >= p[i - 1].start) &&
          Number.isInteger(e.row) &&
          score.rows[e.row]?.parts,
      )
    )
      throw Error('Повреждены метки строк');
  }
  if (
    s.unconfirmed !== undefined &&
    (!Array.isArray(s.unconfirmed) ||
      s.unconfirmed.length > score.chords.length ||
      !s.unconfirmed.every((i) => Number.isInteger(i) && score.chords[i]))
  )
    throw Error('Повреждены подсказки');
  if (!score.rows.length && !s.lab) throw Error('Вставьте текст или добавьте разметку');
  if (score.chords.length > 4000) throw Error('Слишком много аккордов');
  return s;
}
export async function restore(file, existing) {
  let bytes = 0,
    files,
    pack;
  try {
    files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (entry) => {
        bytes += entry.originalSize;
        if (bytes > 750 * 1024 * 1024) throw Error('Большой архив');
        return /^(songs\.json|audio\/[a-z0-9-]{1,60})$/i.test(entry.name);
      },
    });
    pack = JSON.parse(strFromU8(files['songs.json']));
  } catch {
    throw Error('Нужен ZIP из «Ладов» размером до 750 МБ');
  }
  if (pack.version !== 1 || !Array.isArray(pack.songs)) throw Error('Неверный формат копии');
  const ids = new Map(existing.map((s) => [s.id, s])),
    added = [];
  for (const raw of pack.songs) {
    const s = validate(raw);
    const old = ids.get(s.id);
    if (old && !s.audioName && JSON.stringify(old) === JSON.stringify(s)) continue;
    const data = files['audio/' + s.id];
    if (s.audioName && !data) throw Error('Пропущена запись ' + s.title);
    if (old) s.id = crypto.randomUUID();
    ids.set(s.id, s);
    added.push([s, s.audioName ? new Blob([data], { type: s.audioType || 'audio/mpeg' }) : null]);
  }
  if (portable) {
    for (const [s, b] of added) if (b) memory.set(s.id, b);
    return added.map((a) => a[0]);
  }
  const t = tx(true);
  for (const [s, b] of added) {
    t.songs.add(s);
    if (b) t.audio.add(b, s.id);
  }
  mark(
    t,
    added.map(([song]) => song.id),
  );
  await t.done;
  return added.map((a) => a[0]);
}
