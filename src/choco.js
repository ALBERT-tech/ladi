import midi from './lmd.json' with { type: 'json' };
import archive from './choco.json' with { type: 'json' };
import { inflateSync } from 'fflate';
import { parseLab } from './music.js';

const byId = new Map(archive.data.map((r) => [r[0], r]));
export const midiURL = 'https://huggingface.co/datasets/ohollo/lmd_chords';
export const practiceClips = midi.map(({ id, title, artist, duration }) => ({
  id,
  title,
  artist,
  duration,
  provider: 'midi',
}));
export function midiClip(id) {
  const track = midi.find((x) => x.id === id);
  if (!track) throw Error('Нет этой учебной партии');
  const { title, artist, duration, lab } = track;
  return {
    title,
    artist,
    referenceSeconds: duration,
    lab,
    body: '',
    noKey: true,
    labName: id + '.lab',
    midiPractice: true,
    collection: 'LMD Chords',
  };
}
export const collectionURL = 'https://github.com/smashub/choco/releases/tag/v1.0.0';
export const collections = {
  isophonics: 'Isophonics',
  uspop2002: 'USPop 2002',
  billboard: 'McGill Billboard',
  'robbie-williams': 'Robbie Williams',
  'rwc-pop': 'RWC Pop',
};
export const recordings = archive.data.map(([id, title, artist, album, duration]) => ({
  id,
  title,
  artist,
  album,
  duration,
  provider: 'choco',
}));
const hits = [
  'Wonderwall',
  'Smells Like Teen Spirit',
  'Karma Police',
  'Nothing Else Matters',
  'Bohemian Rhapsody',
  'Yesterday',
  'We Will Rock You',
  'Let It Be',
  'Angels',
  'Every Breath You Take',
  "Don't Stop Me Now",
  'Hey Jude',
];
function place(row) {
  const i = hits.indexOf(row.title);
  return i < 0 ? hits.length : i;
}
recordings.sort(
  (a, b) => place(a) - place(b) || a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title),
);
export function recording(id) {
  const entry = byId.get(id);
  if (!entry) throw Error('Файл разметки не найден');
  const [, title, artist, album, referenceSeconds, encoded] = entry;
  const bytes = inflateSync(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)));
  let cursor = 0,
    last = 0;
  function integer() {
    let out = 0;
    for (let n = 0; n < 28 && cursor < bytes.length; n += 7) {
      const b = bytes[cursor++];
      out |= (b & 127) << n;
      if (b < 128) return out;
    }
    throw Error('Ошибка чтения разметки');
  }
  const lines = [];
  while (cursor < bytes.length) {
    const start = last + integer(),
      end = start + integer(),
      chord = archive.labels[integer()];
    lines.push([start / 1000, end / 1000, chord].join(' '));
    last = end;
  }
  const lab = lines.join('\n');
  parseLab(lab);
  return {
    title,
    artist,
    body: '',
    noKey: true,
    lab,
    labName: id + '.lab',
    referenceSeconds,
    referenceAlbum: album,
    collection: collections[id.split('_')[0]],
  };
}
