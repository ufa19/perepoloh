// Телефон — точка входа. Контракт: docs/ARCHITECTURE.md §7.
// Без сервера: npm run dev:static → http://localhost:3100/play?mock=question
//
// Поток данных: server (последний PlayerState) → view() (+ локальное: вход, «сменить имя», отправленный ответ) → render().
// Экран перерисовывается целиком только при смене ключа; иначе — update живых частей.
import { openConnection, isMock } from '/perepoloh/js/shared/connection.js?v=ca92c8a6e6';
import { AVATARS, C2S, S2C, LS, PROTOCOL_VERSION, normName } from '/perepoloh/js/shared/protocol.js?v=ca92c8a6e6';
import { SCREENS, FALLBACK } from './screens.js?v=ca92c8a6e6';
import { validate, isFull } from './join.js?v=ca92c8a6e6';
import { createTimerLoop, updateHeader } from './ui.js?v=ca92c8a6e6';
import { VIBE, vibrate, keepAwake } from './haptics.js?v=ca92c8a6e6';

const app = document.getElementById('app');
const offlineEl = document.getElementById('offline');
const pauseEl = document.getElementById('pause');

const OFFLINE_DELAY = 1500;   // не мигать при коротком обрыве
const SENT_DELAY = 250;       // нажатую кнопку видно, потом «Ответ принят»
const GHOST_TAP = 200;        // палец, летевший в прошлый экран, не должен нажать кнопку нового
const TIME_UP_MARGIN = 700;   // за сколько до конца отправить введённое, но не отправленное

// localStorage может быть запрещён (приватный режим) — тогда живём без него
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* нет хранилища */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* нет хранилища */ } },
};

let conn = null;
let server = null;            // последнее состояние с сервера
let epoch = 0;                // номер подключения: растёт на каждый welcome
let pending = null;           // отправленный ответ, который сервер ещё не показал в состоянии
let replaced = false;         // код 4001
let renaming = false;         // открыта форма «Сменить имя или зверя»
let draftBox = { key: null };
let shown = { key: null, view: null, at: 0, screen: FALLBACK };
let sentTimer = null;         // таймер для «Ответ принят», если сервер убрал timer после ответа
const form = { name: store.get(LS.LAST_NAME) || '', avatar: store.get(LS.LAST_AVATAR), error: null, notice: null, busy: false, touchedAvatar: false };

// ---------------------------------------------------------------- отправка ввода

/** Как выглядит экран, пока сервер ещё не подтвердил ответ. ready — прошло 250 мс после нажатия. */
const OPTIMISTIC = {
  answer: (d, p, ready) => (ready ? { screen: 'answered', data: { options: d.options, myAnswer: p.index } } : { data: { ...d, chosen: p.index } }),
  number: (d, p, ready) => (ready ? { screen: 'numSent', data: { unit: d.unit, value: p.value } } : { data: { ...d, busy: true } }),
  final: (d, p, ready) => (ready ? { screen: 'finalSent', data: { index: d.index, count: d.count, options: d.options, picks: p.picks } } : { data: { ...d, busy: true } }),
  tf: (d, p) => ({ data: { ...d, myValue: p.value } }),
  gift: (d, p) => ({ data: { ...d, myBox: p.box } }),
  pick: (d, p) => ({ data: { ...d, picked: p.catId } }),
  vote: (d, p) => ({ data: { ...d, myVote: p.catId } }),
};
/** Сервер уже учёл ответ (экран при этом тот же). */
const ACKED = {
  tf: (d) => d.myValue != null,
  gift: (d) => d.myBox != null,
  pick: (d) => d.picked != null,
  vote: (d, p) => d.picked != null || d.myVote === p.catId,
};

/** Ответ на задание: один раз на экран (голос за тему можно менять). Потерялся при обрыве — уйдёт снова после реконнекта. */
function submit(type, payload) {
  if (!server || server.paused) return;
  if (pending && type !== C2S.VOTE) return;
  const p = { type, payload, phaseKey: server.phaseKey, screen: server.screen, ready: false, epoch: -1 };
  pending = p;
  if (send(type, payload)) p.epoch = epoch;
  ctx.tap();
  render();
  setTimeout(() => { if (pending === p) { p.ready = true; render(); } }, SENT_DELAY);
}

