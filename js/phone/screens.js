// Экраны телефона: SCREENS[screen] = { mount(state, ctx) → Node, update?(root, state, prev, ctx), acts?, vibe? }.
//   mount  — содержимое .ph-app (разметка из public/design/phone-mockups.html);
//   update — живые части; вызывается сразу после mount и на каждое новое состояние с тем же screenKey;
//   acts   — обработчики нажатий на [data-act]; vibe(state) — вибрация при появлении экрана.
import { HOST_IMG, OPT, PRIZE, LIMITS, fmtGain, placeMedal } from '/perepoloh/js/shared/protocol.js?v=ca92c8a6e6';
import { esc, frag, token, header, timerBar, points, placeLine, numText, pickBy, longCls, fmtNum, plural } from './ui.js?v=ca92c8a6e6';
import { mountJoin, updateJoin } from './join.js?v=ca92c8a6e6';
import { createKeypad } from './keypad.js?v=ca92c8a6e6';
import { VIBE } from './haptics.js?v=ca92c8a6e6';

/** Бегущее многоточие; склеено с последним словом, чтобы не уезжало на новую строку одно. */
const dots = (html) => html.replace(/(\S+)$/, '<span class="ph-nowrap">$1<span class="ph-dots"></span></span>');
const head = (s, withTimer = false) => header(s.me) + (withTimer ? timerBar(s.timer) : '');
const main = (html, foot = '') => `<main class="ph-main">${html}</main>${foot && `<footer class="ph-foot">${foot}</footer>`}`;
const watch = (icon, title, sub = '') =>
  `<div class="ph-watch"><div class="ph-watch__tv">${icon}</div><h1 class="ph-title">${title}</h1>${sub && `<p class="ph-sub">${sub}</p>`}</div>`;

// ---------- «смотри на экран»: подпись по фазе (ARCHITECTURE.md §7.2) ----------
const ROUND_SUB = { numeric: '🎯 Ближе всех', blitz: '⚡ Правда или ложь', final: '🛷 Финал' };
function watchText(s) {
  const r = s.round;
  switch (s.phase) {
    case 'intro': return ['📺', 'Сейчас всё начнётся'];
    case 'double': return ['📺', 'Очки ×2!'];
    case 'roundIntro': return ['📺', r ? `Раунд ${r.n}${ROUND_SUB[r.kind] ? `<br>${ROUND_SUB[r.kind]}` : ''}` : ''];
    case 'wheel': return ['🎡', dots('Крутится колесо')];
    case 'catReveal': {
      const cat = s.data?.cat;
      if (r?.mode === 'mystery') return ['🐴', 'Тема-\u2060сюрприз!'];
      return cat ? [`<span class="ph-watch__cat">${esc(cat.emoji)}</span>`, `Тема: ${esc(cat.title)}`] : ['📺', ''];
    }
    case 'question': return ['📺', 'Сейчас покажем ответ'];
    case 'reveal': return ['📺', 'Следующий вопрос\u00a0— твой'];
    case 'gift': case 'giftReveal': return ['🎁', 'Мешок Деда Мороза\u00a0— у\u00a0тех, кто ошибся'];
    case 'numeric': case 'blitz': case 'final': return ['📺', 'Скоро и\u00a0твой ход'];
    case 'finalIntro': return ['🛷', 'Финал! Гонка на санях'];
    default: return ['📺', ''];
  }
}

const result = (kind, icon, title, body) =>
  `<div class="ph-result ph-result--${kind}"><div class="ph-result__icon">${icon}</div><h1 class="ph-result__title">${title}</h1>${body}</div>`;
const gain = (n) => `<p class="ph-result__points${n < 0 ? ' is-minus' : ''}">${fmtGain(n)}</p>`;
const place = (text) => (text ? `<p class="ph-result__place">${text}</p>` : '');
const sent = (badge, extra = '', cls = '') =>
  `<div class="ph-sent ${cls}">${badge}<h1 class="ph-title">Ответ принят!</h1>${extra}<p class="ph-sub">${dots('Ждём остальных')}</p></div>`;
const right = (text) => `<p class="ph-sub">Правильно: <b class="ph-right">«${esc(text)}»</b></p>`;
const progress = (d) =>
  `<div class="ph-progress" role="img" aria-label="${d.index + 1} из ${d.count}">${Array.from({ length: d.count }, (_, i) =>
    `<i class="${i < d.index ? 'is-done' : i === d.index ? 'is-now' : ''}"></i>`).join('')}</div>`;

