import { $, button } from './view.js';
import { esc, icon } from './art.js';
import {
  session,
  beginYandex,
  signOut,
  webApp,
  beginLogin,
  takeCallback,
  connect,
  exchange,
} from './cloud.js';
import { portable, snapshot, accept, onLibraryChange, guestItems, importGuest } from './store.js';

export function accounts({ show, close, report, toast, refresh, canRefresh }) {
  let account = null,
    failure = '',
    busy = false,
    last = 0,
    pending = 0,
    task,
    justSignedIn = false,
    notice = '',
    deferred = false;
  const label = () => (account.provider === 'yandex' ? account.label : account.user + '@5apps.com');
  const eventKey = 'ladi.account-changed';
  const channel =
    !portable && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ladi-library') : null;
  async function switchSession(next) {
    await session(next);
    try {
      localStorage.setItem(eventKey, crypto.randomUUID());
    } catch {
      channel?.postMessage({ reload: true });
    }
  }
  async function init() {
    if (portable) return;
    channel?.addEventListener('message', (e) => {
      if (e.data?.reload) location.reload();
    });
    let callback;
    try {
      callback = takeCallback();
    } catch (e) {
      notice = e.message;
    }
    account = await session();
    if (callback) {
      try {
        if (account && account.provider !== callback.provider)
          throw Error('Сначала выйдите из текущего аккаунта.');
        $('#sheet').textContent = 'Открываю личный песенник…';
        const confirmed = await connect(callback);
        if (account && account.user !== confirmed.user) {
          await signOut(confirmed).catch(() => {});
          throw Error('Выбран другой аккаунт. Сначала выйдите из текущего.');
        }
        if (account?.provider === 'yandex') await signOut(account).catch(() => {});
        await switchSession(confirmed);
        account = confirmed;
        justSignedIn = true;
      } catch (e) {
        notice = 'Не удалось войти. ' + e.message;
      }
    }
    window.addEventListener('storage', (e) => {
      if (e.key === eventKey || e.key === null) location.reload();
    });
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) location.reload();
    });
    return account ? account.user + '-' + account.id : undefined;
  }
  function status() {
    if (!account) return;
    const state = failure ? 'error' : busy || pending || deferred ? 'pending' : 'done';
    const btn = $('#profile');
    btn.dataset.state = state;
    btn.title =
      label() +
      ' · ' +
      (failure || (busy ? 'Синхронизация' : pending ? 'Ожидает отправки' : 'Мой аккаунт'));
    btn.setAttribute('aria-label', btn.title);
    btn.querySelector('span').textContent =
      account.provider === 'yandex' ? account.label.split('@')[0] : account.user;
    const el = $('#syncState');
    if (el) {
      el.dataset.state = state;
      el.textContent = [
        failure ||
          (busy
            ? 'Синхронизация…'
            : deferred
              ? 'Обновим после завершения игры или правки'
              : pending
                ? 'Изменения только на устройстве'
                : 'Синхронизировано'),
        pending ? 'К отправке — ' + pending : '',
        last
          ? 'Последняя синхронизация — ' + new Date(last).toLocaleString('ru-RU')
          : 'Успешной синхронизации ещё не было',
      ]
        .filter(Boolean)
        .join('\n');
    }
    if ($('#syncNow')) $('#syncNow').disabled = busy;
  }
  function schedule(ms = 500) {
    clearTimeout(task);
    task = setTimeout(sync, ms);
  }
  let others = [];
  async function pullTabs() {
    if (!others.length || !canRefresh()) return;
    const updates = others;
    others = [];
    await refresh(updates);
  }
  async function run() {
    if ((await session())?.id !== account.id) {
      location.reload();
      return;
    }
    const local = await snapshot();
    last = local.last;
    pending = local.dirty.size;
    status();
    if (!navigator.onLine) throw Error('Нет сети. Изменения хранятся на устройстве.');
    const merged = await exchange(account, local);
    const applied = await accept(local, merged.data.entries, canRefresh);
    last = applied.last;
    pending = applied.pending;
    deferred = applied.deferred;
    if (applied.updates.length) {
      others.push(...applied.updates);
      await pullTabs();
    }
    if (!deferred && (applied.updates.length || local.dirty.size))
      channel?.postMessage({ profile: account.id, ids: [...applied.updates, ...local.dirty.keys()] });
    if (merged.conflicts) toast('Нашлись разные правки. Сохранены обе версии.');
    else if (failure && !deferred && !pending) toast('Связь восстановлена. Песенник синхронизирован.');
    failure = '';
    if (pending && !deferred) schedule();
  }
  async function sync() {
    if (!account) return;
    if (busy) {
      schedule(1200);
      return;
    }
    busy = true;
    status();
    try {
      await pullTabs();
      if (navigator.locks) await navigator.locks.request('ladi-sync-' + account.id, run);
      else await run();
    } catch (e) {
      if (failure !== e.message) toast('Синхронизация не завершена. ' + e.message);
      failure = e.message;
    } finally {
      busy = false;
      status();
    }
  }
  function login() {
    show(
      'Вход в «Лады»',
      `<p>Ваши песни, избранное и правки на телефоне и компьютере.</p>
    ${
      !account || account.provider === 'yandex'
        ? location.origin + location.pathname === webApp
          ? '<button type="button" class="btn yandexLogin" id="yandexLogin"><span>Я</span>Войти с Яндекс ID</button>' +
            '<p class="muted">Яндекс сообщит приложению адрес почты. Доступ к письмам не нужен. Песни и правки хранятся на Robotender, аудио остаётся на устройстве.</p>' +
            '<p class="muted">После входа можно скопировать все гостевые песни или только избранное. <a href="https://github.com/ALBERT-tech/ladi/blob/main/SOURCES.md" target="_blank" rel="noopener noreferrer">Как хранятся данные</a></p>'
          : '<p><a href="' +
            webApp +
            '#account" target="_blank" rel="noopener noreferrer">Открыть вход с Яндекс ID на сайте «Ладов» ↗</a></p><p class="muted">Для переноса из локального приложения используйте ZIP в разделе «Данные и копии».</p>'
        : ''
    }
    ${account?.provider === 'yandex' ? '' : '<details class="legacyLogin" ' + (account ? 'open' : '') + '><summary>Уже есть песни в 5apps?</summary>'}
    <div ${account?.provider === 'yandex' ? 'hidden' : ''}>
    <form id="loginForm"><label>Имя пользователя 5apps<input id="loginName" placeholder="Например, gitarist" required maxlength="74" spellcheck="false" autocapitalize="none" autocomplete="username"></label>
    <button class="btn primary" type="submit">${icon('CircleUserRound', 19)}Продолжить в 5apps</button></form>
    <p class="muted">Чтобы перенести песни из 5apps, войдите в прежний аккаунт, скачайте ZIP и выйдите. После входа с Яндекс ID восстановите ZIP через «Данные и копии».</p>
    <p class="muted">Пароль вводится на сайте 5apps. Разрешите доступ к папке ladi. Песни и правки в аккаунте будут сохраняться в ней автоматически. Аудио останется на устройстве.</p>
    </div>${account?.provider === 'yandex' ? '' : '</details>'}`,
    );
    const yandex = $('#yandexLogin');
    if (yandex)
      yandex.onclick = async () => {
        yandex.disabled = true;
        $('#formError').textContent = '';
        try {
          await beginYandex();
        } catch (e) {
          yandex.disabled = false;
          report(e);
        }
      };
    const form = $('#loginForm');
    if (account) $('#loginName').value = account.user;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button');
      btn.disabled = true;
      $('#formError').textContent = '';
      try {
        await beginLogin($('#loginName').value);
      } catch (err) {
        report(err);
        btn.disabled = false;
      }
    };
  }
  async function profile() {
    if (!account) return login();
    show(
      'Мой аккаунт',
      `<div class="panel">${icon('CircleUserRound', 24)}<div><b>${esc(label())}</b>${account.provider === 'yandex' ? '<div>Яндекс ID · Robotender</div>' : ''}<div id="syncState" role="status"></div></div></div>
      <button class="btn rowbutton" id="syncNow">${icon('RefreshCw', 19)}Синхронизировать</button>
      <div id="guestImport"></div>
      <p class="muted">Здесь хранятся ваши песни, избранное, настройки и правки. Файлы аудио остаются в этом браузере. На другом устройстве выберите тот же аккаунт.</p>
      ${button('backup', 'HardDriveDownload', 'Данные и копии', 'rowbutton', 18, true)}
      ${button('reconnect', 'CircleUserRound', 'Войти заново', 'rowbutton', 18, true)}
      ${button('logout', 'PanelLeftOpen', 'Выйти из аккаунта', 'rowbutton', 18, true)}`,
    );
    status();
    $('#syncNow').onclick = sync;
    const box = $('#guestImport');
    const guests = await guestItems();
    if (!box.isConnected || !guests.length) return;
    const count = guests.filter((s) => s.fav).length;
    box.innerHTML = `<div><b>Гостевые песни на устройстве · ${guests.length}</b><p>Скопировать в аккаунт вместе с правками? Гостевой песенник останется на месте.</p>
    ${count && count < guests.length ? '<label class="justFav"><input id="justFav" type="checkbox">Только избранное · ' + count + '</label>' : ''}
      ${button('copyGuest', 'FileInput', 'Скопировать в аккаунт', 'primary', 18, true)}</div>`;
  }
  async function copyGuest() {
    const btn = $('[data-action=copyGuest]');
    btn.disabled = true;
    try {
      const ids = await importGuest($('#justFav')?.checked);
      await refresh(ids, true);
      close();
      toast('Скопировано в личный песенник — ' + ids.length);
      schedule(0);
    } finally {
      btn.disabled = false;
    }
  }
  async function logout() {
    const local = await snapshot();
    show(
      'Выйти из аккаунта?',
      `<p>Откроется гостевой песенник. Локальная копия аккаунта и записи останутся в браузере до следующего входа.</p>
       ${local.dirty.size ? '<p><b>Есть несохранённые в облаке изменения — ' + local.dirty.size + '.</b> Перед очисткой браузера синхронизируйте их или скачайте ZIP.</p>' : ''}
       ${button('profile', 'ChevronLeft', 'Вернуться', 'rowbutton', 18, true)}
       ${button('endSession', 'PanelLeftOpen', 'Выйти', 'rowbutton', 18, true)}`,
    );
  }
  async function start() {
    if (portable) return;
    if (sessionStorage.getItem('ladi.logout-warning')) {
      sessionStorage.removeItem('ladi.logout-warning');
      toast('Выход на устройстве выполнен. Сервер не подтвердил завершение сеанса.');
    }
    if (notice) toast(notice);
    if (!account) return;
    onLibraryChange(() => {
      pending++;
      status();
      schedule();
    });
    if (channel)
      channel.onmessage = (e) => {
        if (e.data?.profile === account.id) {
          others.push(...e.data.ids);
          pullTabs().catch(report);
        }
      };
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) schedule(150);
    });
    $('#modal').addEventListener('close', () => {
      if (deferred || others.length) schedule(200);
    });
    window.addEventListener('online', () => schedule(0));
    window.addEventListener('offline', () => schedule(0));
    setInterval(() => {
      if (!document.hidden && navigator.onLine) schedule(0);
    }, 60000);
    await sync();
    if (justSignedIn && !$('#modal').open) await profile();
  }
  return {
    init,
    start,
    actions: {
      profile,
      copyGuest,
      reconnect: login,
      logout,
      endSession: async () => {
        try {
          await signOut(account);
        } catch {
          sessionStorage.setItem('ladi.logout-warning', '1');
        }
        await switchSession(null);
        location.reload();
      },
    },
    signed: () => !!account,
  };
}