function reconcilePending(s) {
  const p = pending;
  if (!p) return;
  if (s.phaseKey !== p.phaseKey || s.screen !== p.screen || ACKED[p.type]?.(s.data, p.payload)) { pending = null; return; }
  // Сервер ждёт ответа, а мы его уже отправляли в прошлом подключении → он не дошёл
  if (p.epoch !== epoch && !s.paused && send(p.type, p.payload)) p.epoch = epoch;
}

const send = (type, payload) => !!conn?.send(type, payload);

const ctx = {
  form,
  submit,
  rerender: () => render(),
  tap() { vibrate(VIBE.tap); clickSound(); },
  /** Черновик ответа (цифры, галочки) — живёт до конца фазы. */
  draft(s) {
    if (draftBox.key !== s.phaseKey) draftBox = { key: s.phaseKey, digits: '', picks: new Set(), sure: false };
    return draftBox;
  },
  /** Команда VIP: start / again. Кнопка занята, пока сервер не сменит экран (или 3 с, если не дошло). */
  command(type, btn) {
    if (btn.classList.contains('is-busy') || !send(type)) return;
    ctx.tap();
    btn.classList.add('is-busy');
    setTimeout(() => btn.classList.remove('is-busy'), 3000);
  },
  setRename(on) {
    renaming = on;
    Object.assign(form, { error: null, notice: null, busy: false, touchedAvatar: false });
    if (on && server?.me) { form.name = server.me.name; form.avatar = server.me.avatar; }
    render();
  },
  join() {
    if (form.busy) return;
    const code = validate(form);
    form.error = code ? { code } : null;
    form.notice = null;
    if (!code) {
      const name = normName(form.name);
      if (renaming && name === server?.me?.name && form.avatar === server.me.avatar) { ctx.setRename(false); return; }
      form.name = name;
      form.busy = send(C2S.JOIN, { name, avatar: form.avatar });
      if (form.busy) ctx.tap();
      else form.error = { message: 'Нет связи. Попробуй ещё раз через пару секунд' };
      document.activeElement?.blur?.();
    }
    render();
  },
  playHere() { replaced = false; connect(); },
};

// ---------------------------------------------------------------- что показать

/** Состояние для отрисовки: серверное + локальные надстройки. key — смена → полная перерисовка. */
function view() {
  if (replaced) return { key: 'local:replaced', s: { screen: 'replaced', me: null, timer: null, data: {} } };
  let s = server;
  if (!s) return null;
  if (renaming && s.me && s.phase === 'lobby') {
    const taken = (s.data.players || []).filter((p) => p.pid !== s.me.pid).map((p) => p.avatar);
    return { key: 'local:rename', s: { ...s, screen: 'join', timer: null, data: { avatars: [...AVATARS], taken, rename: true } } };
  }
  // Пока человек вводит имя, фазы на ТВ могут меняться — форму не трогаем
  if (s.screen === 'join') return { key: isFull(s.data) ? 'join:full' : 'join', s };
  if (pending) s = { ...s, ...OPTIMISTIC[pending.type](s.data, pending.payload, pending.ready) };

  // После ответа сервер может не присылать таймер — досматриваем прежний, чтобы полоса не пропадала
  if (s.timer) sentTimer = { phaseKey: s.phaseKey, timer: s.timer };
  else if (s.paused) sentTimer = null;
  else if (/^(answered|numSent|finalSent)$/.test(s.screen) && sentTimer?.phaseKey === s.phaseKey && !sentTimer.timer.paused) s = { ...s, timer: sentTimer.timer };
  return { key: `${s.phaseKey}:${s.screen}`, s };
}