// ---------- темы ----------
const topics = (options) => `<ul class="ph-topics">${options.map((c, i) =>
  `<li><button type="button" class="ph-topic" data-act="topic" data-id="${esc(c.id)}" aria-pressed="false" style="--i:${i}">
    <span class="ph-topic__emoji">${esc(c.emoji)}</span><span class="ph-topic__name">${esc(c.title)}</span></button></li>`).join('')}</ul>`;
function markTopics(root, id, locked) {
  root.querySelector('.ph-topics').classList.toggle('is-locked', locked);
  for (const b of root.querySelectorAll('.ph-topic')) b.setAttribute('aria-pressed', String(b.dataset.id === id));
}

// ---------- лобби ----------
const playerTokens = (players) => players.map((p) => token(p, p.connected === false ? 'token--out' : '')).join('');
const lobbyMe = (s, sub) => `<div class="ph-me">${token(s.me, s.me.vip ? 'token--vip' : '')}<p class="ph-me__name">${esc(s.me.name)}</p><p class="ph-sub" data-sub>${sub}</p></div>`;
const renameBtn = '<button type="button" class="btn btn--ghost btn--block" data-act="rename">Сменить имя или зверя</button>';
const waitVip = (s) => `Ты в игре!<br>${dots(s.data.vip && s.data.vip.pid !== s.me.pid ? `Ждём, пока ${esc(s.data.vip.name)} нажмёт «Начать»` : 'Ждём начала')}`;
function updateMe(root, s) {
  root.querySelector('.ph-me .token').style.setProperty('--c', `var(--pc-${s.me.color})`);
  root.querySelector('.ph-me .token__emoji').textContent = s.me.avatar;
  root.querySelector('.ph-me__name').textContent = s.me.name;
}
const setHtml = (el, html) => { if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; } };

// ---------- мешок ----------
const giftBtn = (i, cls, inner, attrs) => `<li><button type="button" class="ph-gift ${cls}" style="--i:${i}" ${attrs}>${inner}</button></li>`;

