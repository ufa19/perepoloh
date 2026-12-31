// Форма входа и «Сменить имя или зверя»: имя ≤12, сетка 12 аватаров, ошибки, «зал полон».
import { LIMITS, ERR_TEXT, normName, nameLen } from '/perepoloh/js/shared/protocol.js?v=ca92c8a6e6';
import { esc, frag } from './ui.js?v=ca92c8a6e6';

/** Какой экран рисовать: при полном зале форма бесполезна. */
export const isFull = (data) => !!data.full && !data.rename;

/**
 * form — живёт в main.js между перерисовками, чтобы набранное имя не терялось:
 * { name, avatar, error, notice, busy }
 */
export function mountJoin(state, { form }) {
  const d = state.data;
  if (isFull(d)) {
    return frag(`<main class="ph-main"><div class="ph-watch"><div class="ph-watch__tv">🎄</div>
      <h1 class="ph-title">Зал полон</h1>
      <p class="ph-sub">Уже ${LIMITS.MAX_PLAYERS} игроков. Болей за своих у\u00a0экрана! Если кто-\u2060то уйдёт, здесь откроется вход.</p></div></main>`);
  }
  const title = d.rename ? '' : `<img class="ph-logo" src="/perepoloh/img/logo.svg" alt="Новогодний переполох">`;
  const el = frag(`${title}
    <main class="ph-main ph-main--top">
      <p class="ph-note" data-notice hidden></p>
      <div class="ph-field ph-field--name"><label class="ph-label" for="ph-name">Как тебя зовут?</label>
        <input class="ph-input" id="ph-name" type="text" maxlength="${LIMITS.NAME_MAX}" autocomplete="off" autocorrect="off" spellcheck="false"
          autocapitalize="words" enterkeyhint="done" placeholder="Например, Оля" aria-describedby="ph-error">
        <p class="ph-error" id="ph-error" role="alert" hidden></p></div>
      <div class="ph-field ph-field--zoo"><span class="ph-label" id="ph-zoo">Выбери себе зверя</span>
        <ul class="ph-emoji-grid" aria-labelledby="ph-zoo">${d.avatars.map((a, i) =>
    `<li><button type="button" class="ph-emoji" data-act="avatar" data-avatar="${esc(a)}" style="--c:var(--pc-${(i % 12) + 1})"><span>${esc(a)}</span></button></li>`).join('')}</ul></div>
    </main>
    <footer class="ph-foot"><button type="button" class="btn btn--lg btn--block" data-act="join">${d.rename ? 'Сохранить' : 'Я в игре! 🎄'}</button>
      ${d.rename ? '<button type="button" class="btn btn--ghost btn--block" data-act="cancelRename">Отмена</button>' : ''}</footer>`);
  el.querySelector('.ph-input').value = form.name;
  return el;
}

/** Живые части: занятые аватары, ошибка, доступность кнопки. Поле имени не трогаем — человек печатает. */
export function updateJoin(root, state, { form }) {
  const d = state.data;
  if (isFull(d)) return;
  const taken = new Set(d.taken);
  if (form.avatar && !form.busy && (taken.has(form.avatar) || !d.avatars.includes(form.avatar))) {
    // выбранного зверя заняли, пока человек вводил имя
    if (form.touchedAvatar) form.error = { code: 'AVATAR_TAKEN' };
    form.avatar = null;
  }
  for (const b of root.querySelectorAll('.ph-emoji')) {
    const a = b.dataset.avatar, isTaken = taken.has(a) && a !== form.avatar;
    b.classList.toggle('is-taken', isTaken);
    b.disabled = isTaken;
    if (isTaken) { b.setAttribute('aria-label', `${a} занят`); b.removeAttribute('aria-pressed'); }
    else { b.removeAttribute('aria-label'); b.setAttribute('aria-pressed', String(a === form.avatar)); }
  }
  const code = form.error?.code;
  const err = root.querySelector('.ph-error');
  const text = code ? (ERR_TEXT[code] || form.error.message || 'Не получилось. Попробуй ещё раз') : '';
  if (err.textContent !== text) err.textContent = text;
  err.hidden = !text;
  root.querySelector('.ph-input').setAttribute('aria-invalid', String(/^NAME_/.test(code || '')));

  const note = root.querySelector('[data-notice]');
  const noteText = form.notice || (d.gameRunning ? 'Игра уже идёт — присоединяйся!' : '');
  note.textContent = noteText;
  note.hidden = !noteText;

  const btn = root.querySelector('[data-act="join"]');
  const ready = !validate(form);
  btn.classList.toggle('is-disabled', !ready);     // не disabled: по нажатию подскажем, чего не хватает
  btn.setAttribute('aria-disabled', String(!ready));
  btn.classList.toggle('is-busy', !!form.busy);
}

/** @returns {string|null} код ошибки */
export function validate(form) {
  const name = normName(form.name);
  if (!name) return 'NAME_EMPTY';
  if (nameLen(name) > LIMITS.NAME_MAX) return 'NAME_TOO_LONG';
  if (!form.avatar) return 'BAD_AVATAR';
  return null;
}