function render() {
  const v = view();
  if (!v) return;
  const { key, s } = v;
  const prev = shown.view;
  const screen = SCREENS[s.screen] || FALLBACK;
  if (key !== shown.key) {
    const first = !prev;
    app.dataset.screen = s.screen;
    app.replaceChildren(screen.mount(s, ctx));
    scrollTo(0, 0);
    shown = { key, view: s, at: performance.now(), screen };
    const vibe = screen.vibe?.(s);
    if (vibe && !first) vibrate(vibe);
  } else {
    shown.view = s;
    const bar = app.querySelector('[data-timer]');
    if (bar) bar.hidden = !s.timer;
  }
  updateHeader(app, s.me, prev?.me && s.me?.pid === prev.me.pid ? prev.me.score : null);
  screen.update?.(app, s, prev, ctx);
  pauseEl.hidden = !(s.paused && s.me);
  kickTimer();
}

const kickTimer = createTimerLoop(() => shown.view, () => conn?.serverNow() ?? Date.now(), (ms, s) => {
  if (ms <= TIME_UP_MARGIN && !pending) shown.screen.timeUp?.(s, ctx);
});

// ---------------------------------------------------------------- нажатия и поле имени

app.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn || btn.disabled || performance.now() - shown.at < GHOST_TAP) return;
  shown.screen.acts?.[btn.dataset.act]?.(btn, shown.view, ctx);
});
app.addEventListener('input', (e) => {
  if (!e.target.matches('.ph-input')) return;
  form.name = e.target.value;
  if (/^NAME_/.test(form.error?.code || '')) form.error = null;
  render();
});
app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.ph-input')) e.target.blur(); });
document.addEventListener('touchstart', () => {}, { passive: true });   // включает :active в iOS Safari
document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input')) e.preventDefault(); });

// ---------------------------------------------------------------- связь

let offlineTimer = null;
function setOnline(ok) {
  if (ok) { clearTimeout(offlineTimer); offlineTimer = null; offlineEl.hidden = true; }
  else offlineTimer ??= setTimeout(() => { offlineEl.hidden = false; }, OFFLINE_DELAY);
}

function onState(s) {
  replaced = false;
  if (server && s.game !== server.game) pending = null;
  server = s;
  if (s.me) {
    form.notice = null;
    if (renaming && (s.phase !== 'lobby' || (form.busy && s.me.name === form.name && s.me.avatar === form.avatar))) finishJoin();
    if (!renaming) form.busy = false;
  } else {
    renaming = false;
  }
  reconcilePending(s);
  render();
}

function finishJoin() {
  if (form.busy) { store.set(LS.LAST_NAME, form.name); store.set(LS.LAST_AVATAR, form.avatar); }
  renaming = false;
  form.busy = false;
  form.error = null;
}

function onMessage(m) {
  switch (m.type) {
    case S2C.WELCOME:
      if (m.v && m.v !== PROTOCOL_VERSION && loadFresh(m.v)) return;
      epoch++;
      setOnline(true);
      if (!m.pid) store.del(LS.PID);          // сервер нас не знает (перезапуск, удаление) — входим заново
      if (form.busy) { form.busy = false; render(); }
      break;
    case S2C.JOINED:
      store.set(LS.PID, m.pid);
      conn?.setPid(m.pid);
      finishJoin();
      break;
    case S2C.KICKED: onKicked(); break;
    case S2C.ERROR: onError(m); break;
    case S2C.PONG: lastPong = m.t; break;
    default:
  }
}

/** Сервер новее страницы (браузер достал её из кэша) — один раз открываем её заново мимо кэша. */
function loadFresh(v) {
  try {
    if (sessionStorage.getItem('np.fresh') === String(v)) return false;   // уже пробовали — играем как есть
    sessionStorage.setItem('np.fresh', String(v));
  } catch { return false; }
  location.replace(`${location.pathname}?fresh=${Date.now()}`);
  return true;
}

function onKicked() {
  store.del(LS.PID);
  conn?.setPid(null);
  pending = null;
  renaming = false;
  Object.assign(form, { busy: false, error: null, notice: 'Тебя убрали из игры. Можно зайти снова' });
  // не ждём реконнекта: сразу показываем форму входа
  if (server?.me) onState({ ...server, me: null, screen: 'join', paused: false, timer: null, data: { avatars: [...AVATARS], taken: [], full: false, gameRunning: false } });
}

