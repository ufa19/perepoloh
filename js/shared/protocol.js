// «Новогодний переполох» — общий протокол (ES-модуль).
// Источник истины — docs/ARCHITECTURE.md. Этот файл ЗАМОРОЖЕН: потоки его не меняют.
// Браузер: import { PHASE, C2S } from '/perepoloh/js/shared/protocol.js?v=ca92c8a6e6'
// Сервер (CommonJS): const P = await import('../public/js/shared/protocol.js?v=ca92c8a6e6')
//   (работает, потому что в public/js/package.json стоит "type": "module").

export const PROTOCOL_VERSION = 1;
export const WS_PATH = '/ws';

/** Фазы серверной машины состояний (state.phase). */
export const PHASE = Object.freeze({
  LOBBY: 'lobby',
  INTRO: 'intro',
  DOUBLE: 'double',            // плашка «Очки ×2» перед первым раундом второй половины
  ROUND_INTRO: 'roundIntro',
  CHOOSE: 'choose',            // data.mode: 'player' | 'vote'
  WHEEL: 'wheel',
  CAT_REVEAL: 'catReveal',
  QUESTION: 'question',
  REVEAL: 'reveal',
  GIFT: 'gift',
  GIFT_REVEAL: 'giftReveal',
  NUMERIC: 'numeric',
  NUMERIC_REVEAL: 'numericReveal',
  BLITZ: 'blitz',
  BLITZ_REVEAL: 'blitzReveal',
  SCORES: 'scores',
  FINAL_INTRO: 'finalIntro',
  FINAL: 'final',
  FINAL_REVEAL: 'finalReveal',
  END: 'end',
});
export const PHASES = Object.freeze(Object.values(PHASE));

/** Фазы, в которых игроки что-то отправляют (players[].done имеет смысл). */
export const INPUT_PHASES = Object.freeze(['choose', 'question', 'gift', 'numeric', 'blitz', 'final']);

/** Экраны телефона (playerState.screen) — сервер выбирает экран для каждого игрока. */
export const SCREEN = Object.freeze({
  JOIN: 'join',
  LOBBY: 'lobby',
  LOBBY_VIP: 'lobbyVip',
  WATCH: 'watch',
  CHOOSE: 'choose',
  CHOOSE_WAIT: 'chooseWait',
  VOTE: 'vote',
  QUESTION: 'question',
  ANSWERED: 'answered',
  CORRECT: 'correct',
  WRONG: 'wrong',
  LATE: 'late',
  GIFT: 'gift',
  GIFT_OPEN: 'giftOpen',
  NUMERIC: 'numeric',
  NUM_SENT: 'numSent',
  NUM_RESULT: 'numResult',
  BLITZ: 'blitz',
  BLITZ_RESULT: 'blitzResult',
  FINAL: 'final',
  FINAL_SENT: 'finalSent',
  FINAL_RESULT: 'finalResult',
  MY_SCORE: 'myScore',
  END: 'end',
});
export const SCREENS = Object.freeze(Object.values(SCREEN));

/** Клиент → сервер (msg.type). Поля — см. ARCHITECTURE.md §4.2. */
export const C2S = Object.freeze({
  HELLO: 'hello',              // {role:'host'|'player', pid?:string, v:1}
  PING: 'ping',                // {t:number}
  // игрок
  JOIN: 'join',                // {name, avatar}
  START: 'start',              // VIP, только lobby
  PICK: 'pick',                // {catId}            choose/player — только chooser
  VOTE: 'vote',                // {catId}            choose/vote — можно менять
  ANSWER: 'answer',            // {index:0..3}       question — один раз
  NUMBER: 'number',            // {value:int}        numeric — один раз
  TF: 'tf',                    // {index:0..4, value:boolean} blitz — один раз на утверждение
  GIFT: 'gift',                // {box:0..2}         gift — один раз
  FINAL: 'final',              // {index:0..2, picks:number[]} final — один раз
  AGAIN: 'again',              // VIP, только end
  LEAVE: 'leave',              // игрок сам выходит (забыть pid)
  // ведущий (ТВ)
  HOST_SETTINGS: 'host:settings', // {rounds?: 8|12|16|24 (только lobby), pace?: 'calm'|'normal'|'fast' (в любой фазе)}
  HOST_START: 'host:start',
  HOST_PAUSE: 'host:pause',
  HOST_RESUME: 'host:resume',
  HOST_SKIP: 'host:skip',      // {phaseKey?} завершить текущую фазу досрочно (phaseKey уже сменился → игнор)
  HOST_KICK: 'host:kick',      // {pid}
  HOST_AGAIN: 'host:again',    // «Ещё раз» (из end; из любой фазы — тоже можно)
  HOST_LOBBY: 'host:lobby',    // вернуться в лобби, сбросив очки
  HOST_AUDIO_FAILED: 'host:audioFailed', // {qid, kind, reason} — ТВ не смог проиграть клип текущего вопроса (§3.13)
});

