// Вибрация и «не гаси экран» (Wake Lock). ARCHITECTURE.md §7.2.
export const VIBE = { tap: 15, ok: [30], bad: [60, 40, 60], yourTurn: [40, 60, 40] };

let touched = false; // до первого касания Chrome всё равно блокирует вибрацию и пишет предупреждение в консоль

export function vibrate(pattern) {
  if (!touched || navigator.userActivation?.hasBeenActive === false) return;
  try { navigator.vibrate?.(pattern); } catch { /* нет поддержки — молча */ }
}

let lock = null;       // WakeLockSentinel
let requesting = false;
let video = null;      // запасной способ для http (см. nosleep-video.js)

async function acquire() {
  if (document.visibilityState !== 'visible') return;
  if ('wakeLock' in navigator) {
    if (lock || requesting) return;
    requesting = true;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    } catch { lock = null; playVideo(); /* отказ (экономия заряда и т.п.) — пробуем запасной способ */ }
    requesting = false;
    return;
  }
  playVideo();
}

async function playVideo() {
  if (!video) {
    const { NOSLEEP_MP4 } = await import('./nosleep-video.js?v=ca92c8a6e6');
    if (video) return;
    video = document.createElement('video');
    video.className = 'ph-nosleep';
    video.setAttribute('playsinline', '');
    video.setAttribute('aria-hidden', 'true');
    video.title = 'Новогодний переполох';
    video.tabIndex = -1;
    video.disableRemotePlayback = true;
    video.src = NOSLEEP_MP4;
    // Safari не держит экран для видео с loop — перематываем сами, не давая ролику закончиться
    video.addEventListener('timeupdate', () => { if (video.currentTime > 2.5) video.currentTime = Math.random(); });
    document.body.append(video);
  }
  if (video.paused) video.play().catch(() => { /* ждём следующего касания */ });
}

/** Вызвать один раз: экран не гаснет после первого касания, запрос повторяется при возврате на вкладку. */
export function keepAwake() {
  addEventListener('click', () => { touched = true; acquire(); }, { capture: true });
  document.addEventListener('visibilitychange', () => { if (touched) acquire(); });
}
