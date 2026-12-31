// Общие куски телефона: шапка, таймер-полоса, жетоны, тексты.
import { esc, fmtNum, placeMedal } from '/perepoloh/js/shared/protocol.js?v=ca92c8a6e6';

export { esc, fmtNum };

/** HTML-строка → DocumentFragment. */
export function frag(html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  return t.content;
}

export function token(p, cls = '') {
  return `<span class="token ${cls}" style="--c:var(--pc-${Number(p?.color) || 1})"><span class="token__emoji">${esc(p?.avatar)}</span></span>`;
}

// ---------- тексты ----------
/** plural(5, 'очко', 'очка', 'очков') */
export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  return b === 1 ? one : b >= 2 && b <= 4 ? few : many;
}
export const points = (n) => `${fmtNum(n)}\u00a0${plural(n, 'очко', 'очка', 'очков')}`;
export const medal = (place) => (place <= 3 ? ` ${placeMedal(place)}` : '');
/** «Ты на 2-м месте 🥈» — U+2060 после дефиса, чтобы строка не рвалась. */
export const placeLine = (me) => (me ? `Ты на ${me.place}-\u2060м\u00a0месте${medal(me.place)}` : '');
/** Год пишем как есть, остальные числа — с пробелами между тысячами. */
export function numText(v, unit) {
  const n = Number(v);
  return unit === 'год' || Math.abs(n) < 10000 ? String(n).replace('-', '−') : fmtNum(n);
}
/** Стабильный «случайный» выбор: одна и та же фраза, пока экран не сменился. */
export function pickBy(key, list) {
  let h = 0;
  for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}
/** Классы уменьшения шрифта для длинных текстов (phone-app.css). */
export function longCls(text) {
  const n = [...String(text ?? '')].length;
  return n > 48 ? ' is-xlong' : n > 28 ? ' is-long' : '';
}

// ---------- шапка ----------
export function header(me) {
  if (!me) return '';
  return `<header class="ph-head">${token(me)}<span class="ph-head__name">${esc(me.name)}</span>`
    + `<span class="mult" ${me.mult === 2 ? '' : 'hidden'}>×2</span>`
    + `<span class="ph-head__score" aria-label="Очки: ${me.score}"><span class="ph-head__num">${fmtNum(me.score)}</span></span></header>`;
}

/** Обновить счёт/имя без перерисовки; from — прежний счёт: если изменился, число «подпрыгивает». */
export function updateHeader(root, me, from) {
  const head = root.querySelector('.ph-head');
  if (!head || !me) return;
  head.querySelector('.ph-head__name').textContent = me.name;
  head.querySelector('.mult').hidden = me.mult !== 2;
  const num = head.querySelector('.ph-head__num');
  num.textContent = fmtNum(me.score);
  num.parentElement.setAttribute('aria-label', `Очки: ${me.score}`);
  if (from != null && from !== me.score) {
    num.classList.remove('is-pop');
    void num.offsetWidth;            // перезапуск анимации
    num.classList.add('is-pop');
  }
}

// ---------- таймер ----------
export function timerBar(timer) {
  return `<div class="timer-bar ph-timer" data-timer role="timer" ${timer ? '' : 'hidden'}><span class="timer-bar__fill"></span></div>`;
}

/** Сколько мс осталось (ARCHITECTURE.md §4.4). */
export function remainingMs(timer, serverNow) {
  const ms = timer.paused || timer.endsAt == null ? timer.remaining : timer.endsAt - serverNow;
  return Math.max(0, Math.min(timer.duration, ms));
}

/**
 * Один rAF-цикл на страницу; крутится, только пока на экране есть таймер.
 * getView() → текущее показанное состояние; onTick(ms, view) — остаток (для автоотправки).
 * @returns {() => void} kick — запустить цикл после смены состояния
 */
export function createTimerLoop(getView, serverNow, onTick) {
  let raf = 0;
  function frame() {
    raf = 0;
    const view = getView();
    const bar = document.querySelector('[data-timer]');
    const t = view?.timer;
    if (!bar || !t) return;
    const ms = remainingMs(t, serverNow());
    const danger = view.phase === 'blitz' ? 3000 : 5000;
    bar.style.setProperty('--p', (ms / t.duration).toFixed(4));
    bar.classList.toggle('timer-bar--danger', ms <= Math.min(danger, t.duration / 2));
    const sec = Math.ceil(ms / 1000);
    if (bar.dataset.sec !== String(sec)) {
      bar.dataset.sec = String(sec);
      bar.setAttribute('aria-label', `${sec} ${plural(sec, 'секунда', 'секунды', 'секунд')}`);
    }
    if (t.paused) return;            // на паузе ничего не движется
    onTick?.(ms, view);
    if (ms > 0 && !raf) raf = requestAnimationFrame(frame);
  }
  return () => { if (!raf) raf = requestAnimationFrame(frame); };
}