/** Сервер → клиент (msg.type). */
export const S2C = Object.freeze({
  WELCOME: 'welcome',          // {role, pid:string|null, now, fast:boolean, v}
  STATE: 'state',              // HostState | PlayerState
  JOINED: 'joined',            // {pid}  — сохранить в localStorage
  ERROR: 'error',              // {code, message}
  KICKED: 'kicked',            // {}     — забыть pid, показать join
  PONG: 'pong',                // {t, now}
});

export const ERR = Object.freeze({
  BAD_MESSAGE: 'BAD_MESSAGE',
  NOT_JOINED: 'NOT_JOINED',
  NAME_EMPTY: 'NAME_EMPTY',
  NAME_TOO_LONG: 'NAME_TOO_LONG',
  NAME_TAKEN: 'NAME_TAKEN',
  AVATAR_TAKEN: 'AVATAR_TAKEN',
  BAD_AVATAR: 'BAD_AVATAR',
  ROOM_FULL: 'ROOM_FULL',
  NOT_VIP: 'NOT_VIP',
  BAD_PHASE: 'BAD_PHASE',
  BAD_INPUT: 'BAD_INPUT',
  ALREADY: 'ALREADY',
  PAUSED: 'PAUSED',
});

/** Тексты ошибок для телефона (русский, нейтральный род). */
export const ERR_TEXT = Object.freeze({
  NAME_EMPTY: 'Напиши имя',
  NAME_TOO_LONG: 'Имя длинновато — до 12 букв',
  NAME_TAKEN: 'Такое имя уже есть — добавь букву',
  AVATAR_TAKEN: 'Этого зверя уже взяли',
  BAD_AVATAR: 'Выбери зверя',
  ROOM_FULL: 'Зал полон: уже 12 игроков',
  NOT_VIP: 'Запускает игру VIP',
  BAD_PHASE: 'Уже поздно — смотри на экран',
  PAUSED: 'Пауза',
});

/** Аватары-эмодзи: ровно 12, порядок = порядок в сетке на телефоне. */
export const AVATARS = Object.freeze(['🦊', '🐻', '🐰', '🐧', '🦄', '🐸', '🐼', '🐱', '🦉', '🐶', '🐯', '🐨']);

export const LIMITS = Object.freeze({
  MAX_PLAYERS: 12,
  NAME_MAX: 12,                // в кодпоинтах, после trim и схлопывания пробелов
  NUM_MAX_DIGITS: 7,
  ROUNDS: [8, 12, 16, 24],
  DEFAULT_ROUNDS: 16,
  PACES: ['calm', 'normal', 'fast'],
});

/** Темп игры (длительности фаз): settings.pace. */
export const PACE_LABEL = Object.freeze({ calm: 'Спокойно', normal: 'Обычно', fast: 'Быстро' });

/** Режимы выбора темы для классического раунда. */
export const MODE = Object.freeze({ PLAYER: 'player', VOTE: 'vote', WHEEL: 'wheel', MYSTERY: 'mystery' });

/** Тип раунда. */
export const KIND = Object.freeze({ CLASSIC: 'classic', NUMERIC: 'numeric', BLITZ: 'blitz', FINAL: 'final' });

export const KIND_LABEL = Object.freeze({
  classic: { icon: '❓', label: 'Классический вопрос' },
  numeric: { icon: '🎯', label: 'Ближе всех' },
  blitz:   { icon: '⚡', label: 'Блиц: правда или ложь' },
  final:   { icon: '🛷', label: 'Финал' },
});

export const MODE_LABEL = Object.freeze({
  player:  { badge: 'Выбор отстающего', cls: 'badge--pink' },
  vote:    { badge: 'Голосование',      cls: 'badge--mint' },
  wheel:   { badge: '🎡 Колесо фортуны', cls: 'badge--gold' },
  mystery: { badge: 'Тёмная лошадка',   cls: 'badge--pink' },
});

/** Настроение Пломбира → файл картинки. */
export const HOST_IMG = Object.freeze({
  normal: '/perepoloh/img/plombir.svg',
  happy: '/perepoloh/img/plombir-happy.svg',
  sly: '/perepoloh/img/plombir-sly.svg',
});

/** Буквы/фигуры вариантов. */
export const OPT = Object.freeze([
  { key: 'a', cls: 'opt--a', shape: '★' },
  { key: 'b', cls: 'opt--b', shape: '●' },
  { key: 'c', cls: 'opt--c', shape: '▲' },
  { key: 'd', cls: 'opt--d', shape: '◆' },
]);

/** Подарки мешка (базовые очки, умножаются на mult). */
export const PRIZE = Object.freeze({
  gift:  { emoji: '🎁', label: 'Подарок!', base: 300 },
  socks: { emoji: '🧦', label: 'Носки',    base: 0 },
  coal:  { emoji: '🪨', label: 'Уголёк',   base: -200 },
});

/** Настроения музыки (sound.music(mood)). */
export const MOODS = Object.freeze(['lobby', 'calm', 'question', 'tension', 'wheel', 'final', 'end', 'off']);

