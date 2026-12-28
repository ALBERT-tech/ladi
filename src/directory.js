import { inflateSync, strFromU8 } from 'fflate';
import { recordings, practiceClips, collectionURL, midiURL } from './choco.js';
import archive from './plain-index.json' with { type: 'json' };
import { tracks } from './timed.js';
import info from './ru-index.json' with { type: 'json' };
export const names = {
  plain: 'Песенник',
  choco: 'ChoCo',
  midi: 'Учебные MIDI',
  ig: 'Играй сразу',
  my: 'MyChords',
  akk: 'Аккордус',
  band: 'Снежная музыка',
  lab: 'Isophonics',
  live: 'Chordify',
  lrc: 'LRCLIB',
};
export const stats = {
  plain: archive.size,
  size: info.size,
  artists: info.artists,
  date: info.date,
  band: info.band.length,
};
export const canon = (s) =>
  String(s || '')
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[^a-z0-9а-я]+/g, ' ')
    .trim();
const artists = {
  ддт: 'ДДТ',
  'би-2': 'Би-2',
  'наутилус-помпилиус': 'Наутилус Помпилиус',
  'король-и-шут': 'Король и Шут',
  'агата-кристи': 'Агата Кристи',
  'сектор-газа': 'Сектор Газа',
  пилот: 'Пилот',
  'машина-времени': 'Машина времени',
  чиж: 'Чиж & Co',
  кино: 'Кино',
  'гражданская-оборона': 'Гражданская Оборона',
  'мумий-тролль': 'Мумий Тролль',
  'the-beatles': 'The Beatles',
  lumen: 'Lumen',
  браво: 'Браво',
  звери: 'Звери',
  'б-2': 'Би-2',
};

const cap = (s) => s[0].toUpperCase() + s.slice(1).replaceAll('-', ' ');
let local, valid;
const available = new Set();
const featured = [
  'Кино/Кукушка',
  'Сплин/Выхода нет',
  'ДДТ/Что такое осень',
  'Король и Шут/Лесник',
  'Кино/Группа крови',
  'Земфира/Хочешь',
  'Кино/Звезда по имени Солнце',
  'Наутилус Помпилиус/Я хочу быть с тобой',
  'Агата Кристи/Как на войне',
  'Кино/Пачка сигарет',
  'Сектор Газа/Лирика',
  'Би2/Полковнику никто не пишет',
  'Ария/Беспечный ангел',
  'Звери/Районы кварталы',
  'Чайф/Бутылка кефира',
  'Кино/Апрель',
  'Король и Шут/Проклятый старый дом',
  'Сплин/Романс',
  'ДДТ/В последнюю осень',
];
export function archiveURL(id) {
  init();
  if (!available.has(id)) throw Error('Неизвестный адрес подбора');
  return (
    'https://raw.githubusercontent.com/alexen/guitar/' +
    archive.revision +
    '/chords/all/' +
    id.split('/').map(encodeURIComponent).join('/') +
    '.txt'
  );
}

