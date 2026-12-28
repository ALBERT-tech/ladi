import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangement, draft, remainingHints } from '../src/variants.js';
import { chart, shift } from '../src/music.js';
import { withSuggestions } from '../src/verses.js';
import { merge, checkCloud, sharedSong, exchange } from '../src/cloud.js';
import demos from '../src/demos.js';

const song = {
  ...demos[0],
  id: crypto.randomUUID(),
  title: 'Мой тест',
  demo: false,
  verseHints: true,
  shift: 2,
  body: '# заметка\n{artist: Учебная группа}\n{c: Куплет 1}\n[Am]Синие [F]волны\n[C]Тёплый [G]вечер\n\n{c: Куплет 2}\nЗвонкие струны\nЗвёздный берег',
};
const showAll = (s) => {
  const { base, plan } = arrangement(s);
  return withSuggestions(base, plan, true);
};
const change = { row: 4, part: 0, from: 'Bm', to: 'D/F#' };

test('Правка относится к одному аккорду. Остальные подсказки можно скрыть', () => {
  const edited = draft(song, change);
  assert.notEqual(edited.id, song.id);
  assert.ok(edited.fav && edited.personal);
  assert.equal(edited.originalId, song.id);
  assert.equal(edited.unconfirmed.length, 3);
  assert.equal(arrangement(edited).base.chords.length, 5);
  assert.equal(showAll(edited).chords.length, 8);
  assert.equal(shift(showAll(edited).chords[4].chord, edited.shift), 'D/F#');
  assert.equal(showAll(song).chords[4].chord, 'Am');
  assert.match(edited.body, /^# заметка\n\{artist: Учебная группа\}/);
  const hidden = { ...edited, verseHints: false };
  const removed = draft(hidden, { ...change, from: 'D/F#', to: '' });
  assert.equal(removed.id, edited.id);
  assert.equal(showAll(removed).chords.length, 7);
  assert.equal(removed.unconfirmed.length, 3);
  assert.equal(removed.verseHints, false);
  assert.throws(() => draft(edited, change), /изменился/);
});
test('Перенос аккорда вручную меняет только его пометку', () => {
  const copy = draft(song);
  const next = copy.body.replace('[Am]Звонкие', 'Звон[Am]кие');
  const remaining = remainingHints(copy, chart(next));
  assert.deepEqual(remaining, [5, 6, 7]);
  assert.deepEqual(remainingHints(copy, chart('[D]Строка перед куплетом\n' + next)), [6, 7, 8]);
  assert.equal(arrangement({ ...copy, body: next, unconfirmed: remaining }).base.chords[4].chord, 'Am');
});
test('Вариант с аккордами не присваивает точные метки исходника', () => {
  const timed = {
    ...song,
    body: '[00:02.30][G]Строка [00:03.40][C]с временем',
    lab: '0 2 G\n2 3 C',
    cueMap: [0, 1],
  };
  const copy = draft(timed);
  assert.equal(copy.lab, undefined);
  assert.equal(copy.cueMap, undefined);
  assert.equal(copy.body, '[G]Строка [C]с временем');
  assert.equal(chart(timed.body).chords[0].time, 2.3);
});
test('В облако не попадают файлы аудио, их имена и поля вне схемы', () => {
  const clean = sharedSong({
    ...song,
    audioName: 'demo.wav',
    audioType: 'audio/wav',
    privateField: 'do not send',
  });
  assert.equal(clean.audioName, undefined);
  assert.equal(clean.audioType, undefined);
  assert.equal(clean.privateField, undefined);
  assert.equal(clean.body, song.body);
});
const revision = crypto.randomUUID(),
  cloudId = crypto.randomUUID();
const remote = { format: 1, id: cloudId, entries: [{ id: song.id, rev: revision, song }] };
const state = () => ({
  songs: new Map([[song.id, { ...song, title: 'Личная версия' }]]),
  heads: new Map([[song.id, revision]]),
  dirty: new Map([[song.id, crypto.randomUUID()]]),
});
test('Офлайн-правка и удаление на другом устройстве не теряют вариант. Повтор безопасен', () => {
  const local = state();
  const deleted = { ...remote, entries: [{ id: song.id, rev: crypto.randomUUID(), song: null }] };
  const both = merge(deleted, local);
  assert.equal(both.conflicts, 1);
  assert.equal(both.data.entries[0].song, null);
  assert.ok(both.data.entries[1].song.title.startsWith('Личная версия'));
  assert.equal(merge(both.data, local).write, false);
  const removing = state();
  removing.songs.clear();
  assert.equal(merge(remote, removing).data.entries[0].song, null);
});
test('Некорректная копия отклоняется до перезаписи', () => {
  assert.throws(() => checkCloud({ ...remote, format: 2 }));
  assert.throws(() => checkCloud({ ...remote, entries: [...remote.entries, ...remote.entries] }));
  assert.throws(() => checkCloud({ ...remote, entries: [{ ...remote.entries[0], song: undefined }] }));
  assert.throws(() =>
    checkCloud({
      ...remote,
      entries: [{ ...remote.entries[0], song: { ...song, unconfirmed: [500] } }],
    }),
  );
});
test('Если версия на сервере изменилась во время сохранения, читаем её ещё раз', async (t) => {
  const account = { user: 'mocktest', id: cloudId, token: 'example' };
  let attempts = 0,
    reads = 0;
  t.mock.method(globalThis, 'fetch', async (url, params) => {
    if (params.method === 'PUT') {
      attempts++;
      assert.equal(params.headers['If-Match'], '"rev' + attempts + '"');
      return new Response('', { status: attempts === 1 ? 412 : 200 });
    }
    reads++;
    const current = structuredClone(remote);
    if (reads > 1) current.entries[0].rev = crypto.randomUUID();
    return new Response(JSON.stringify(current), { headers: { ETag: '"rev' + reads + '"' } });
  });
  const result = await exchange(account, state());
  assert.equal(attempts, 2);
  assert.equal(result.data.entries.length, 2);
});
