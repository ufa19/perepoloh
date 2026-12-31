// Лёгкий щелчок на телефоне (ARCHITECTURE.md §8.6). По умолчанию выключен, остальной звуковой код не тянет.
let on = false, ctx = null;

export function enableClick(v) { on = !!v; }

/** Вызывать из обработчика касания: контекст создаётся по первому жесту. */
export function click() {
  if (!on) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) ctx = new AC({ latencyHint: 'interactive' });
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    const t = ctx.currentTime + 0.002, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(1800, t); o.frequency.exponentialRampToValueAtTime(1300, t + 0.012);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.032, t + 0.001); g.gain.exponentialRampToValueAtTime(0.0004, t + 0.014);   // −30 дБ
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.02);
    o.onended = () => g.disconnect();
  } catch { /* без звука — не беда */ }
}
