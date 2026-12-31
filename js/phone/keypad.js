// Числовая клавиатура numeric: ≤7 цифр, ⌫, «Сброс». Своя, а не системная — не перекрывает экран.
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'clear'];
const LABEL = {
  back: '<button type="button" class="ph-key ph-key--fn" data-key="back" aria-label="Стереть">⌫</button>',
  clear: '<button type="button" class="ph-key ph-key--fn ph-key--word" data-key="clear" aria-label="Очистить">Сброс</button>',
};

/** Чистая функция: что станет со строкой цифр после нажатия. */
export function typeKey(value, key, maxDigits = 7) {
  if (key === 'back') return value.slice(0, -1);
  if (key === 'clear') return '';
  const next = value === '0' ? key : value + key;   // «05» → «5»
  return next.length > maxDigits ? value : next;
}

/**
 * @param {{value?:string, maxDigits?:number, onChange:(value:string, changed:boolean)=>void}} opts
 * @returns {HTMLElement} ul.ph-keypad
 */
export function createKeypad({ value = '', maxDigits = 7, onChange }) {
  const ul = document.createElement('ul');
  ul.className = 'ph-keypad';
  ul.innerHTML = KEYS.map((k) => `<li>${LABEL[k] || `<button type="button" class="ph-key" data-key="${k}">${k}</button>`}</li>`).join('');
  let cur = value;
  ul.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-key]');
    if (!btn) return;
    const next = typeKey(cur, btn.dataset.key, maxDigits);
    const changed = next !== cur;
    cur = next;
    onChange(cur, changed);
  });
  return ul;
}
