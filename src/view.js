import { icon, cover, esc, diagram } from './art.js';
import { shift, formatTime } from './music.js';
export const $ = (s) => document.querySelector(s);
export const all = (s) => [...document.querySelectorAll(s)];
export function button(action, symbol, label, cls = '', size = 19, show = false) {
  return `<button type="button" class="${show ? 'btn' : 'iconbtn'} ${cls}" data-action="${action}" title="${esc(label)}" aria-label="${esc(label)}">${icon(symbol, size)}${show ? '<span>' + esc(label) + '</span>' : ''}</button>`;
}
export function side(portable = false) {
  $('#library').innerHTML =
    `<div class="brand"><img src="./pick.svg" alt="">Лады${portable ? '' : '<button id="profile" data-action="profile" aria-label="Войти в аккаунт">' + icon('CircleUserRound', 18) + '<span>Войти</span></button>'}${button('library', 'PanelLeftClose', 'Свернуть библиотеку', 'quiet', 21)}</div>
 <div class="libmain">
 <div class="finderBar">${button('findSongs', 'Search', 'Найти песню', 'primary add', 20, true)}${button('new', 'Plus', 'Добавить песню', 'newBlank', 21)}</div>
 <div class="search">${icon('Search', 18)}<input type="search" id="search" aria-label="Поиск песен" placeholder="В моём песеннике"></div>
 <div class="tabs"><button class="selected" data-action="all">Все песни <small id="count"></small></button><button data-action="favs">${icon('Heart', 16)} Избранное</button></div>
 </div>
 <div id="songs"></div>
 <div class="libbottom">
 <button class="btn flat catalogBtn" data-action="catalog">${icon('ListMusic', 20)}<span>Beatles и Queen</span><small>200</small></button>
 ${button('backup', 'HardDriveDownload', 'Данные и копии', 'flat', 20, true)}
 ${button('help', 'CircleHelp', 'Как пользоваться', 'flat', 20, true)}
 <button id="offline" data-action="backup">${icon('CloudOff', 17)}Проверяю офлайн-доступ</button>
 </div>`;
}
export function list(songs, active, fav) {
  const q = $('#search').value.toLowerCase().trim();
  $('#count').textContent = songs.length;
  for (const b of all('.tabs button'))
    b.classList.toggle('selected', fav === (b.dataset.action === 'favs'));
  const shown = songs.filter(
    (s) =>
      (!fav || s.fav) &&
      (!q || [s.artist, s.title, s.body.replace(/\[.*?\]/g, '')].join(' ').toLowerCase().includes(q)),
  );
  $('#songs').innerHTML =
    shown
      .map(
        (s) =>
          `<button class="track ${s.id === active ? 'chosen' : ''}" data-song="${s.id}" ${s.id === active ? 'aria-current="true"' : ''}>${cover(s)}<span class="truncate"><strong>${esc(s.title)}</strong><small>${esc(s.artist || 'Моя песня')}</small></span>${s.id === active ? icon('AudioLines', 19, 'orange') : s.fav ? icon('Heart', 15, 'loved') : ''}</button>`,
      )
      .join('') ||
    '<p class="empty">' +
      (q
        ? 'В песеннике совпадений нет. <button data-action="findSongs">Найти на сайтах →</button>'
        : fav
          ? 'Нажмите на сердечко у песни, чтобы добавить её сюда.'
          : 'Добавьте первую песню') +
      '</p>';
  if (q && shown.length)
    $('#songs').insertAdjacentHTML(
      'afterbegin',
      '<button class="catalogShortcut" data-action="findSongs">' +
        icon('Search', 17) +
        ' Найти в каталоге →</button>',
    );
}
export function header(s) {
  $('#head').innerHTML =
    `<div class="mobileHead">${button('library', 'Menu', 'Открыть песни')}<span>Лады</span>${button('findSongs', 'Search', 'Найти песню', 'topFind', 18, true)}${button('new', 'Plus', 'Новая песня')}${button('focus', 'Minimize2', 'Выйти из режима игры', 'exitFocus')}</div>
 <div class="headline">${button('library', 'PanelLeftOpen', 'Показать библиотеку', 'unfold')} ${cover(s, 'album')}
 <div class="heading"><div class="byline">${esc(s.artist || 'Моя песня')}${s.demo ? '<span class="tag">Демо</span>' : s.personal ? '<span class="tag">Мой</span>' : ''}</div>
 <h1>${esc(s.title)}</h1>
 <button class="tempo" data-action="edit">${icon('Music2', 16)} ${s.lab ? 'LAB' : s.lineSync ? 'LRC' : s.bpm + ' BPM'} <i></i>${s.audioName ? 'Запись' : s.lab ? 'По разметке' : 'Гитара'}</button></div>
 <div class="tools">${button('heart', 'Heart', s.fav ? 'Убрать из избранного' : 'В избранное', s.fav ? 'loved' : '', 21)}
 ${button('edit', 'Pencil', 'Изменить песню')}
 ${button('focus', 'Maximize2', 'Режим игры', 'expand')}
 ${button('more', 'Ellipsis', 'Ещё', '', 22)}</div></div>`;
}
export function toolbar(s) {
  $('#toolbar').innerHTML =
    `<div class="control"><span>${s.noKey ? 'Сдвиг' : 'Тональность'}</span><div class="stepper">${button('lower', 'Minus', 'На полтона ниже', '', 16)}<button data-action="reset" title="Исходная тональность" class="key">${s.noKey ? (s.shift > 0 ? '+' : '') + s.shift : esc(shift(s.key, s.shift))}</button>${button('raise', 'Plus', 'На полтона выше', '', 16)}</div></div>
 <div class="divider"></div>
 <div class="control"><span>Текст</span><div class="stepper textsize"><button data-action="smaller" aria-label="Уменьшить текст">А−</button><button data-action="bigger" aria-label="Увеличить текст">А+</button></div></div>
 <div class="divider"></div>
 <button class="scroll-switch" data-action="auto" aria-pressed="false" aria-label="Автопрокрутка">${icon('ChevronsDown', 19)}<span>Автопрокрутка</span><b></b></button>
 ${button('sync', 'Timer', 'Разметка', 'flat mark', 18, true)}
 ${button('mobileChords', 'Guitar', 'Аккорды', 'mobileChordButton', 19)}`;
}
export function hintToggle(count, checked, id) {
  if (!count) return '';
  return (
    '<label class="verseOption"><input type="checkbox" id="' +
    id +
    '" ' +
    (checked ? 'checked' : '') +
    '><span>Аккорды по образцу <small>' +
    (checked ? 'Могут быть ошибки' : 'Подсказать в других куплетах') +
    '</small></span><b class="approx" aria-hidden="true">≈</b></label><button class="jumpHint" type="button" ' +
    (checked ? '' : 'hidden') +
    ' title="К первой подсказке">Показать ↓</button>' +
    (id === 'verseHints'
      ? '<button class="editDraft" type="button" data-action="variant" ' +
        (checked ? '' : 'hidden') +
        '>' +
        icon('Pencil', 15) +
        '<span>Свой вариант</span></button>'
      : '')
  );
}
export function textRows(s, score, preview = false) {
  let body = '',
    verse = 0;
  for (const [index, row] of score.rows.entries()) {
    if (row.label !== undefined) {
      body += '<h3>' + esc(row.label) + '</h3>';
      continue;
    }
    const has = row.parts.some((p) => p.chord);
    body +=
      '<div data-row="' +
      index +
      '" class="line ' +
      (has ? 'hasChords' : '') +
      (row.breakBefore ? ' stanza' : '') +
      '">';
    for (const [partIndex, p] of row.parts.entries()) {
      const label = p.chord ? shift(p.chord, s.shift) : '';
      const attrs = p.inferred
        ? 'class="chord inferred" title="По образцу другого куплета. Возможна ошибка" aria-label="Примерный аккорд ' +
          esc(label) +
          '"'
        : 'class="chord"';
      body +=
        '<span class="syllable"' +
        (label ? ' data-label="' + esc(label) + '"' : '') +
        '>' +
        (p.chord
          ? preview
            ? '<b ' + attrs + '>' + esc(label) + '</b>'
            : '<button ' +
              attrs +
              ' data-part="' +
              partIndex +
              '"' +
              (p.i != null ? ' data-at="' + p.i + '"' : '') +
              ' data-chord="' +
              esc(label) +
              '">' +
              esc(label) +
              '</button>'
          : '') +
        esc(p.text) +
        (p.chord && !p.text.trim() ? '&nbsp;' : '') +
        '</span>';
    }
    body += '</div>';
    verse++;
  }
  return { body, verse };
}
export function lyrics(s, score, timeline) {
  let { body, verse } = textRows(s, score);
  const hints = [];
  if (s.collection && s.lab)
    hints.push(
      s.midiPractice
        ? 'Учебная разметка MIDI. Время может отличаться от оригинала.'
        : s.collection +
            ' · ' +
            formatTime(s.referenceSeconds) +
            (s.referenceAlbum ? ' · ' + s.referenceAlbum : '') +
            (s.audioName ? '' : ' · Прикрепить запись'),
    );
  if (s.sourcePath && !s.audioName)
    hints.push('Разметка Isophonics. Прикрепите свою запись для игры под оригинал.');
  if (s.audioName && s.shift)
    hints.push('Тональность записи не меняется. Нажмите на тональность, чтобы сбросить сдвиг.');
  if (s.cueMap && s.lab && !s.audioName)
    hints.push('Таймкоды аккордов · ' + formatTime(s.referenceSeconds) + '. Прикрепить запись');
  if (s.practice && !s.audioName)
    hints.push('Учебная партия по тактам. Синхронизация с оригиналом не задана.');
  if (s.audioName && !timeline.exact)
    hints.push(
      s.lineSync
        ? 'Подсветка по строкам LRCLIB · ' +
            formatTime(s.lineSync.duration) +
            ' · ' +
            s.lineSync.points.length +
            ' совпадений'
        : 'Запись без меток. Настроить синхронизацию',
    );
  if (s.lineSync && !s.audioName && !s.lab)
    hints.push('Метки строк · ' + formatTime(s.lineSync.duration) + '. Прикрепить запись');
  if (s.lab && !timeline.matched && verse)
    hints.push('Подсказки идут по LAB. Порядок аккордов в тексте отличается.');
  if (!verse && timeline.events.length)
    body =
      '<h3>Разметка записи</h3><div class="timeline">' +
      timeline.events
        .map(
          (e, i) =>
            '<button data-cue="' +
            i +
            '"><small>' +
            formatTime(e.start) +
            '</small>' +
            esc(shift(e.chord, s.shift)) +
            '</button>',
        )
        .join('') +
      '</div>';
  $('#sheet').style.setProperty('--scale', s.zoom * 2 + 'px');
  $('#sheet').innerHTML =
    (hints.length
      ? '<button class="note" data-action="' +
        ((s.sourcePath || s.lineSync || s.cueMap || s.collection) && !s.audioName ? 'audio' : 'sync') +
        '">' +
        icon('Info', 17) +
        esc(hints.join(' ')) +
        '</button>'
      : '') + body;
}
export function cards(s, score, timeline) {
  return [...new Set([...timeline.events, ...score.chords].map((e) => shift(e.chord, s.shift)))];
}
export function diagramGrid(keys) {
  return keys
    .map(
      (k) =>
        '<button class="diagram" data-chord="' +
        esc(k) +
        '"><strong class="' +
        (k.length > 6 ? 'longName' : '') +
        '">' +
        esc(k) +
        '</strong>' +
        diagram(k) +
        '</button>',
    )
    .join('');
}
export function rail(keys) {
  $('#rail').innerHTML = keys.length
    ? `<section class="chordbox">
 <div class="railTitle"><h2>Аккорды</h2><span>${keys.length}</span>${button('mobileChords', 'Maximize2', 'Все аппликатуры', 'quiet', 17)}</div>
 <div class="grid">${diagramGrid(keys)}</div>
 <div class="railfoot">${icon('MousePointerClick', 16)}Нажмите на аккорд для разбора</div></section>`
    : '';
}
export function transport(s, speed, volume) {
  $('#transport').innerHTML =
    `<button class="source" data-action="audio" aria-label="Выбрать аудиозапись">
 ${cover(s)}<span class="truncate"><strong>${esc(s.title)}</strong><small>${esc(s.audioName || 'Гитарная партия')} ${icon('ChevronDown', 13)}</small></span></button>
 <div class="playback">${button('prev', 'SkipBack', 'Предыдущий аккорд', 'solid', 18)}
 ${button('play', 'Play', 'Играть', 'play solid', 24)}
 ${button('next', 'SkipForward', 'Следующий аккорд', 'solid', 18)}</div>
 <div class="scrub"><time id="elapsed">0:00</time><div class="wave"><canvas></canvas><input id="seek" aria-label="Перемотка" type="range" min="0" max="1" value="0" step=".001"></div><time id="total">0:00</time></div>
 <div class="playerTools"><button data-action="speed" class="speed">${speed}×</button><div class="vol">${button('mute', volume ? 'Volume2' : 'VolumeX', 'Громкость', '', 20)}<input type="range" aria-label="Уровень громкости" min="0" max="1" step=".01" id="volume" value="${volume}"></div>
 ${button('audio', 'FileMusic', s.audioName ? 'Запись' : 'Моё аудио', 'filebtn', 18, true)}</div>`;
}
export function wave(progress, events, total, audio) {
  const c = $('.wave canvas');
  if (!c) return;
  const w = c.clientWidth,
    h = c.clientHeight;
  const scale = Math.min(2, window.devicePixelRatio || 1),
    width = Math.round(w * scale);
  if (!width) return;
  if (c.width !== width || c.height !== Math.round(h * scale)) {
    c.width = width;
    c.height = Math.round(h * scale);
  }
  const g = c.getContext('2d');
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, w, h);
  // Chord attacks and their decay for the practice part. A plain seek bar for recordings.
  if (audio) {
    g.fillStyle = '#575755';
    g.fillRect(0, h / 2 - 2, w, 4);
    g.fillStyle = '#ff754f';
    g.fillRect(0, h / 2 - 2, w * progress, 4);
    for (const e of events) {
      g.fillStyle = '#989895';
      g.fillRect((e.start / total) * w, h / 2 - 5, 1, 10);
    }
  } else {
    let j = 0;
    for (let x = 1; x < w; x += 4) {
      const t = (x / w) * total;
      while (j < events.length && events[j].end <= t) j++;
      const e = events[j],
        phase = e ? (t - e.start) / (e.end - e.start) : 0;
      const amp =
        e && phase >= 0
          ? 0.22 +
            (0.36 + 0.52 * Math.abs(Math.sin(x * 5.1))) * (0.4 + 0.56 * Math.abs(Math.cos(phase * 5)))
          : 0.12;
      const a = Math.round((amp * (h - 5)) / 2);
      g.fillStyle = x <= w * progress ? '#ff7850' : '#929290';
      g.beginPath();
      g.moveTo(x, h / 2 - a);
      g.lineTo(x, h / 2 + a);
      g.lineWidth = 2.2;
      g.lineCap = 'round';
      g.strokeStyle = g.fillStyle;
      g.stroke();
    }
  }
  if (progress > 0) {
    g.fillStyle = '#ff7650';
    g.fillRect(w * progress - 1, 2, 2, h - 4);
  }
}
