import { icon, esc } from './art.js';
import { recordings, practiceClips, recording, midiClip } from './choco.js';
import { arrangements } from './plain.js';
import { suggestions, withSuggestions } from './verses.js';
import { button, $, all, textRows, hintToggle } from './view.js';
import { archiveURL, normalizeQuery, rank, stats, sourceURL, names, searchLocal } from './directory.js';
import { tracks, timedURL } from './timed.js';
import { chart, formatTime, parseLab } from './music.js';
import { matchLines, study } from './sync-lines.js';
import { portable } from './store.js';
import { player } from './sound.js';

const localAPI =
  !portable && ['127.0.0.1', 'localhost'].includes(location.hostname) && location.port === '4180';

const ext = (url, title) =>
  '<a target="_blank" rel="noopener noreferrer" href="' + esc(url) + '">' + esc(title) + ' ↗</a>';
const marker = (type, label) => '<span class="marker ' + type + '">' + esc(label) + '</span>';
const count = (n) => n.toLocaleString('ru');
const safeError = (err) =>
  err.name === 'TimeoutError'
    ? 'Превышено время ожидания'
    : err instanceof TypeError
      ? 'Нет связи с источником'
      : err.message;
const actions = (key, symbol, title, style = '') => button(key, symbol, title, style, 17, true);
const here = (el) => el.isConnected && $('#modal').open;
function lastCheck(source) {
  try {
    return localStorage.getItem('ladi.checked.' + source) || '';
  } catch {
    return '';
  }
}
async function request(url, api = false) {
  if (!navigator.onLine) throw Error('Нет сети. Откройте сохранённую песню.');
  const result = await fetch(url, {
    headers: api ? { 'X-Ladi-Request': '1' } : {},
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(19000),
  });
  if (!result.headers.get('content-type')?.includes('json') && api)
    throw Error('Нужен локальный запуск Лады.cmd версии 0.2');
  let raw;
  try {
    raw = await result.json();
  } catch {
    throw Error('Вместо данных источник вернул HTTP ' + result.status);
  }
  if (!result.ok) throw Error(raw.error || 'HTTP ' + result.status);
  return raw;
}
function checked(provider, date = Date.now()) {
  const label = new Date(date).toLocaleString('ru', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  try {
    localStorage.setItem('ladi.checked.' + provider, label);
  } catch {}
  return label;
}
function reason(err, provider) {
  const prev = lastCheck(provider);
  return safeError(err) + (prev ? ' · последняя удачная проверка ' + prev : '');
}
function api(source, action, value) {
  return request('./api/sources?' + new URLSearchParams({ source, action, value }), true);
}
const known = {
  'кино группа крови': 'kino-songs/gruppa-krovi-chords',
  'сплин выхода нет': 'splin-songs/vyhoda-net-chords',
  'ддт что такое осень': 'ddt-cto-takoe-osen-lubitel-skij-klip-anastasia-vol-naa',
};
export function sourceNote(s) {
  if (!s?.web) return '';
  try {
    const { provider, id } = s.web;
    const lines = [ext(sourceURL(provider, id), names[provider])];
    if (s.lab && s.cueMap && tracks[id]) lines.push(ext(timedURL(id), 'Таймкоды'));
    if (s.lineSync?.id && Number.isInteger(s.lineSync.id))
      lines.push(ext('https://lrclib.net/api/get/' + s.lineSync.id, 'LRCLIB'));
    return '<p class="webNote">Источник · ' + lines.join(' · ') + '</p>';
  } catch {
    return '';
  }
}

export function finder({ get, show, close, select, commit, toast, report }) {
  function search(state = null, initial = 'plain') {
    let mode = state?.mode || initial;
    let rows = [],
      online = {},
      generation = 0,
      limit = 24,
      filter = 'all',
      started = false;
    const init = state?.q ?? $('#search').value;
    show(
      'Найти песню',
      `<div id="kinds"></div><form id="siteForm"><div class="search">${icon('Search', 19)}<input id="webq" type="search" maxlength="110" autocomplete="off" placeholder="Группа или песня" value="${esc(init)}" aria-label="Поиск по сайтам"></div>
  <button class="btn primary" type="submit">Найти</button></form>
  <div id="timingTabs"></div>
  <div class="quickSearch">${['Кино', 'ДДТ', 'Сплин', 'Король и Шут', 'Ария', 'Земфира'].map((a) => '<button data-quick="' + a + '">' + a + '</button>').join('')}</div>
  <div id="sources"></div><div id="remoteLinks" aria-live="polite"></div><div id="matches"></div>
  <div class="webFoot"><small id="sourceFoot"></small><button data-action="catalog">The Beatles и Queen →</button></div>`,
      true,
    );
    const input = $('#webq'),
      box = $('#matches'),
      providers = $('#sources'),
      links = $('#remoteLinks');
    const current = () => input.value.trim();
    function visible() {
      if (!current()) return rows;
      if (mode !== 'plain')
        return rows.filter((r) => r.provider === 'choco' || r.provider === 'midi' || tracks[r.id]);
      const remote = Object.values(online).flatMap((o) => o.hits || []);
      return [...rows, ...remote].sort(
        (a, b) => (b.rank || 0) - (a.rank || 0) || Number(!!tracks[b.id]) - Number(!!tracks[a.id]),
      );
    }
    function draw() {
      $('#kinds').innerHTML = [
        ['plain', 'Текст и аккорды'],
        ['timed', 'Таймкоды'],
      ]
        .map(
          ([m, title]) =>
            '<button type="button" data-kind="' +
            m +
            '" aria-pressed="' +
            (m === 'plain' ? mode === 'plain' : mode !== 'plain') +
            '">' +
            title +
            '</button>',
        )
        .join('');
      const data = visible();
      $('#sourceFoot').textContent =
        mode === 'plain'
          ? 'Песенник · ' + count(stats.plain) + ' подборов'
          : mode === 'midi'
            ? 'LMD Chords · учебные версии'
            : mode === 'timed'
              ? 'Играй сразу · 9 песен'
              : 'ChoCo · v1.0.0';
      $('.quickSearch').hidden = mode !== 'plain';
      $('#timingTabs').innerHTML =
        mode === 'plain'
          ? ''
          : [
              ['choco', 'ChoCo', recordings.length],
              ['timed', 'Русский рок', Object.keys(tracks).length],
              ['midi', 'Учебные MIDI', practiceClips.length],
            ]
              .map(
                ([m, title, n]) =>
                  '<button type="button" class="' +
                  (mode === m && !current() ? 'on' : '') +
                  '" data-mode="' +
                  m +
                  '">' +
                  title +
                  ' ' +
                  count(n) +
                  '</button>',
              )
              .join('');
      const q = current();
      const countHits = (p) => data.filter((r) => r.provider === p).length;
      if (!q) {
        if (mode === 'plain') {
          providers.innerHTML =
            '<div class="readyTitle">' +
            icon('FileMusic', 18) +
            'Текст и аккорды <b>' +
            count(stats.plain) +
            '</b></div>';
          links.innerHTML =
            '<p class="caption">Откройте песню, чтобы увидеть слова и аккорды. Для игры без сети нажмите «В песенник».</p>';
        } else if (mode === 'midi' || mode === 'choco') {
          providers.innerHTML =
            '<div class="readyTitle">' +
            icon('AudioLines', 19) +
            (mode === 'midi' ? 'Учебные партии' : 'Таймкоды аккордов') +
            ' <b>' +
            count(rows.length) +
            '</b></div>';
          links.innerHTML =
            '<p class="caption">' +
            (mode === 'midi'
              ? 'Время взято из MIDI. Темп и структура могут отличаться от оригинала.'
              : 'Аккорды по секундам из ChoCo. Файлы уже доступны офлайн. Слова и запись добавляются отдельно.') +
            '</p>';
        } else {
          providers.innerHTML =
            '<div class="readyTitle">' +
            icon('AudioLines', 19) +
            'С таймкодами аккордов <b>' +
            rows.length +
            '</b></div>';
          links.innerHTML =
            '<p class="caption">Русский рок · ' +
            (localAPI
              ? 'метки сверены с подбором. Аудио добавляется отдельно.'
              : 'версия с метками переносится с компьютера через ZIP. Обычные подборы открываются здесь.') +
            '</p>';
        }
      } else {
        const source = (p) => {
          const r = online[p],
            num = p === 'all' ? data.length : countHits(p),
            name = p === 'all' ? 'Все' : names[p];
          const badge = r?.pending ? '…' : r?.error ? '!' : num;
          return (
            '<button type="button" class="' +
            (p === filter ? 'chosen' : '') +
            '" data-filter="' +
            p +
            '" title="' +
            esc(r?.hint || name) +
            '">' +
            name +
            ' <b>' +
            badge +
            '</b></button>'
          );
        };
        providers.innerHTML =
          '<div class="filters">' +
          (mode === 'plain'
            ? ['all', 'plain', 'ig', 'choco', 'midi', 'band', ...Object.keys(online)]
            : ['all', 'choco', 'ig', 'midi']
          )
            .filter((p) => p === 'all' || countHits(p) || online[p])
            .map(source)
            .join('') +
          '</div>';
        const messages = Object.entries(online)
          .filter(([, v]) => v.error || v.skipped || (v.artistOnly && !v.hits?.length))
          .map(
            ([p, v]) =>
              '<p class="webWarning">' +
              esc(
                names[p] +
                  ' · ' +
                  (v.error ||
                    (v.skipped
                      ? 'Часть ответов пропущена (' + v.skipped + ')'
                      : 'Найдены исполнители. Уточните название песни.')),
              ) +
              '</p>',
          )
          .join('');
        const encoded = encodeURIComponent(q);
        const chordify = known[normalizeQuery(q)];
        const urls = [
          ['https://amdm.ru/search/?q=' + encoded, 'AmDm'],
          [
            'https://www.ultimate-guitar.com/search.php?search_type=title&value=' + encoded,
            'Ultimate Guitar',
          ],
          [
            chordify
              ? 'https://chordify.net/chords/' + chordify
              : 'https://chordify.net/search/' + encoded,
            'Chordify',
          ],
          ['https://mychords.net/ru/search?q=' + encoded, 'MyChords'],
        ];
        const checks = Object.entries(online)
          .filter(([, v]) => v.hint)
          .map(
            ([p, v]) => names[p] + (v.recovered ? ' снова доступен' : '') + ' · ' + v.hint.toLowerCase(),
          )
          .join('   /   ');
        links.innerHTML =
          mode !== 'plain'
            ? '<p class="caption">В результатах только разметки с указанием времени.</p>'
            : messages +
              (checks ? '<div class="checks">' + esc(checks) + '</div>' : '') +
              '<div class="externalLinks">На сайтах ' +
              urls.map(([u, t]) => ext(u, t)).join(' ') +
              '</div>' +
              (!localAPI
                ? '<p class="caption">Подборы «Песенника» открываются прямо здесь.</p>'
                : !started
                  ? '<p class="caption">«Найти» отправит запрос в MyChords и Аккордус. Пока показан локальный индекс.</p>'
                  : '');
      }
      if (location.hostname === '127.0.0.1' && location.port === '4178') {
        links.insertAdjacentHTML(
          'beforeend',
          '<p class="webWarning">Это прежний адрес. Для импорта с сайтов ' +
            ext('http://127.0.0.1:4180/', 'откройте «Лады» 0.2') +
            '. Песни можно перенести через «Данные и копии».</p>',
        );
      }
      const display = data
        .map((r, i) => ({ ...r, i }))
        .filter((r) => filter === 'all' || filter === r.provider);
      const items = display.slice(0, limit);
      const waiting = Object.values(online).some((x) => x.pending);
      box.innerHTML =
        items
          .map(({ artist, title, provider, id, i, duration }) => {
            const time = duration ? [null, duration] : tracks[id],
              saved = get().songs.some((s) => s.web?.provider === provider && s.web.id === id);
            const badge =
              provider === 'ig' && time && !localAPI
                ? marker('bars', 'Таймкоды · ZIP')
                : provider === 'midi'
                  ? marker('bars', formatTime(duration) + ' · MIDI')
                  : provider === 'ig' && !localAPI && !time
                    ? marker('', 'На сайте ↗')
                    : provider === 'plain'
                      ? marker('plain', 'Текст и аккорды')
                      : time
                        ? marker('timed', formatTime(time[1]) + ' · таймкоды')
                        : provider === 'band'
                          ? marker('bars', 'По тактам')
                          : marker('', 'Текст и аккорды');
            return (
              '<button type="button" class="result" data-provider="' +
              provider +
              '" data-result="' +
              i +
              '"><span class="songIcon ' +
              (time ? 'sun' : '') +
              '">' +
              icon(time ? 'AudioLines' : provider === 'band' ? 'Guitar' : 'FileMusic', 20) +
              '</span><span class="trackTitle"><strong>' +
              esc(title) +
              '</strong><small>' +
              esc(artist) +
              ' · ' +
              names[provider] +
              '</small></span>' +
              badge +
              icon(saved ? 'Check' : 'ChevronRight', 18) +
              '</button>'
            );
          })
          .join('') +
        (display.length > limit
          ? '<button class="loadNext" type="button">Ещё · ' + count(display.length - limit) + '</button>'
          : '');
      if (!display.length)
        box.innerHTML =
          '<p class="empty">' +
          (waiting
            ? 'Ищу на сайтах…'
            : !started && localAPI
              ? 'В индексе совпадений нет. Нажмите «Найти» для поиска по сайтам.'
              : 'Нет совпадений в доступных результатах.') +
          '</p>';
    }
    function local() {
      generation++;
      started = false;
      filter = 'all';
      limit = 24;
      online = {};
      $('#formError').textContent = '';
      rows = searchLocal(current(), mode);
      box.scrollTop = 0;
      draw();
    }
    async function submit() {
      local();
      const q = current();
      if (!q || !localAPI || mode !== 'plain') return;
      if (q.length < 2) {
        $('#formError').textContent = 'Для поиска по сайтам нужно хотя бы два символа.';
        input.focus();
        return;
      }
      started = true;
      const ticket = generation;
      online = { my: { pending: true }, akk: { pending: true } };
      draw();
      await Promise.all(
        Object.keys(online).map(async (p) => {
          try {
            const result = await api(p, 'search', q);
            if (!here(box) || ticket !== generation) return;
            const date = checked(p, result.checked);
            const hits = result.hits
              .map((r) => ({ ...r, rank: rank(r, q) }))
              .filter((r) => r.rank > 0 || p === 'my');
            online[p] = {
              ...result,
              hits,
              hint: (result.cached ? 'Из кеша · ' : 'Проверено · ') + date,
            };
            try {
              if (sessionStorage.getItem('ladi.fail.' + p)) {
                online[p].recovered = true;
                sessionStorage.removeItem('ladi.fail.' + p);
              }
            } catch {}
          } catch (e) {
            if (!here(box) || ticket !== generation) return;
            online[p] = { error: reason(e, p) };
            try {
              sessionStorage.setItem('ladi.fail.' + p, '1');
            } catch {}
          }
          draw();
        }),
      );
    }
    $('#timingTabs').onclick = (e) => {
      const btn = e.target.closest('[data-mode]');
      if (!btn) return;
      mode = btn.dataset.mode;
      input.value = '';
      local();
    };
    $('#kinds').onclick = (e) => {
      const btn = e.target.closest('[data-kind]');
      if (!btn) return;
      mode = btn.dataset.kind === 'timed' ? 'choco' : 'plain';
      local();
    };
    input.oninput = local;
    $('#siteForm').onsubmit = (e) => {
      e.preventDefault();
      submit();
    };
    $('.quickSearch').onclick = (e) => {
      if (e.target.dataset.quick) {
        input.value = e.target.dataset.quick;
        submit();
      }
    };
    providers.onclick = (e) => {
      const b = e.target.closest('[data-filter]');
      if (!b) return;
      filter = b.dataset.filter;
      limit = 24;
      box.scrollTop = 0;
      draw();
    };
    box.onclick = (e) => {
      if (e.target.closest('.loadNext')) {
        limit += 30;
        draw();
        return;
      }
      const b = e.target.closest('[data-result]');
      if (!b) return;
      const row = visible()[+b.dataset.result];
      const saved = get().songs.find((s) => s.web?.provider === row.provider && s.web.id === row.id);
      if (saved) {
        close();
        $('#layout').classList.remove('open');
        select(saved).catch(report);
        return;
      }
      generation++;
      preview(row, { mode, q: current(), filter, online, started, limit, scroll: box.scrollTop });
    };
    if (state) {
      ({ filter, online, started, limit } = state);
      rows = searchLocal(current(), mode);
      if (Object.values(online).some((x) => x.pending)) submit();
      else draw();
      box.scrollTop = state.scroll;
    } else local();
    if (innerWidth > 740) input.focus();
  }
  async function preview(row, state) {
    const { id, provider } = row;
    const url = sourceURL(provider, id);
    const ready = localAPI || ['band', 'plain', 'choco', 'midi'].includes(provider);
    show(
      'Подбор песни',
      `<button id="backFind">${icon('ChevronLeft', 17)} К результатам</button>
    <div id="preview" class="preview"><h2>${esc(row.title)}</h2><p>${esc(row.artist)} · ${ext(url, names[provider])}</p>
    <p>${ready ? 'Проверяю подбор…' : 'Откройте подбор по ссылке. Текст можно вставить через «Добавить песню».'}</p>
    ${!ready ? actions('new', 'Plus', 'Добавить песню', 'primary') : ''}</div>`,
      true,
    );
    const box = $('#preview');
    $('#backFind').onclick = () => search(state);
    if (!ready) {
      const simple = searchLocal(row.artist + ' ' + row.title).find(
        (r) => r.provider === 'plain' && r.artist === row.artist,
      );
      if (simple) {
        box.querySelector('p:last-of-type').textContent = tracks[id]
          ? 'Готовые метки этой версии можно перенести из «Ладов» на компьютере через ZIP. Здесь доступен обычный подбор.'
          : 'Обычный подбор можно открыть прямо здесь.';
        box.querySelector('[data-action=new]').outerHTML =
          '<button class="btn primary" id="readPlain">Открыть текст и аккорды</button>';
        $('#readPlain').onclick = () => preview(simple, state);
      }
      if (tracks[id]) {
        box.insertAdjacentHTML(
          'beforeend',
          '<p class="caption">' +
            ext(timedURL(id), 'Файл меток') +
            '</p>' +
            actions('backup', 'FileInput', 'Восстановить из ZIP'),
        );
      }
      return;
    }
    try {
      let song, versions;
      if (provider === 'plain') {
        if (!navigator.onLine)
          throw Error('Для первого открытия нужна сеть. Сохранённые песни доступны в библиотеке.');
        const res = await fetch(archiveURL(id), {
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          signal: AbortSignal.timeout(16000),
        });
        if (!res.ok) throw Error('Архив вернул HTTP ' + res.status);
        versions = arrangements(await res.text());
        if (!versions.length) throw Error('Не удалось разобрать подбор');
        song = { title: row.title, artist: row.artist, body: versions[0].body };
      } else if (provider === 'choco') song = recording(id);
      else if (provider === 'midi') song = midiClip(id);
      else if (provider === 'band')
        song = study(await request('https://music.sneznyj.com/data/play/' + id + '.json'), id);
      else song = (await api(provider, 'song', id)).song;
      if (!here(box)) return;
      const score = chart(song.body);
      if (song.lab && !song.body) score.chords = parseLab(song.lab);
      if (!score.chords.length) throw Error('Не удалось разобрать аккорды');
      const label = song.lab
        ? 'Таймкоды аккордов · ' +
          parseLab(song.lab).length +
          ' · запись ' +
          formatTime(song.referenceSeconds)
        : song.practice
          ? 'Учебные такты · без слов и меток оригинала'
          : 'Текст и аккорды · без таймкодов';
      const warn = song.timingError
        ? 'Не удалось получить метки. ' + song.timingError
        : song.simultaneous
          ? 'Одновременных переходов — ' +
            song.simultaneous +
            '. При совпадении времени выделяется последний аккорд.'
          : song.disorder
            ? 'Уточнён порядок пересекающихся меток. Проверьте под свою запись.'
            : '';
      checked(provider);
      let key = song.key || score.chords[0]?.chord.split('/')[0] || 'C',
        bpm = song.bpm || 90;
      box.innerHTML =
        '<h2>' +
        esc(song.title) +
        '</h2><p>' +
        esc(song.artist) +
        ' · ' +
        ext(url, names[provider]) +
        '</p>' +
        marker(song.lab ? 'timed' : '', label) +
        (song.collection
          ? '<p>' +
            esc(song.collection) +
            (song.referenceAlbum ? ' · ' + esc(song.referenceAlbum) : '') +
            '</p>'
          : '') +
        (versions
          ? '<div class="plainOptions">' +
            (versions.length > 1
              ? '<select id="arrangement" aria-label="Вариант подбора">' +
                versions
                  .map(
                    (v, i) =>
                      '<option value="' +
                      i +
                      '">Вариант ' +
                      (i + 1) +
                      ' · ' +
                      esc([...new Set(chart(v.body).chords.map((c) => c.chord))].slice(0, 6).join(' ')) +
                      '</option>',
                  )
                  .join('') +
                '</select>'
              : '') +
            '</div>'
          : '<div class="previewChords">' +
            [...new Set(score.chords.map((c) => c.chord))]
              .slice(0, 12)
              .map((c) => '<b>' + esc(c) + '</b>')
              .join('') +
            '</div>' +
            '<pre>' +
            esc(
              song.body
                ? song.body.trim().split('\n').slice(0, 6).join('\n')
                : score.chords
                    .slice(0, 6)
                    .map((c) => formatTime(c.start) + '   ' + c.chord)
                    .join('\n'),
            ) +
            '</pre>') +
        (song.collection
          ? '<p>' +
            (song.midiPractice
              ? 'Таймкоды учебной MIDI-партии. Для студийной записи возможны расхождения.'
              : 'Разметка без текста. Добавьте запись этой же версии или включите гитарную партию.') +
            '</p>'
          : song.lab
            ? '<p>Подставьте свою запись той же версии. ' + ext(timedURL(id), 'Разметка') + '</p>'
            : '') +
        (warn ? '<p class="webWarning">' + esc(warn) + '</p>' : '') +
        '<div class="addSongActions"><button class="btn primary" id="importWeb">' +
        icon('Plus', 18) +
        'В песенник</button>' +
        (!song.lab && !song.practice
          ? '<button class="btn" id="importLRC">Сохранить и найти метки строк</button>'
          : '') +
        '</div>' +
        (versions ? '<div id="previewOption"></div><div class="sampleSheet"></div>' : '');
      if (versions) {
        const renderVersion = () => {
          song.body = versions[Number($('#arrangement')?.value || 0)].body;
          const parsed = chart(song.body);
          key = parsed.chords[0].chord.split('/')[0] || 'C';
          const sample = $('.sampleSheet');
          const plan = suggestions(parsed);
          song.verseHints = false;
          const control = $('#previewOption');
          control.innerHTML = hintToggle(plan.size, false, 'previewHints');
          const draw = () => {
            const projected = song.verseHints ? withSuggestions(parsed, plan, false) : parsed;
            sample.innerHTML = textRows({ shift: 0 }, projected, true).body;
          };
          control.onchange = (e) => {
            song.verseHints = e.target.checked;
            control.querySelector('.jumpHint').hidden = !song.verseHints;
            control.querySelector('small').textContent = song.verseHints
              ? 'Могут быть ошибки'
              : 'Подсказать в других куплетах';
            draw();
          };
          draw();
          sample.scrollTop = 0;
        };
        renderVersion();
        if ($('#arrangement')) $('#arrangement').onchange = renderVersion;
      }
      const save = async (lines) => {
        try {
          all('#preview button').forEach((b) => (b.disabled = true));
          const extra = { ...song };
          delete extra.link;
          await commit({
            ...extra,
            id: crypto.randomUUID(),
            key,
            bpm,
            web: { id, provider, checked: Date.now() },
            cover: get().songs.length % 5,
            created: Date.now(),
            shift: 0,
            zoom: 0,
            offset: 0,
            fav: false,
          });
          if (lines) lineFinder();
          else
            toast(portable ? 'Скачайте новый HTML для сохранения' : 'Песня добавлена. Доступна офлайн.');
        } catch (e) {
          all('#preview button').forEach((b) => (b.disabled = false));
          report(e);
        }
      };
      $('#importWeb').onclick = () => save(false);
      if ($('#importLRC')) $('#importLRC').onclick = () => save(true);
    } catch (e) {
      if (!here(box)) return;
      box.querySelector('p:last-of-type').textContent = reason(e, provider);
      box.insertAdjacentHTML('beforeend', '<button id="retryPreview" class="btn">Повторить</button>');
      $('#retryPreview').onclick = () => preview(row, state);
    }
  }
  async function lineFinder() {
    const { s, score } = get();
    const length = s.audioName && player.ready ? player.total : 0;
    show(
      'Метки строк',
      `<p><b>${esc(s.artist)} · ${esc(s.title)}</b>${length ? ' · ' + formatTime(length) : ''}</p>
   <p>Выберите версию из ${ext('https://lrclib.net/', 'LRCLIB')} по длительности и альбому. Подсветка следует за строкой текста. Моменты смены аккордов внутри неё неизвестны.</p>
   <div id="lrcRows">Проверяю совпадения с текстом…</div>
   ${s.lineSync ? '<button type="button" id="dropLine" class="danger textLink">Удалить метки строк</button>' : ''}`,
    );
    const box = $('#lrcRows');
    if ($('#dropLine'))
      $('#dropLine').onclick = () =>
        commit({ ...s, lineSync: undefined }, undefined, true).catch(report);
    try {
      const url =
        'https://lrclib.net/api/search?' +
        new URLSearchParams({ track_name: s.title, ...(s.artist ? { artist_name: s.artist } : {}) });
      const data = await request(url);
      if (!Array.isArray(data)) throw Error('Неизвестный ответ LRCLIB');
      if (!here(box)) return;
      checked('lrc');
      const seen = new Set(),
        matches = [];
      for (const opt of data) {
        if (
          !opt.syncedLyrics ||
          !opt.duration ||
          !Number.isInteger(opt.id) ||
          !Number.isFinite(opt.duration) ||
          opt.duration > 3600
        )
          continue;
        const k = opt.syncedLyrics + '|' + Math.round(opt.duration);
        if (seen.has(k)) continue;
        seen.add(k);
        const result = matchLines(opt.syncedLyrics, score, opt.duration);
        if (result.points.length < Math.max(2, 0.35 * result.lines)) continue;
        matches.push({
          ...result,
          id: opt.id,
          album: opt.albumName || '',
          duration: opt.duration,
          title: opt.trackName,
          artist: opt.artistName,
        });
      }
      const cost = (m) =>
        (length ? Math.abs(length - m.duration) : 0) + 5 * (1 - m.points.length / m.lines);
      matches.sort((a, b) => cost(a) - cost(b));
      box.innerHTML =
        matches
          .slice(0, 15)
          .map(
            (m, i) =>
              '<button class="catItem" type="button" data-lrc="' +
              i +
              '"><span><strong>' +
              esc(m.artist) +
              ' · ' +
              esc(m.title) +
              '</strong><small>' +
              esc(m.album) +
              ' · совпало строк ' +
              m.points.length +
              ' из ' +
              m.lines +
              '</small></span><b>' +
              formatTime(m.duration) +
              '</b>' +
              icon('Plus', 16) +
              '</button>',
          )
          .join('') ||
        '<p>Версий с достаточным совпадением строк не найдено. Можно расставить метки вручную.</p>';
      box.onclick = async (e) => {
        const b = e.target.closest('[data-lrc]');
        if (!b) return;
        try {
          await commit({ ...s, lineSync: matches[+b.dataset.lrc], offset: 0 }, undefined, true);
          toast('Сохранены таймкоды строк');
        } catch (err) {
          report(err);
        }
      };
    } catch (err) {
      if (here(box)) box.textContent = reason(err, 'lrc');
    }
  }
  return { findSongs: (mode = 'plain') => search(null, mode), lineFinder };
}
