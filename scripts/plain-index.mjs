import { readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { unzipSync } from 'fflate';
import { arrangements } from '../src/plain.js';
import { chart } from '../src/music.js';
const revision = 'e9a5ea15ac5cef41b82a93073097a8e87945c519';
const base = 'guitar-' + revision + '/chords/all/';
const archive = unzipSync(readFileSync('qa-output/sources/guitar.zip'), {
  filter: (f) => f.name.startsWith(base) && f.name.endsWith('.txt') && f.originalSize < 450000,
});
const grouped = {},
  decoder = new TextDecoder('utf-8', { fatal: true });
const selected = new Map();
for (const [file, bytes] of Object.entries(archive)) {
  const [letter, artist, song] = file.slice(base.length).split('/');
  let raw;
  try {
    raw = decoder.decode(bytes);
  } catch {
    continue;
  }
  const [best] = arrangements(raw);
  if (!best) continue;
  const charted = chart(best.body);
  const matches = charted.rows.filter(
    (r) => r.parts?.some((p) => p.chord) && r.parts.some((p) => /[а-яё]{2}/i.test(p.text)),
  );
  if (matches.length < 2 || charted.chords.length < 3 || charted.chords.length > 4000) continue;
  const key = artist + '/' + song;
  if (!selected.has(key) || selected.get(key).q < best.quality)
    selected.set(key, { q: best.quality, folder: letter + '/' + artist, title: song.slice(0, -4) });
}
for (const { folder, title } of selected.values()) (grouped[folder] ??= []).push(title);
if (selected.size < 8000) throw Error('Неполный архив');
console.log(Object.keys(archive).length, selected.size);
const payload = deflateRawSync(JSON.stringify(grouped), { level: 9 }).toString('base64');
writeFileSync('src/plain-index.json', JSON.stringify({ revision, size: selected.size, payload }) + '\n');