export const SCREENS = {
  join: {
    mount: mountJoin,
    update: (root, s, prev, ctx) => updateJoin(root, s, ctx),
    acts: {
      avatar(btn, s, ctx) { ctx.form.avatar = btn.dataset.avatar; ctx.form.touchedAvatar = true; ctx.form.error = null; ctx.rerender(); },
      join(btn, s, ctx) { ctx.join(); },
      cancelRename(btn, s, ctx) { ctx.setRename(false); },
    },
  },

  lobby: {
    mount: (s) => frag(main(lobbyMe(s, ''), renameBtn)),
    update(root, s) { updateMe(root, s); setHtml(root.querySelector('[data-sub]'), waitVip(s)); },
    acts: { rename(btn, s, ctx) { ctx.setRename(true); } },
  },

  lobbyVip: {
    mount: (s) => frag(main(`${lobbyMe(s, 'Ты в игре и запускаешь её 👑')}
      <div class="ph-vip card"><p class="ph-vip__label"></p><div class="ph-players"></div>
        <button type="button" class="btn btn--lg btn--block btn--green" data-act="start">Начать игру ▶</button>
        <p class="ph-hint">Жми, когда все зайдут</p></div>`, renameBtn)),
    update(root, s) {
      updateMe(root, s);
      root.querySelector('.ph-vip__label').textContent = `Уже с нами: ${s.data.players.length}`;
      setHtml(root.querySelector('.ph-players'), playerTokens(s.data.players));
      root.querySelector('[data-act="start"]').disabled = s.data.canStart === false;
    },
    acts: {
      start(btn, s, ctx) { ctx.command('start', btn); },
      rename(btn, s, ctx) { ctx.setRename(true); },
    },
  },

  watch: {
    mount(s) {
      const [icon, sub] = watchText(s);
      const host = s.host?.line
        ? `<figure class="host ph-host-mini"><img class="host__img" src="${HOST_IMG[s.host.mood] || HOST_IMG.normal}" alt="Пломбир"><figcaption class="bubble">${esc(s.host.line).replace(/ (?=[—–])/g, '\u00a0')}</figcaption></figure>` : '';
      return frag(head(s) + main(watch(icon, 'Смотри на экран!', sub), host));
    },
  },

  choose: {
    vibe: () => VIBE.yourTurn,
    mount: (s) => frag(head(s, true) + main(`<p class="ph-kicker">Твой ход</p><h1 class="ph-title">Выбери тему раунда</h1>${topics(s.data.options)}`)),
    update(root, s) { markTopics(root, s.data.picked, s.data.picked != null); },
    acts: { topic(btn, s, ctx) { ctx.submit('pick', { catId: btn.dataset.id }); } },
  },

  chooseWait: {
    mount(s) {
      const c = s.data.chooser;
      return frag(head(s, true) + main(`<div class="ph-watch">${c ? token(c, 'token--xl') : '<div class="ph-watch__tv">📺</div>'}
        <h1 class="ph-title">${c ? esc(c.name) : 'Отстающий'} ${dots('выбирает тему')}</h1><p class="ph-sub">Последнее место\u00a0— первое слово</p></div>`));
    },
  },

  vote: {
    mount: (s) => frag(head(s, true) + main(`<p class="ph-kicker">Голосование</p><h1 class="ph-title">За какую тему?</h1>${topics(s.data.options)}`,
      '<p class="ph-hint" data-hint></p>')),
    update(root, s) {
      const done = s.data.picked != null;
      markTopics(root, done ? s.data.picked : s.data.myVote, done);
      root.querySelector('[data-hint]').textContent = done ? 'Тема выбрана!' : s.data.myVote ? 'Можно передумать, пока идёт время' : 'Нажми на тему';
    },
    acts: { topic(btn, s, ctx) { if (btn.dataset.id !== s.data.myVote) ctx.submit('vote', { catId: btn.dataset.id }); } },
  },

  question: {
    mount: (s) => frag(`${head(s, true)}<p class="ph-hint"><span class="ph-hint__tv">📺</span>${s.data.video ? 'Смотрите на экран — там отрывок' : 'Вопрос — на экране'}</p>
      <ol class="ph-answers">${s.data.options.map((t, i) =>
    `<li><button type="button" class="ph-answer ${OPT[i].cls}${longCls(t)}" data-act="answer" data-i="${i}" style="--i:${i}"><span class="shape" aria-hidden="true">${OPT[i].shape}</span><span class="ph-answer__text">${esc(t)}</span></button></li>`).join('')}</ol>`),
    update(root, s) {
      const chosen = s.data.chosen;                      // локально: нажато, экран «принят» — через 250 мс
      root.querySelector('.ph-answers').classList.toggle('is-locked', chosen != null);
      root.querySelectorAll('.ph-answer').forEach((b, i) => b.classList.toggle('is-chosen', i === chosen));
    },
    acts: { answer(btn, s, ctx) { ctx.submit('answer', { index: Number(btn.dataset.i) }); } },
  },

  answered: {
    mount(s) {
      const i = s.data.myAnswer, o = OPT[i] || OPT[0], text = s.data.options?.[i] ?? '';
      return frag(head(s, true) + main(sent(`<div class="ph-sent__badge" aria-hidden="true">${o.shape}</div>`,
        `<p class="ph-sent__choice${longCls(text)}">${esc(text)}</p>`, o.cls)));
    },
  },

  correct: {
    vibe: () => VIBE.ok,
    mount: (s) => frag(head(s) + main(result('ok', '✓', 'Верно!', gain(s.data.gain) + place(placeLine(s.me))))),
  },
  wrong: {
    vibe: () => VIBE.bad,
    mount: (s) => frag(head(s) + main(result('bad', '✕', 'Мимо!', right(s.data.options[s.data.correct])
      + place(pickBy(s.phaseKey, ['Не беда\u00a0— ещё отыграешься! ❄️', 'Не беда\u00a0— вдруг выпадет мешок с\u00a0подарками 🎁', 'Бывает! Следующий вопрос\u00a0— твой ⭐']))))),
  },
  late: {
    mount: (s) => frag(head(s) + main(result('late', '⏰', 'Время вышло!', right(s.data.options[s.data.correct])
      + place('В\u00a0следующий раз жми смелее 😉')))),
  },

  gift: {
    mount(s) {
      const p = s.data.prizes;
      const lg = (k) => `<li>${PRIZE[k].emoji} ${p[k] ? fmtGain(p[k]) : '0'}</li>`;
      return frag(head(s, true) + main(`<img class="ph-sack" src="/perepoloh/img/sack.svg" alt=""><p class="ph-kicker">Мешок Деда Мороза</p>
        <h1 class="ph-title" data-title>Тяни подарок!</h1><ul class="ph-gift-legend">${['gift', 'socks', 'coal'].map(lg).join('')}</ul>
        <ul class="ph-gifts">${[0, 1, 2].map((i) => giftBtn(i, '', '<span>🎁</span>', `data-act="gift" data-i="${i}" aria-label="Коробка ${i + 1}"`)).join('')}</ul>`));
    },
    update(root, s) {
      const my = s.data.myBox;
      root.querySelector('.ph-gifts').classList.toggle('is-locked', my != null);
      root.querySelectorAll('.ph-gift').forEach((b, i) => {
        b.setAttribute('aria-pressed', String(i === my));
        b.classList.toggle('is-dim', my != null && i !== my);
      });
      setHtml(root.querySelector('[data-title]'), my == null ? 'Тяни подарок!' : dots('Открываем'));
    },
    acts: { gift(btn, s, ctx) { ctx.submit('gift', { box: Number(btn.dataset.i) }); } },
  },
  giftOpen: {
    vibe: (s) => (s.data.prize === 'gift' ? VIBE.ok : s.data.prize === 'coal' ? VIBE.bad : null),
    mount(s) {
      const d = s.data, my = PRIZE[d.prize];
      return frag(head(s) + main(`<p class="ph-kicker">Мешок Деда Мороза</p>
        <ul class="ph-gifts">${d.boxes.map((k, i) => (i === d.myBox
    ? giftBtn(i, 'is-open', `<span>${PRIZE[k].emoji}</span><span class="ph-gift__label">Твой</span>`, 'aria-pressed="true" tabindex="-1"')
    : giftBtn(i, 'is-dim', `<span>${PRIZE[k].emoji}</span>`, 'disabled'))).join('')}</ul>
        <div class="ph-gift-result"><h1 class="ph-result__title">${my.label}</h1>${d.gain || d.prize !== 'socks' ? gain(d.gain) : '<p class="ph-sub">Зато тепло! Очки на месте</p>'}</div>`));
    },
  },

  numeric: {
    mount(s, ctx) {
      const draft = ctx.draft(s);
      const el = frag(`${head(s, true)}${main(`<p class="ph-kicker">🎯 Ближе всех</p>
        <p class="ph-hint"><span class="ph-hint__tv">📺</span>Введи число${s.data.unit ? ` <b class="ph-unit">(${esc(s.data.unit)})</b>` : ''}</p>
        <output class="ph-num-display"></output>`, '<button type="button" class="btn btn--lg btn--block" data-act="number">Отправить</button>')}`);
      el.querySelector('.ph-main').append(createKeypad({
        value: draft.digits, maxDigits: s.data.maxDigits || LIMITS.NUM_MAX_DIGITS,
        onChange(v, changed) { if (changed) { draft.digits = v; ctx.tap(); ctx.rerender(); } },
      }));
      return el;
    },
    update(root, s, prev, ctx) {
      const v = ctx.draft(s).digits, out = root.querySelector('.ph-num-display');
      const text = v ? numText(v, s.data.unit) : '';
      setHtml(out, v ? `${text}<span class="ph-num-display__caret"></span>` : 'Нажимай цифры');
      out.classList.toggle('is-empty', !v);
      out.classList.toggle('is-long', text.length > 6);
      const btn = root.querySelector('[data-act="number"]');
      btn.disabled = !v;
      btn.classList.toggle('is-busy', !!s.data.busy);
      root.querySelector('.ph-keypad').classList.toggle('is-locked', !!s.data.busy);
    },
    acts: { number(btn, s, ctx) { const v = ctx.draft(s).digits; if (v) ctx.submit('number', { value: Number(v) }); } },
    /** Время кончается, а «Отправить» не нажато — отправляем то, что введено. */
    timeUp(s, ctx) { const v = ctx.draft(s).digits; if (v) ctx.submit('number', { value: Number(v) }); },
  },
  numSent: {
    mount(s) {
      const text = numText(s.data.value, s.data.unit);
      return frag(head(s, true) + main(sent(`<div class="ph-sent__badge ph-sent__badge--num${text.length > 6 ? ' is-long' : ''}">${text}</div>`)));
    },
  },
  numResult: {
    vibe: (s) => (s.data.value == null ? null : s.data.gain > 0 ? VIBE.ok : VIBE.bad),
    mount(s) {
      const d = s.data, n = (v) => numText(v, d.unit);
      const answer = `<p class="ph-sub">Правильно: <b class="ph-right">${n(d.answer)}</b>${d.value != null && !d.exact ? `<br>Твой ответ: <b>${n(d.value)}</b>` : ''}</p>`;
      if (d.value == null) return frag(head(s) + main(result('late', '⏰', 'Время вышло!', answer + place('В\u00a0следующий раз жми смелее 😉'))));
      const won = d.gain > 0 || d.exact;
      const title = d.exact ? 'В\u00a0точку!' : d.place === 1 ? 'Ближе всех!' : d.place === 2 ? 'Второй результат!' : won ? 'Третий результат!' : 'Чуть мимо!';
      const icon = d.exact ? '🎯' : won && d.place <= 3 ? placeMedal(d.place) : '✕';
      return frag(head(s) + main(result(won ? 'ok' : 'bad', icon, title, `${won ? gain(d.gain) : ''}${answer}${place(won ? placeLine(s.me) : 'Не беда\u00a0— ещё отыграешься! ❄️')}`)));
    },
  },

  blitz: {
    mount: (s) => frag(`${head(s, true)}${progress(s.data)}<p class="ph-blitz__statement card${longCls(s.data.text)}">${esc(s.data.text)}</p>
      <div class="ph-tf">
        <button type="button" class="ph-tf__btn ph-tf__btn--true" data-act="tf" data-v="1"><span class="ph-tf__icon" aria-hidden="true">✓</span>ПРАВДА</button>
        <button type="button" class="ph-tf__btn ph-tf__btn--false" data-act="tf" data-v="0"><span class="ph-tf__icon" aria-hidden="true">✕</span>ЛОЖЬ</button>
      </div>`),
    update(root, s) {
      const v = s.data.myValue;
      root.querySelector('.ph-tf').classList.toggle('is-locked', v != null);
      for (const b of root.querySelectorAll('.ph-tf__btn')) b.classList.toggle('is-chosen', v != null && (b.dataset.v === '1') === v);
    },
    acts: { tf(btn, s, ctx) { ctx.submit('tf', { index: s.data.index, value: btn.dataset.v === '1' }); } },
  },
  blitzResult: {
    vibe: (s) => (s.data.myValue == null ? null : s.data.myValue === s.data.truth ? VIBE.ok : VIBE.bad),
    mount(s) {
      const d = s.data, it = `<p class="ph-sub">Это <b class="ph-right">${d.truth ? 'правда' : 'ложь'}</b></p>`;
      const body = d.myValue == null ? result('late', '⏰', 'Время вышло!', it)
        : d.myValue === d.truth ? result('ok', '✓', 'Верно!', gain(d.gain) + it) : result('bad', '✕', 'Мимо!', it);
      return frag(head(s) + progress(d) + main(body));
    },
  },

  final: {
    mount: (s) => frag(`${head(s, true)}<p class="ph-kicker">Отметь все верные</p><p class="ph-final__q">${esc(s.data.text)}</p>
      <ul class="ph-toggles">${s.data.options.map((t, i) =>
    `<li><button type="button" class="ph-toggle${longCls(t)}" data-act="toggle" data-i="${i}" aria-pressed="false"><span class="ph-toggle__box"></span><span class="ph-toggle__text">${esc(t)}</span></button></li>`).join('')}</ul>
      <footer class="ph-foot"><button type="button" class="btn btn--lg btn--block" data-act="done"></button></footer>`),
    update(root, s, prev, ctx) {
      const { picks, sure } = ctx.draft(s), busy = !!s.data.busy;
      root.querySelectorAll('.ph-toggle').forEach((b, i) => b.setAttribute('aria-pressed', String(picks.has(i))));
      root.querySelector('.ph-toggles').classList.toggle('is-locked', busy);
      const btn = root.querySelector('[data-act="done"]');
      btn.textContent = picks.size ? `Готово (${picks.size})` : sure ? 'Без ответа? Да!' : 'Готово';
      btn.classList.toggle('is-busy', busy);
    },
    acts: {
      toggle(btn, s, ctx) {
        const d = ctx.draft(s), i = Number(btn.dataset.i);
        d.picks.has(i) ? d.picks.delete(i) : d.picks.add(i);
        d.sure = false;
        ctx.tap(); ctx.rerender();
      },
      done(btn, s, ctx) {
        const d = ctx.draft(s);
        if (!d.picks.size && !d.sure) { d.sure = true; ctx.tap(); ctx.rerender(); return; }   // пустой ответ — только осознанно
        ctx.submit('final', { index: s.data.index, picks: [...d.picks].sort((a, b) => a - b) });
      },
    },
    timeUp(s, ctx) {
      const { picks } = ctx.draft(s);
      if (picks.size) ctx.submit('final', { index: s.data.index, picks: [...picks].sort((a, b) => a - b) });
    },
  },
  finalSent: {
    mount(s) {
      const n = s.data.picks.length;
      return frag(head(s, true) + main(sent(`<div class="ph-sent__badge ph-sent__badge--num">${n}</div>`,
        `<p class="ph-sent__choice">${n ? `${plural(n, 'Выбран', 'Выбрано', 'Выбрано')} ${n} ${plural(n, 'вариант', 'варианта', 'вариантов')}` : 'Ничего не выбрано'}</p>`)));
    },
  },
  finalResult: {
    vibe: (s) => (s.data.gain > 0 ? VIBE.ok : s.data.wrong > 0 ? VIBE.bad : null),
    mount(s) {
      const d = s.data, all = d.options.filter((o) => o.ok).length;
      const kind = d.gain > 0 ? 'ok' : d.right || d.wrong ? 'bad' : 'late';
      const title = d.right === all && !d.wrong ? 'Всё верно!' : d.gain > 0 ? 'Едем вперёд!' : d.right || d.wrong ? 'Занесло!' : 'Без ответа';
      const stat = d.right || d.wrong
        ? `<p class="ph-sub">Верных: <b class="ph-right">${d.right} из ${all}</b>${d.wrong ? `<br>Лишних: <b>${d.wrong}</b>` : ''}</p>`
        : `<p class="ph-sub">Верных вариантов было ${all}</p>`;
      return frag(head(s) + main(result(kind, kind === 'late' ? '⏰' : '🛷', title, gain(d.gain) + stat + place(placeLine(s.me)))));
    },
  },

  myScore: {
    mount(s) {
      const d = s.data;
      const delta = d.place === 1 ? 'Ты впереди всех. Так держать!'
        : d.leaderGap > 0 ? `До лидера\u00a0— ${fmtNum(d.leaderGap)}. Догоняй!` : 'Лидер совсем рядом!';
      return frag(head(s) + main(`<div class="ph-place"><div class="ph-place__medal">${d.place <= 3 ? placeMedal(d.place) : '⭐'}</div>
        <h1 class="ph-place__title">${d.place}-\u2060е место</h1><p class="ph-place__score">${points(d.score)}</p><p class="ph-place__delta">${delta}</p></div>`));
    },
  },

  end: {
    mount(s) {
      const d = s.data, win = d.place === 1;
      const names = (d.winners || []).map((p) => esc(p.name)).join(', ');
      const extra = win ? '' : `<p class="ph-place__delta">${d.place > 3 ? `${d.place}-\u2060е место из\u00a0${d.of}. ` : ''}${names ? `Победа: ${names}` : ''}</p>`;
      return frag(head(s) + main(`<div class="ph-place"><div class="ph-place__medal">${win ? '🏆' : d.place <= 3 ? placeMedal(d.place) : '🎄'}</div>
        <p class="ph-kicker">С Новым годом!</p><h1 class="ph-place__title">${win ? 'Победа!' : d.place <= 3 ? `${d.place}-\u2060е место!` : 'Спасибо за\u00a0игру!'}</h1>
        <p class="ph-place__score">${points(d.score)}</p>${extra}</div>`,
      d.canRestart ? '<button type="button" class="btn btn--lg btn--block btn--green" data-act="again">Ещё раз! 🔄</button><p class="ph-hint">Вопросы будут новые</p>' : ''));
    },
    acts: { again(btn, s, ctx) { ctx.command('again', btn); } },
  },

  // --- локальные экраны (сервер о них не знает) ---
  replaced: {
    mount: () => frag(main(watch('📱', 'Игра открыта на\u00a0другом устройстве', 'Играть можно только с\u00a0одного'),
      '<button type="button" class="btn btn--lg btn--block" data-act="here">Играть здесь</button>')),
    acts: { here(btn, s, ctx) { btn.classList.add('is-busy'); ctx.playHere(); } },
  },
};
export const FALLBACK = { mount: (s) => frag(head(s) + main(watch('📺', 'Смотри на экран!'))) };
