import { isChord } from './music.js';
const latin = { А: 'A', В: 'B', С: 'C', Е: 'E', Н: 'H', Д: 'D', а: 'a', с: 'c', е: 'e', м: 'm', ь: 'b' };
function name(raw, german) {
  const n = raw
    .replace(/[АВСЕНДасемь]/g, (c) => latin[c])
    .replace(/([A-H])m([#b])/g, '$1$2m')
    .replace(/(^|\/)B(?![b#])/g, german ? '$1Bb' : '$1B')
    .replace(/(^|\/)H/g, '$1B')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b');
  return n.length < 22 && isChord(n) ? n : null;
}
function parseVariant(block) {
  const german = /(?:^|[\s</])(?:H|Н)(?=[m#b0-9\s>/]|$)/m.test(block);
  const out = [];
  let pending = [],
    linked = 0,
    words = 0,
    tabs = 0,
    omitted = 0;
  const flush = () => {
    if (pending.length) out.push(pending.map((c) => '[' + c.ch + ']').join(' '));
    pending = [];
  };
  const marks = (s) =>
    Array.from(s.matchAll(/[A-HАВСЕНД][a-zA-Zа-яё\d#♯♭+°/()-]*/gu), (m) => ({
      i: m.index,
      ch: name(m[0], german),
    })).filter((c) => c.ch);
  const section = (s) => out.push('{c: ' + s + '}');
  for (const line of block.split('\n')) {
    if (!line.trim()) {
      flush();
      if (out.at(-1)) out.push('');
      continue;
    }
    const fields = line.match(/^([^\t]*)\t+([\s\S]*)$/);
    const tag = fields ? fields[1].trim() : '';
    const raw = (fields ? fields[2] : line).replace(/\t/g, '    ').trimEnd();
    if (tag === '!' || /^!/.test(raw)) {
      const ref = raw.match(/^(Припев|Проигрыш|Вступление|Кода|Chorus)(?:\s.*)?$/i);
      if (ref) {
        flush();
        section(raw.slice(0, 55));
      }
      continue;
    }
    if (/[-=_]{3,}|^\s*\[?[eEhHABGD1-6]\s*\||\d+[hp/]\d+[-|]/.test(raw)) {
      tabs++;
      continue;
    }
    if (tag === '>' || (!fields && raw.startsWith('>'))) {
      flush();
      const row = raw.replace(/^>\s*/, '').replace(/[\s(]+\d+\s*(раз|р\.|x).*/i, '');
      pending = marks(row);
      if (!pending.length) omitted++;
      continue;
    }
    const label = tag
      .replace(/:$/, '')
      .replace(/[poaeyxc]/g, (c) => ({ p: 'р', o: 'о', a: 'а', e: 'е', y: 'у', x: 'х', c: 'с' })[c]);
    const num = tag.match(/^\((\d+)\)$/);
    if (num) section('Куплет ' + num[1]);
    else if (/^(?:припев|вступление|куплет|проигрыш|переход|концовка|кода|бридж|соло)/i.test(label))
      section(label);
    else if (/^(intro|chorus|verse|solo|bridge)/i.test(tag)) section(tag.replace(/:$/, ''));
    let text = raw;
    if (/<[^<>]+>/.test(raw)) {
      text = raw.replace(/<([^<>]+)>/g, (all, inside) => {
        const arr = marks(inside);
        return arr.length ? arr.map((c) => '[' + c.ch + ']').join(' ') : '';
      });
    }
    if (!/[а-яё]{2}|[a-z]{3}/i.test(text.replace(/\[[^\]]+\]/g, ''))) {
      if (/\[[A-H]/.test(text)) {
        flush();
        out.push(text.trim());
      }
      continue;
    }
    if (/https?:|@|^(\s*[\[(].*[\])]\s*$)/i.test(text) && !/\[[A-H]/.test(text)) continue;
    if (text.length > 500) continue;
    if (pending.length) {
      const width = text.length;
      for (const m of pending.reverse()) {
        let pos = Math.min(m.i, width);
        if (pos === 1 && /^\p{L}\p{L}/u.test(text)) pos = 0;
        text = text.slice(0, pos) + '[' + m.ch + ']' + text.slice(pos);
      }
      pending = [];
    }
    if (/\[[A-H]/.test(text)) linked++;
    words++;
    out.push(text.trim());
  }
  flush();
  return {
    body: out.join('\n').trim(),
    quality: Math.min(linked, 14) * 3 + Math.min(words, 24) * 0.45 - omitted * 3 - Math.min(25, tabs),
    words,
    linked,
  };
}
// Archive sheets contain independent arrangements separated by a single dash.
export function arrangements(raw) {
  const list = raw
    .replace(/^\uFEFF/, '')
    .replace(/\r/g, '')
    .split(/^\s*-\s*$/m);
  list[0] = list[0].split('\n').slice(2).join('\n');
  return list
    .map(parseVariant)
    .filter((x) => x.words >= 3 && x.linked >= 2 && x.body.length < 120000)
    .sort((a, b) => b.quality - a.quality);
}