function init() {
  if (local) return;
  local = [];
  valid = new Set();
  const plain = JSON.parse(
    strFromU8(inflateSync(Uint8Array.from(atob(archive.payload), (c) => c.charCodeAt(0)))),
  );
  for (const [folder, titles] of Object.entries(plain)) {
    const artist = folder.split('/')[1].replace(/^Би2$/, 'Би-2');
    for (const title of titles) {
      const id = folder + '/' + title;
      available.add(id);
      local.push({ artist, title, id, provider: 'plain', text: canon(artist + ' ' + title) });
    }
  }
  const bands = JSON.parse(
    strFromU8(inflateSync(Uint8Array.from(atob(info.payload), (c) => c.charCodeAt(0)))),
  );
  for (const [a, titles] of Object.entries(bands)) {
    const artist = artists[a] || cap(a);
    for (const t of titles) {
      const id = a + '/' + t;
      valid.add(id);
      local.push({ artist, title: cap(t), id, provider: 'ig', text: canon(a + ' ' + t) });
    }
  }
  for (const row of [...recordings, ...practiceClips])
    local.push({ ...row, text: canon(row.artist + ' ' + row.title) });
  for (const [id, title, artist] of info.band)
    local.push({ id, title, artist, provider: 'band', text: canon(artist + ' ' + title) });
}
export function normalizeQuery(value) {
  return canon(value)
    .replace(/(^| )(?:виктор цой|в цой|цой|kino|tsoi)(?= |$)/g, '$1кино')
    .replace(/(^| )(?:киш|ки ш)(?= |$)/g, '$1король и шут')
    .replace(/^ддт группа /, 'ддт ')
    .replace(/^группа кино(?= |$)/u, 'кино')
    .replace(/^би2(?= |$)/, 'би 2')
    .replace(/^ddt(?= |$)/, 'ддт')
    .replace(/^splin(?= |$)/, 'сплин')
    .replace(/^наутилус(?= |$)(?! помпилиус)/, 'наутилус помпилиус')
    .replace(/^(?:группа )?кино кино(?= |$)/, 'кино');
}
export function sourceURL(provider, id) {
  const x = String(id);
  if (provider === 'choco' && recordings.some((r) => r.id === id)) return collectionURL;
  if (provider === 'midi' && practiceClips.some((r) => r.id === id)) return midiURL;
  if (provider === 'plain')
    return archiveURL(id).replace(
      'raw.githubusercontent.com/alexen/guitar/',
      'github.com/alexen/guitar/blob/',
    );
  if (provider === 'ig') {
    init();
    if (valid.has(x)) return 'https://xn--80aahsbi1ccix.xn--p1ai/' + x + '/';
  }
  if (provider === 'akk' && /^[a-z0-9_-]+\/[a-z0-9_-]+$/i.test(x))
    return 'https://akkordus.ru/songwriter/' + x;
  if (provider === 'my' && /^\/ru\/[\w-]+\/\d+-[\w-]+\.html$/i.test(x))
    return 'https://mychords.net' + x;
  if (provider === 'band' && info.band.some((b) => b[0] === x))
    return 'https://music.sneznyj.com/songs/' + x + '/';
  throw Error('Нет проверенной ссылки на этот подбор');
}
export function rank(row, query) {
  const q = normalizeQuery(query),
    text = row.text || canon(row.artist + ' ' + row.title);
  if (!q || !q.split(' ').every((t) => text.includes(t))) return 0;
  const a = canon(row.artist),
    t = canon(row.title);
  if (text === q || t + ' ' + a === q) return 120;
  if (t === q) return 110;
  if (a === q) return 91;
  if (q.split(' ').every((word) => text.split(' ').includes(word))) return 80;
  return text.startsWith(q) ? 65 : 40;
}
export function searchLocal(raw, mode = 'timed') {
  init();
  const q = normalizeQuery(raw),
    words = q.split(' ');
  if (!q && mode === 'choco') return recordings;
  if (!q && mode === 'midi') return practiceClips;
  if (!q && mode === 'plain') {
    const all = local.filter((x) => x.provider === 'plain');
    const top = featured.map((path) => all.find((x) => x.id.endsWith('/' + path))).filter(Boolean);
    return [...top, ...all.filter((x) => !top.includes(x))];
  }
  if (!q)
    return Object.keys(tracks)
      .map((id) => local.find((x) => x.id === id && x.provider === 'ig'))
      .filter(Boolean);
  return local
    .filter((r) => words.every((w) => r.text.includes(w)))
    .map((r) => ({ ...r, rank: rank(r, q) + (r.provider === 'plain' ? 9 : 0) }))
    .sort(
      (a, b) =>
        b.rank - a.rank ||
        Number(!!tracks[b.id]) - Number(!!tracks[a.id]) ||
        a.title.localeCompare(b.title, 'ru'),
    );
}
