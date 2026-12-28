import { load } from 'cheerio';
import { sourceURL, canon } from '../src/directory.js';
import { isChord, chart, normalize } from '../src/music.js';
const tidy = (x) =>
  String(x ?? '')
    .replaceAll('\u00a0', ' ')
    .replace(/\s+/g, ' ')
    .trim();
function check(ok, why = 'Источник изменил формат ответа') {
  if (!ok) throw Error(why);
}
function splitTitle(x) {
  const parts = tidy(x).split(/\s+[-–—]\s+/);
  return [parts.shift(), parts.join(' - ')];
}
export function parseHits(provider, raw) {
  const obj = JSON.parse(raw);
  if (provider === 'akk' && obj === 1) return { hits: [], skipped: 0 };
  const source = provider === 'my' ? obj.suggestions : obj;
  check(Array.isArray(source));
  const hits = [],
    seen = new Set();
  let skipped = 0,
    artistOnly = 0;
  for (const x of source) {
    let artist, title, id;
    if (provider === 'my') {
      id = x?.data?.url;
      [artist, title] = splitTitle(x?.value);
      if (x?.data?.group === 'Исполнители' || /^\/ru\/[\w-]+\/$/.test(id)) {
        artistOnly++;
        continue;
      }
    } else {
      if (x?.u === '' && x.a && x.au) {
        artistOnly++;
        continue;
      }
      artist = tidy(x?.a);
      title = tidy(x?.n);
      id = x?.u;
    }
    if (!id || !artist || !title) {
      skipped++;
      continue;
    }
    try {
      sourceURL(provider, id);
    } catch {
      skipped++;
      continue;
    }
    if (!seen.has(id)) hits.push({ artist, title, provider, id });
    seen.add(id);
  }
  check(!source.length || hits.length || artistOnly, 'Ни одну ссылку источника не удалось разобрать');
  return { hits, skipped, artistOnly };
}
function fromIgrai($, id) {
  const fav = $('#favBtn');
  const artist = fav.attr('data-a'),
    title = fav.attr('data-t');
  check(decodeURIComponent(fav.attr('data-u') || '') === '/' + id + '/', 'Адрес и песня не совпадают');
  const obj = JSON.parse($('#song-json').text());
  check(Array.isArray(obj.sections));
  const out = [];
  for (const sec of obj.sections) {
    if (sec.name) out.push('{c: ' + tidy(sec.name) + '}');
    for (const line of sec.lines) {
      let text = line.lyric ?? '';
      check(typeof text === 'string' && Array.isArray(line.chords));
      const width = text.length;
      for (const mark of [...line.chords].sort((a, b) => a.pos - b.pos).reverse()) {
        check(
          Number.isInteger(mark.pos) &&
            mark.pos >= 0 &&
            typeof mark.c === 'string' &&
            mark.c.length < 40,
        );
        const pos = Math.min(mark.pos, width);
        text = text.slice(0, pos) + '[' + mark.c + ']' + text.slice(pos);
      }
      out.push(text);
    }
  }
  return {
    artist,
    title,
    body: out.join('\n'),
    key: $('[data-basekey]').first().attr('data-basekey'),
    bpm:
      Number(
        $('dd')
          .text()
          .match(/(\d{2,3})\s*BPM/i)?.[1],
      ) || null,
  };
}
function fromAkk($) {
  const el = $('pre[itemprop="chordsBlock"]').first();
  check(el.length, 'Нет открытого блока с текстом и аккордами');
  el.find('br').replaceWith('\n');
  const body = el
    .text()
    .replaceAll('\u00a0', ' ')
    .replace(/\r/g, '')
    .replace(/^(\s*)(Вступление|Проигрыш|Кода|Припев):[ \t]+(?=[A-H])/gim, '$1{c: $2}\n')
    .replace(/^([ \t|A-H#b0-9msu]+?)\s+[-–]\s*\d+\s+раз[а-я]*\s*$/gim, '$1');
  const [artist, title] = splitTitle(
    $('title')
      .text()
      .split(/\. (?:Текст|Слова|Аккорды)/i)[0],
  );
  const key = $.root()
    .text()
    .match(/оригинальная тональность:\s*([a-hA-H][#b]?m?)(?:\.|\s)/i)?.[1];
  return { artist, title, key: key?.[0].toUpperCase() + (key?.slice(1) || ''), body: normalize(body) };
}
function fromMy($) {
  const [artist, title] = splitTitle($('h1.b-title--song').text());
  const node = $('.w-words__text[itemprop=text]').first();
  check(node.length, 'У этой версии нет доступного текста с аккордами');
  const lines = [];
  node.children().each((_, e) => {
    const row = $(e);
    if (row.hasClass('pline')) {
      const chunks = row.find('.c-subline');
      let txt = '';
      chunks.each((_, el) => {
        const part = $(el).children('.subline');
        const words = part.last().text().replaceAll('\u00a0', ' ');
        if (part.length === 2) {
          const marks = part.first().text().replaceAll('\u00a0', ' ');
          txt += normalize(marks + '\n' + words);
        } else txt += words;
      });
      lines.push(txt);
    } else {
      row.find('.b-accord__symbol').each((_, el) => $(el).replaceWith('[' + tidy($(el).text()) + ']'));
      lines.push(row.text().trim());
    }
  });
  return { artist, title, body: lines.join('\n') };
}
export function extract(provider, id, html) {
  const link = sourceURL(provider, id);
  check(
    !/just a moment\.\.\.|captcha challenge|Проверка браузера/i.test(html.slice(0, 1600)),
    'Сайт требует проверки в браузере',
  );
  const $ = load(html);
  const result = provider === 'ig' ? fromIgrai($, id) : provider === 'my' ? fromMy($) : fromAkk($);
  const score = chart(result.body);
  check(
    result.title &&
      result.artist &&
      result.body.length <= 150000 &&
      score.chords.length > 0 &&
      score.rows.some((row) => row.parts?.some((p) => canon(p.text).length > 2)),
    'В подборе не удалось подтвердить текст и аккорды',
  );
  return {
    ...result,
    artist: tidy(result.artist),
    title: tidy(result.title),
    key: result.key && isChord(result.key) ? result.key : score.chords[0].chord.split('/')[0],
    link,
  };
}