function onError(m) {
  if (shown.view?.screen === 'join' && (form.busy || renaming)) {
    form.busy = false;
    form.error = { code: m.code, message: m.message };
    if (m.code === 'AVATAR_TAKEN') form.avatar = null;
    render();
  } else if (pending && m.code === 'PAUSED') {
    pending.epoch = -1;                       // нажато в момент паузы — отправим после неё
  } else if (pending && m.code === 'BAD_INPUT') {
    pending = null;
    shown.key = null;
    render();
  }
  // BAD_PHASE, ALREADY и прочее — молча: следующий экран пришлёт сервер
}

// Обычно хватает реконнекта внутри net.js. Но если телефон спал или Wi‑Fi «завис», закрытие мёртвого сокета
// может тянуться до минуты — тогда открываем новое соединение, не дожидаясь (старое сервер закроет сам).
let generation = 0;
let lastHeard = Date.now();
let lastPong = 0;             // t последнего ping, на который ответил сервер
async function connect() {
  const my = ++generation;
  const old = conn;
  conn = null;
  old?.close();
  const live = (fn) => (arg) => { if (my === generation) { lastHeard = Date.now(); fn(arg); } };
  const c = await openConnection({
    role: 'player',
    pid: store.get(LS.PID),
    onState: live(onState),
    onMessage: live(onMessage),
    onStatus(st) {
      if (my !== generation) return;
      if (st === 'open') lastHeard = Date.now();        // «на связи» — только после welcome, а не когда сокет открылся
      if (st === 'replaced') { replaced = true; pending = null; render(); }
      if (st === 'kicked' && server?.me) onKicked();
      if (st !== 'open' || isMock()) setOnline(st === 'open' || st === 'replaced');
    },
  });
  if (my !== generation) { c.close(); return; }
  conn = c;
  if (c.status !== 'open') setOnline(false);
}

const STALE = 10000;          // ping уходит каждые 5 с: столько тишины — связь мертва
const PROBE_WAIT = 2500;      // пинг через ngrok — около 0,5 с, на мобильном интернете дольше
if (!isMock()) {
  setInterval(() => { if (!document.hidden && !replaced && conn && Date.now() - lastHeard > STALE) reopen(); }, 2000);
  // Экран разблокировали или сменилась сеть (Wi‑Fi ↔ LTE): сокет может лишь казаться живым — проверяем пингом
  const probe = () => {
    if (document.hidden || replaced || conn?.status !== 'open') return;
    const asked = Date.now(), my = generation;
    conn.send(C2S.PING, { t: asked });
    setTimeout(() => { if (my === generation && !document.hidden && !replaced && conn?.status === 'open' && lastPong < asked) reopen(); }, PROBE_WAIT);
  };
  document.addEventListener('visibilitychange', probe);
  addEventListener('pageshow', probe);
  addEventListener('online', probe);
  navigator.connection?.addEventListener?.('change', probe);
}
function reopen() { lastHeard = Date.now(); connect(); }

// ---------------------------------------------------------------- экранная клавиатура (только поле имени)

const vv = window.visualViewport;
let fullHeight = innerHeight, fullWidth = innerWidth;
function onViewport() {
  const typing = document.activeElement?.matches?.('.ph-input');
  if (!typing || innerWidth !== fullWidth) { fullHeight = innerHeight; fullWidth = innerWidth; }
  const h = vv?.height ?? innerHeight;
  const open = !!typing && h < fullHeight * 0.75;
  const root = document.documentElement;
  root.style.setProperty('--vvh', `${Math.round(h)}px`);
  root.style.setProperty('--vvt', `${Math.round(vv?.offsetTop ?? 0)}px`);
  root.classList.toggle('kb-open', open);
}
vv?.addEventListener('resize', onViewport);
vv?.addEventListener('scroll', onViewport);
addEventListener('resize', onViewport);
app.addEventListener('focusin', onViewport);
app.addEventListener('focusout', () => setTimeout(onViewport, 50));

// ---------------------------------------------------------------- щелчок (поток D), по умолчанию выключен

let clickSound = () => {};
import('/perepoloh/js/sound/phone-click.js?v=ca92c8a6e6').then((m) => {
  if (store.get('np.click') === '1') { m.enableClick(true); clickSound = () => m.click(); }
}).catch(() => { /* звук на телефоне необязателен */ });

keepAwake();
onViewport();
connect();