/** Рекомендуемое соответствие фаза → настроение музыки (ТВ-клиент может уточнять). */
export const PHASE_MOOD = Object.freeze({
  lobby: 'lobby', intro: 'calm', double: 'calm', roundIntro: 'calm', choose: 'question', wheel: 'wheel',
  catReveal: 'calm', question: 'question', reveal: 'calm', gift: 'question', giftReveal: 'calm',
  numeric: 'tension', numericReveal: 'calm', blitz: 'tension', blitzReveal: 'tension', scores: 'calm',
  finalIntro: 'final', final: 'final', finalReveal: 'final', end: 'end',
});

/** Имена звуковых эффектов (sound.play(name)). Совпадают с таблицей DESIGN.md §8. */
export const SFX = Object.freeze([
  'join', 'whoosh', 'roundStinger', 'doubleFanfare', 'tick', 'tickUrgent', 'timeUp', 'questionIn',
  'answerIn', 'vote', 'select', 'reveal', 'wheelTick', 'wheelStop', 'coin', 'countUp', 'swoosh',
  'leaderChange', 'giftJingle', 'sockBoing', 'coalThud', 'slyLaugh', 'pinDrop', 'drumroll', 'bullseye',
  'blitzStart', 'stampTrue', 'stampFalse', 'finalFanfare', 'sleighBells', 'fanfare', 'fireworks',
  'pauseOn', 'pauseOff',
]);

/** Ключи localStorage. */
export const LS = Object.freeze({
  PID: 'np.pid',
  LAST_NAME: 'np.name',
  LAST_AVATAR: 'np.avatar',
  SOUND: 'np.sound',
  HOST_PANEL: 'np.panel',
});

// ---------- маленькие общие помощники (чистые функции) ----------

/** «1 840», «−400», «+1 200» — тонкий неразрывный пробел между тысячами, настоящий минус. */
export function fmtNum(n) {
  const s = Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  return (n < 0 ? '−' : '') + s;
}
export function fmtGain(n) {
  if (n > 0) return '+' + fmtNum(n);
  if (n < 0) return fmtNum(n);
  return '+0';
}
/** «2-е место» с word joiner после дефиса (см. DESIGN.md §3 «Переносы»). */
export function fmtPlace(n) { return `${n}-\u2060е`; }
export function placeMedal(n) { return n === 1 ? '🥇' : n === 2 ? '🥈' : n === 3 ? '🥉' : String(n); }
/** Экранирование для innerHTML. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
/** Нормализация имени игрока: trim, схлопнуть пробелы, убрать управляющие символы. */
export function normName(s) {
  return String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
}
export function nameLen(s) { return [...String(s)].length; }

// ---------- Аудио-вопросы («Угадай мелодию» и др.), ARCHITECTURE.md §3.11 ----------

/** Голоса синтезатора для audio.kind === 'synth'. */
export const AUDIO_VOICES = Object.freeze(['bells', 'piano', 'flute', 'brass', 'strings']);
/** Виды audio: synth — синтез нот; file — /audio/*.mp3; deezer — 30-с превью через /api/preview/:id; youtube — IFrame Player API. */
export const AUDIO_KINDS = Object.freeze(['synth', 'file', 'deezer', 'youtube']);
/** Значения по умолчанию для длины клипа, сек. */
export const AUDIO_DEFAULT_DURATION = Object.freeze({ file: 15, deezer: 15, youtube: 12 });
export const PREVIEW_PATH = '/api/preview/';   // + trackId

/**
 * Разбор нотной строки: 'E5/8 E5/8 E5/4 R/4 G5/8. C5/16 | C4+E4+G4/2'
 * Токен: <Нота A–G><#|b?><октава 0–8>/<1|2|4|8|16>[.]  ·  R/<длит> — пауза  ·  '|' игнорируется  ·  аккорд: 'C4+E4+G4/2'.
 * Возвращает [{ midi: number[] (пусто = пауза), beats: number }], где beats в четвертях (1/4 → 1, 1/8 → 0.5, точка ×1.5).
 * Бросает Error с номером токена при ошибке. MIDI: C4 = 60, A4 = 69.
 */
export function parseNotes(str) {
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const out = [];
  const tokens = String(str).trim().split(/\s+/).filter((t) => t && t !== '|');
  tokens.forEach((tok, i) => {
    const m = /^([^/]+)\/(1|2|4|8|16)(\.?)$/.exec(tok);
    if (!m) throw new Error(`parseNotes: токен ${i + 1} «${tok}»`);
    const beats = (4 / Number(m[2])) * (m[3] ? 1.5 : 1);
    if (m[1] === 'R') { out.push({ midi: [], beats }); return; }
    const midi = m[1].split('+').map((n) => {
      const nm = /^([A-G])([#b]?)([0-8])$/.exec(n);
      if (!nm) throw new Error(`parseNotes: нота «${n}» в токене ${i + 1}`);
      return 12 * (Number(nm[3]) + 1) + SEMI[nm[1]] + (nm[2] === '#' ? 1 : nm[2] === 'b' ? -1 : 0);
    });
    out.push({ midi, beats });
  });
  return out;
}
/** Длительность synth-клипа в секундах. */
export function notesDuration(str, bpm) { return parseNotes(str).reduce((s, n) => s + n.beats, 0) * 60 / bpm; }
export function midiToHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
