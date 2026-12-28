import { draft, remainingHints, hasFixedChords } from './variants.js';
import { finder, sourceNote } from './finder.js';
import { icon, esc, cover } from './art.js';
import { button, $, all } from './view.js';
import { metadata, chart, shift, isChord, parseLab, formatTime } from './music.js';
import { audioFile, download, backup, restore, remove, portable, makePortable } from './store.js';
import { player } from './sound.js';
import catalogData from './isophonics.json' with { type: 'json' };
const action = (a, i, t) => button(a, i, t, 'rowbutton', 20, true);
const upload = (id, accept, caption) =>
  '<label class="picker">' +
  icon('Upload', 18) +
  esc(caption) +
  '<input type="file" id="' +
  id +
  '" accept="' +
  accept +
  '"></label>';
const link = (href, label) =>
  '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + label + ' ↗</a>';
const error = (msg) => {
  if ($('#formError')) $('#formError').textContent = msg;
};
function onFile(id, handle) {
  $('#' + id).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      error('');
      await handle(file);
    } catch (err) {
      error(err.message);
    } finally {
      e.target.value = '';
    }
  };
}
export function dialogs({ show, close, toast, report, commit, refresh, select, get, add }) {
  function catalog() {
    show(
      'Каталог разметки',
      `<p>На ${link('https://isophonics.net/content/reference-annotations', 'Isophonics')} есть метки смены аккордов. Текст и оригинальную запись можно добавить отдельно.</p>
   <div class="search">${icon('Search', 18)}<input type="search" placeholder="Например, Yesterday" id="catalogQuery" aria-label="Поиск по каталогу"></div>
   <div id="catalogResults"></div><p class="muted">Для первой загрузки нужен интернет. Сохранённые разметки работают офлайн.</p>`,
      true,
    );
    const input = $('#catalogQuery'),
      box = $('#catalogResults');
    let busy = false;
    function results() {
      const q = input.value.trim().toLowerCase().split(/\s+/);
      box.innerHTML =
        catalogData
          .map(([title, artist, path], i) => {
            if (!q.every((w) => (title + ' ' + artist).toLowerCase().includes(w))) return '';
            const saved = get().songs.some((s) => s.sourcePath === path);
            return (
              '<button class="catItem" type="button" data-index="' +
              i +
              '"><span><strong>' +
              esc(title) +
              '</strong><small>' +
              esc(artist) +
              '</small></span>' +
              (saved ? icon('Check', 19) : icon('Download', 18)) +
              '</button>'
            );
          })
          .join('') ||
        '<p class="empty">В этом каталоге есть только The Beatles и Queen. Другие песни можно добавить из файла.</p>';
      box.scrollTop = 0;
    }
    input.oninput = results;
    results();
    box.onclick = async (ev) => {
      const b = ev.target.closest('[data-index]');
      if (!b || busy) return;
      const [title, artist, path] = catalogData[+b.dataset.index];
      const found = get().songs.find((s) => s.sourcePath === path);
      if (found) {
        close();
        $('#layout').classList.remove('open');
        await select(found);
        return;
      }
      const abort = new AbortController(),
        timeout = setTimeout(() => abort.abort(), 12000);
      try {
        error('');
        busy = true;
        b.disabled = true;
        b.querySelector('small').textContent = 'Загружаю LAB…';
        const response = await fetch('https://isophonics.net/files/annotations/chordlab/' + path, {
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          signal: abort.signal,
        });
        if (!response.ok) throw Error('Isophonics вернул HTTP ' + response.status);
        const lab = await response.text();
        const events = parseLab(lab);
        if (!box.isConnected || !$('#modal').open) return;
        const created = Date.now();
        await commit({
          id: crypto.randomUUID(),
          title,
          artist,
          key: 'C',
          noKey: true,
          bpm: 90,
          body: '',
          lab,
          labName: title + '.lab',
          sourcePath: path,
          created,
          offset: 0,
          shift: 0,
          zoom: 0,
          cover: (+b.dataset.index + 1) % 5,
          fav: false,
        });
        toast('Загружено аккордов — ' + events.length + '. Добавьте свою запись.');
      } catch (err) {
        if (box.isConnected)
          error(
            err.name === 'AbortError'
              ? 'Источник не ответил за 12 секунд'
              : err instanceof TypeError
                ? 'Не удалось загрузить LAB с Isophonics. Проверьте сеть или импортируйте файл вручную.'
                : err.message,
          );
      } finally {
        clearTimeout(timeout);
        busy = false;
        b.disabled = false;
        b.querySelector('small').textContent = artist;
      }
    };
  }
  function editor(edit, variant = false) {
    const current = get().s;
    const base = edit
      ? variant
        ? draft(current, undefined, true)
        : current
      : {
          title: '',
          artist: '',
          key: '',
          bpm: 92,
          body: '',
          fav: false,
          shift: 0,
          zoom: 0,
          cover: get().songs.length % 5,
          offset: 0,
        };
    show(
      variant ? 'Свой вариант' : edit ? 'Изменить песню' : 'Добавить песню',
      `${edit ? '' : '<button class="catalogShortcut" type="button" data-action="findSongs">' + icon('ListMusic') + 'Поиск по сайтам и разметкам ' + icon('ChevronRight', 16) + '</button>'}<form id="editForm">
   ${variant ? '<p class="draftInfo">Копия попадёт в избранное. Исходная песня сохранится.' + (hasFixedChords(current) ? ' Точные метки аккордов останутся в оригинале.' : '') + '</p>' : edit && !base.personal && base.verseHints && get().score.rows.length ? action('variant', 'SquarePen', 'Создать свой вариант с подсказками') : ''}
   ${base.personal ? '<p class="muted">Перенесите [аккорд] к нужному слогу или замените его. ' + (base.shift ? 'Здесь аккорды до транспонирования. ' : '') + (base.unconfirmed?.length ? 'В тексте видны и подсказки ≈. Чтобы подтвердить одну, нажмите на неё в песне.' : '') + '</p>' : ''}
   <div class="fieldrow"><label>Название<input id="title" maxlength="150" placeholder="Название песни" required value="${esc(base.title)}"></label><label>Исполнитель<input maxlength="150" id="artist" value="${esc(base.artist)}" placeholder="Имя или группа"></label></div>
   <div class="fieldrow smallfields"><label>Тональность<input id="key" maxlength="10" placeholder="Авто" value="${base.noKey ? '' : esc(base.key)}"></label><label>Темп, BPM<input id="bpm" required min="30" max="250" type="number" value="${base.bpm}"></label>
   <div class="covers">${[0, 1, 2, 3, 4].map((coverIndex) => '<button type="button" aria-label="Обложка ' + (coverIndex + 1) + '" data-cover="' + coverIndex + '" class="' + (base.cover === coverIndex ? 'picked' : '') + '">' + cover({ cover: coverIndex }) + '</button>').join('')}</div></div>
   <div class="split"><b>Текст с аккордами</b>${upload('songFile', '.cho,.pro,.chopro,.chordpro,.txt,.lab', 'Из файла')}</div>
   <textarea id="body" maxlength="150000" rows="9" spellcheck="false" placeholder="{c: Куплет 1}&#10;[Am]Тёплый ветер [F]тронет провода…">${esc(base.body)}</textarea>
   <div id="labInfo"></div><p class="muted">Вставьте аккорды над строками или в [скобках] перед слогами. Можно открыть TXT, ChordPro или разметку LAB.</p>
   <div class="formfoot">${button('close', 'X', 'Отмена', '', 17, true)}<button class="btn primary" type="submit">${icon('Check', 18)}Сохранить</button></div>
  </form>`,
      true,
    );
    let picked = base.cover,
      lab = base.lab,
      labName = base.labName;
    all('[data-cover]').forEach(
      (b) =>
        (b.onclick = () => {
          picked = +b.dataset.cover;
          all('[data-cover]').forEach((x) => x.classList.toggle('picked', x === b));
        }),
    );
    onFile('songFile', async (file) => {
      if (file.size > 500000) throw Error('Размер файла должен быть до 500 КБ');
      const raw = (await file.text()).replace(/^\uFEFF/, '');
      const name = file.name.replace(/\.[^.]*$/, '');
      if (/\.lab$/i.test(file.name)) {
        const events = parseLab(raw);
        lab = raw;
        labName = file.name;
        $('#labInfo').textContent = 'Разметка · ' + events.length + ' аккордов';
      } else {
        if (raw.length > 150000) throw Error('Слишком длинный текст');
        const info = metadata(raw);
        $('#body').value = raw;
        for (const k of ['title', 'artist', 'key', 'bpm']) if (info[k]) $('#' + k).value = info[k];
      }
      if (!$('#title').value) $('#title').value = name;
    });
    $('#editForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const submit = ev.submitter;
      if (submit) submit.disabled = true;
      try {
        const body = $('#body').value.trimEnd(),
          score = chart(body),
          info = metadata(body);
        const key = $('#key').value.trim() || info.key || score.chords[0]?.chord.split('/')[0] || 'C';
        if (!isChord(key)) throw Error('Укажите тональность, например Am или C');
        if (
          score.chords.some((c) => c.time !== null) &&
          !score.chords.every((e, i) => e.time !== null && (!i || e.time > score.chords[i - 1].time))
        )
          throw Error('Нужны возрастающие метки [мин:сек] перед каждым аккордом.');
        const blob = variant && base.audioName ? await audioFile(current.id) : undefined;
        if (variant && base.audioName && !blob) throw Error('Запись для копирования не найдена.');
        await commit(
          {
            ...base,
            unconfirmed: remainingHints(base, score),
            lineSync: body === base.body ? base.lineSync : undefined,
            practice: body === base.body ? base.practice : undefined,
            collection: lab === base.lab ? base.collection : undefined,
            midiPractice: lab === base.lab ? base.midiPractice : undefined,
            cueMap: lab === base.lab ? base.cueMap : undefined,
            referenceSeconds: lab === base.lab ? base.referenceSeconds : undefined,
            id: base.id || crypto.randomUUID(),
            created: base.created ?? (edit ? 0 : Date.now()),
            demo: false,
            noKey: !$('#key').value.trim() && !info.key && !score.chords.length,
            title: $('#title').value.trim(),
            artist: $('#artist').value.trim(),
            key,
            bpm: +$('#bpm').value,
            cover: picked,
            body,
            lab,
            labName,
          },
          blob,
        );
        toast(
          portable
            ? 'Для сохранения изменений скачайте новый HTML'
            : variant
              ? 'Свой вариант добавлен в избранное'
              : 'Песня сохранена на устройстве',
        );
      } catch (err) {
        report(err);
      } finally {
        if (submit) submit.disabled = false;
      }
    };
  }
  function audio() {
    const { s } = get();
    show(
      'Аудиозапись',
      `<p><b>${esc(s.title)}</b></p>
  <div class="panel">${icon(s.audioName ? 'FileMusic' : 'Guitar', 22)}<div><b>${esc(s.audioName || 'Гитарная партия')}</b><p>${s.audioName ? 'Ваша запись' : 'Учебный аккомпанемент по аккордам'}</p></div></div>
  <p>${s.referenceSeconds ? 'Длительность версии с метками — ' + formatTime(s.referenceSeconds) + '. ' : s.lineSync ? 'Метки строк для записи ' + formatTime(s.lineSync.duration) + '. ' : ''}Выберите свою запись. Файл останется на устройстве и будет доступен без интернета.</p>
  ${upload('audioInput', 'audio/*,.mp3,.m4a,.wav,.ogg', s.audioName ? 'Заменить аудио' : 'Прикрепить аудио')}
  ${action('sync', 'Timer', 'Настроить разметку')}
  ${s.audioName ? action('dropAudio', 'Trash2', 'Удалить запись') : '<p class="muted">Для песни без меток можно добавить LAB или расставить метки под запись.</p>'}`,
    );
    onFile('audioInput', async (file) => {
      if (!file.size || file.size > 200 * 1024 * 1024) throw Error('Выберите непустую запись до 200 МБ');
      const el = new Audio(),
        url = URL.createObjectURL(file);
      try {
        await new Promise((ok, no) => {
          const timer = setTimeout(() => no(Error('Не удалось прочитать файл')), 12000);
          el.onloadedmetadata = () => {
            clearTimeout(timer);
            Number.isFinite(el.duration) && el.duration > 0
              ? ok()
              : no(Error('Не удалось определить длительность'));
          };
          el.onerror = () => {
            clearTimeout(timer);
            no(Error('Формат не поддерживается. Попробуйте MP3 или WAV.'));
          };
          el.preload = 'metadata';
          el.src = url;
        });
      } finally {
        URL.revokeObjectURL(url);
      }
      if (!$('#audioInput') || !$('#modal').open || s.id !== get().s.id) return;
      await commit({ ...s, audioName: file.name, audioType: file.type }, file);
      toast(portable ? 'Запись добавлена. Скачайте новый HTML' : 'Запись сохранена');
    });
  }
  function sync() {
    const { s, timeline } = get();
    let lab = s.lab,
      labName = s.labName;
    show(
      'Разметка аккордов',
      `<form id="timeForm">
   <div class="panel">${icon('Timer', 23)}<div id="syncSummary"></div></div>
   ${s.audioName && get().score.chords.length && player.ready ? action('tap', 'MousePointerClick', 'Расставить метки под запись') : ''}
   ${!s.lab && !s.practice && s.body && !get().score.chords.some((c) => Number.isFinite(c.time)) ? action('lineFinder', 'ListMusic', s.lineSync ? 'Метки строк · ' + s.lineSync.points.length + ' совпадений' : 'Найти метки строк в LRCLIB') : ''}
   <p>В файле LAB указано, когда начинается и заканчивается каждый аккорд. Выберите разметку именно для своей версии записи.</p>
   ${upload('timeFile', '.lab,.txt', 'Импортировать LAB')}
   <button id="clearLab" class="danger textLink" type="button">Убрать разметку LAB</button>
   <label>Сдвиг меток, сек.<input type="number" id="offset" value="${s.offset}" step=".01" min="-600" max="600" required></label>
   <p class="muted">Если запись начинается с паузы в две секунды, укажите 2. Чтобы показать аккорды раньше, укажите отрицательное число.</p>
   <details><summary>Где взять разметку</summary>
   <p>${link('https://isophonics.net/content/reference-annotations-beatles', 'The Beatles')} и ${link('https://isophonics.net/content/reference-annotations-queen', 'Queen')} есть в каталоге Isophonics. На странице песни выберите Chords → csv. Файл сохранится с расширением LAB. Записи в комплект не входят.</p>
   <p>Пример LAB, время в секундах</p><pre>0.00  2.50  A:min\n2.50  5.00  F:maj\n5.00  6.00  N</pre>
   <p>Можно также проставить время перед каждым аккордом в редакторе. LAB имеет приоритет.</p><code>[00:04.25][Am]Тёплый ветер [00:06.50][F]…</code></details>
   <div class="formfoot">${button('audio', 'FileMusic', 'Аудио', '', 17, true)}<button class="btn primary" type="submit">${icon('Check', 18)}Сохранить</button></div>
  </form>`,
    );
    function summary() {
      const e = lab ? parseLab(lab) : [];
      $('#clearLab').hidden = !lab;
      $('#syncSummary').innerHTML = lab
        ? '<b>' +
          esc(labName || 'LAB') +
          '</b><p>Аккордов — ' +
          e.length +
          ' · до ' +
          formatTime(e.at(-1).end) +
          '</p>'
        : !s.lab && timeline.exact
          ? '<b>Метки в тексте</b>'
          : '<b>Нет разметки LAB</b><p>Только для своей записи</p>';
    }
    summary();
    $('#clearLab').onclick = () => {
      lab = undefined;
      labName = undefined;
      summary();
    };
    onFile('timeFile', async (f) => {
      if (f.size > 500000) throw Error('Размер разметки до 500 КБ');
      const raw = await f.text();
      parseLab(raw);
      lab = raw;
      labName = f.name;
      summary();
    });
    $('#timeForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await commit(
          {
            ...s,
            lab,
            labName,
            collection: lab === s.lab ? s.collection : undefined,
            midiPractice: lab === s.lab ? s.midiPractice : undefined,
            cueMap: lab === s.lab ? s.cueMap : undefined,
            referenceSeconds: lab === s.lab ? s.referenceSeconds : undefined,
            offset: +$('#offset').value,
          },
          undefined,
          true,
        );
        toast('Разметка сохранена');
      } catch (err) {
        report(err);
      }
    };
  }
  function tap() {
    const { s, score } = get();
    const chords = score.chords,
      marks = [];
    if (!s.audioName || !player.ready || !chords.length) return;
    player.pause();
    player.seek(0);
    show(
      'Игра под запись',
      `<p>Включите песню. В момент смены аккорда нажмите на него или пробел. Предыдущую метку можно отменить.</p>
   <div class="tapProgress"></div><button id="hit" type="button"></button>
   <div class="tapText"></div>
   <input id="tapSeek" type="range" min="0" max="${player.total}" value="0" step="0.01" aria-label="Перемотка записи">
   <div class="split"><button id="tapPlay" type="button" class="btn"></button><time id="tapTime"></time>
    <button id="undoHit" type="button" class="btn">${icon('RotateCcw', 16)} Отменить</button></div>
   <p class="muted">Сохранение заменит разметку этой песни и сбросит сдвиг меток.</p>
   <div class="formfoot">${button('close', 'X', 'Выход', '', 17, true)}<button id="saveHits" class="btn primary" type="button">Сохранить</button></div>`,
    );
    const modal = $('#modal'),
      hit = $('#hit'),
      seek = $('#tapSeek'),
      play = $('#tapPlay'),
      save = $('#saveHits');
    function update() {
      const i = marks.length,
        c = chords[i];
      $('.tapProgress').textContent = 'Отмечено ' + i + ' из ' + chords.length;
      hit.textContent = c ? shift(c.chord, s.shift) : 'Готово';
      hit.disabled = !c;
      save.disabled = !!c;
      $('#undoHit').disabled = !i;
      $('.tapText').textContent = c
        ? score.rows[c.row].parts.map((p) => p.text).join('')
        : 'Все аккорды отмечены';
    }
    play.onclick = () => {
      if (player.playing) player.pause();
      else player.play().catch(report);
    };
    seek.oninput = () => player.seek(+seek.value);
    hit.onclick = () => {
      const t = +player.time().toFixed(3);
      if (!player.playing && t === 0) {
        error('Сначала включите запись.');
        return;
      }
      if (t > player.total - 0.02 || t <= (marks.at(-1) ?? -0.08) + 0.06) {
        error('Перемотайте к началу нужного аккорда. Метки должны идти по порядку.');
        return;
      }
      marks.push(t);
      error('');
      update();
      if (hit.disabled) player.pause();
    };
    $('#undoHit').onclick = () => {
      const t = marks.pop();
      player.pause();
      player.seek(Math.max(0, t - 1.6));
      error('');
      update();
    };
    save.onclick = async () => {
      try {
        save.disabled = true;
        player.pause();
        const lab = marks
          .map((x, i) => [x, marks[i + 1] ?? +player.total.toFixed(3), chords[i].chord].join(' '))
          .join('\n');
        await commit({
          ...s,
          lab,
          cueMap: undefined,
          collection: undefined,
          midiPractice: undefined,
          referenceSeconds: undefined,
          labName: 'Моя разметка.lab',
          offset: 0,
        });
        toast('Все метки сохранены');
      } catch (err) {
        save.disabled = false;
        report(err);
      }
    };
    function timer() {
      const t = player.time();
      if (document.activeElement !== seek || !seek.matches(':active')) seek.value = t;
      $('#tapTime').textContent = formatTime(t) + ' / ' + formatTime(player.total);
      const name = player.playing ? 'Пауза' : 'Играть';
      if (play.textContent !== name) play.textContent = name;
    }
    const task = setInterval(timer, 100);
    function hotkey(ev) {
      if (ev.code === 'Space') {
        ev.preventDefault();
        if (!ev.repeat) hit.click();
      }
    }
    modal.addEventListener('keydown', hotkey);
    modal.addEventListener(
      'close',
      () => {
        clearInterval(task);
        modal.removeEventListener('keydown', hotkey);
        player.pause();
        player.onEnd();
      },
      { once: true },
    );
    timer();
    update();
  }
  function library() {
    const { songs, offline } = get();
    show(
      'Данные и копии',
      `${portable ? '' : action('profile', 'CircleUserRound', get().signed ? 'Мой аккаунт' : 'Войти и синхронизировать')}<div class="panel">${icon('HardDrive', 22)}<div><b>${portable ? 'Офлайн-файл' : 'В этом браузере'}</b><p>Песен — ${songs.length} · Записей — ${songs.filter((x) => x.audioName).length}</p><p>${offline ? 'Приложение доступно офлайн' : 'Офлайн-копия приложения не подтверждена'}</p></div></div>
  ${location.hostname === '127.0.0.1' && location.port === '4180' ? '<details class="migration"><summary>Перенести песни из версии 0.1</summary><p>Откройте ' + link('http://127.0.0.1:4178/', 'прежнюю библиотеку') + ' в том же браузере. Если она недоступна, запустите в папке проекта команду <code>node server.mjs --previous</code>. В «Данные и копии» скачайте ZIP и выберите здесь «Восстановить из ZIP».</p></details>' : ''}<p>Копия включает песни, настройки, разметку и аудио. Сохраните её перед очисткой браузера или переносом на другой телефон.</p>
  ${action('portable', 'Smartphone', 'Скачать песенник в HTML')}
  <p class="muted" style="margin:0 0 15px">Этот файл открывается в браузере без интернета. После изменений в файле скачайте его заново. Лимит записей для HTML — 125 МБ.</p>
  ${action('exportAll', 'Download', 'Скачать ZIP-копию')}
  ${upload('restoreFile', '.zip', 'Восстановить из ZIP')}
  <p class="muted">Восстановление добавит песни к текущим. Изменённые и аудиоверсии с тем же номером сохраняются отдельно.</p>
  <details><summary>На телефоне Android</summary><p>Откройте приложение по HTTPS в Chrome и выберите «Установить приложение» в меню. Загрузите ZIP-копию здесь. Дождитесь статуса «Доступно офлайн». Хранилище привязано к браузеру и адресу сайта.</p></details>`,
    );
    onFile('restoreFile', async (file) => {
      const items = await restore(file, songs);
      add(items);
      close();
      if (items.length) await select(items[0]);
      toast('Добавлено песен — ' + items.length);
    });
  }
  function help() {
    show(
      'Игра с песенником',
      `<h3>Поиск песен</h3><p>Откройте «Найти песню». Сначала появится раздел «Текст и аккорды». Выберите «Песенник», откройте нужный вариант и нажмите «В песенник». На вкладке «Таймкоды» есть разметки ChoCo, русский рок и учебные партии MIDI. Кнопка «Найти» дополнительно запрашивает MyChords и Аккордус в локальной версии. В разметке можно найти метки строк LRCLIB по названию и исполнителю.</p><h3>1. Добавьте песню</h3><p>Вставьте свой подбор или откройте файл ChordPro, TXT или LAB. Подборы можно искать на ${link('https://mychords.net/ru/', 'MyChords')}, ${link('https://amdm.ru/', 'AmDm')} и ${link('https://www.ultimate-guitar.com/', 'Ultimate Guitar')}.</p>
  <h3>2. Разберите аккорды</h3><p>Нажмите на аккорд в тексте, чтобы увидеть аппликатуры и послушать их. Кнопки − и + меняют тональность, нажатие на название тональности возвращает исходную.</p>
  <h3>3. Играйте под запись</h3><p>Внизу нажмите «Моё аудио» и выберите локальный файл. В разделе «Разметка» добавьте LAB или отметьте аккорды под запись. Во время воспроизведения прокрутка следует за метками. Без музыки включите «Авто» над текстом. Скорость можно изменить ползунком, кнопка «Стоп» останавливает движение.</p>
<h3>Аккорды по образцу</h3><p>Если в других куплетах есть похожие строки без аккордов, включите флажок над текстом. Бирюзовые аккорды со знаком ≈ подобраны по образцу, возможны ошибки. Они звучат в учебной партии без меток. В исходном подборе экспорт и точные метки не меняются.</p>
<h3>Свой вариант</h3><p>Нажмите на аккорд в тексте. Введите новый аккорд, подтвердите предложенный или нажмите на корзину. Первая правка создаёт копию в избранном. Меняйте расположение аккордов карандашом в тексте копии. Остальные подсказки ≈ можно скрывать. Оригинал открывается через «Ещё».</p>
${portable ? '' : '<h3>Аккаунт</h3><p>В библиотеке рядом с названием «Лады» нажмите кнопку входа. На телефоне сначала откройте меню ☰. Для переноса прежних песен выберите «Скопировать в аккаунт».</p>'}
  <p>Без аудио играется учебный гитарный бой. По умолчанию на аккорд приходится 4 доли. Сложные аккорды без схемы пропускаются. Это упрощённые учебные варианты.</p>
  <p>Пробел — воспроизведение и пауза. Стрелки ← и → — переход по аккордам. Если нет меток, переход на 5 секунд.</p>
  ${action('backup', 'HardDriveDownload', 'Данные и копии')}<p class="muted">Лады 0.6 · ${portable ? 'Переносной файл' : link('./licenses.txt', 'Лицензии библиотек')}</p>`,
    );
  }
  return {
    ...finder({ get, show, close, select, commit, toast, report }),
    catalog,
    new: () => editor(false),
    edit: () => editor(true),
    variant: () => editor(true, !get().s.personal),
    duplicate: () => editor(true, true),
    original: async () => {
      const song = get().songs.find((x) => x.id === get().s.originalId);
      if (song) {
        close();
        await select(song);
      }
    },
    sync,
    audio,
    tap,
    backup: library,
    help,
    more: () =>
      show(
        'Действия с песней',
        sourceNote(get().s.web ? get().s : { ...get().s, web: get().s.sourceWeb }) +
          (get().score.rows.length
            ? action(
                'duplicate',
                'SquarePen',
                get().s.personal ? 'Ещё один вариант' : 'Создать свой вариант',
              )
            : '') +
          (get().songs.some((x) => x.id === get().s.originalId)
            ? action('original', 'BookOpen', 'Открыть оригинал')
            : '') +
          action('audio', 'FileMusic', 'Моё аудио') +
          action('sync', 'Timer', 'Разметка аккордов') +
          (get().s.lab ? action('exportLab', 'Timer', 'Скачать разметку LAB') : '') +
          (get().score.rows.length ? action('downloadSong', 'FileDown', 'Скачать ChordPro') : '') +
          action('backup', 'HardDriveDownload', 'Данные и копии') +
          action('focusClose', 'Maximize2', 'Режим игры') +
          action('delete', 'Trash2', 'Удалить песню'),
      ),
    focusClose: () => {
      close();
      $('[data-action=focus]').click();
    },
    delete: () =>
      show(
        'Удалить песню?',
        `<p>«${esc(get().s.title)}» вместе с её разметкой и записью будет удалена ${get().signed ? 'из вашего аккаунта на всех устройствах' : 'из этого браузера'}.</p><div class="formfoot">${button('close', 'X', 'Отмена', '', 18, true)}${button('confirmDelete', 'Trash2', 'Удалить', 'primary', 18, true)}</div>`,
      ),
    confirmDelete: async () => {
      const { songs, s } = get();
      await remove(s.id);
      songs.splice(songs.indexOf(s), 1);
      close();
      await select(songs[0]);
      toast('Песня удалена');
    },
    dropAudio: () =>
      show(
        'Удалить запись?',
        `<p>Текст и разметка останутся в песеннике.</p><div class="formfoot">${button('close', 'X', 'Отмена', '', 18, true)}${button('confirmDrop', 'Trash2', 'Удалить', 'primary', 18, true)}</div>`,
      ),
    confirmDrop: () =>
      commit({ ...get().s, audioName: undefined, audioType: undefined, offset: 0 }, null),
    portable: async () => {
      const b = all('[data-action=portable]').at(-1);
      b.disabled = true;
      const { songs, s } = get();
      try {
        await makePortable(s ? [s, ...songs.filter((x) => x.id !== s.id)] : songs);
      } finally {
        b.disabled = false;
      }
    },
    exportAll: async () => {
      const b = $('[data-action=exportAll]');
      b.disabled = true;
      try {
        download(await backup(get().songs), 'Лады-' + new Date().toISOString().slice(0, 10) + '.zip');
      } finally {
        b.disabled = false;
      }
    },
    exportLab: () => {
      const { s } = get();
      download(new Blob([s.lab]), s.title + '.lab');
      close();
    },
    downloadSong: () => {
      const { s, score } = get();
      if (!score.rows.length && s.lab) {
        download(new Blob([s.lab]), s.title + '.lab');
        close();
        return;
      }
      const data = [
        '{title: ' + s.title + '}',
        '{artist: ' + s.artist + '}',
        ...(s.noKey ? [] : ['{key: ' + shift(s.key, s.shift) + '}']),
        '{tempo: ' + s.bpm + '}',
        '',
      ];
      for (const row of score.rows)
        data.push(
          row.label !== undefined
            ? '{c: ' + row.label + '}'
            : row.parts
                .map((p) => (p.chord ? '[' + shift(p.chord, s.shift) + ']' : '') + p.text)
                .join(''),
        );
      download(new Blob([data.join('\n')], { type: 'text/plain;charset=utf-8' }), s.title + '.cho');
      close();
    },
  };
}
