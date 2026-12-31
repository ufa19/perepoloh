// Выбор транспорта: настоящий WebSocket или мок по ?mock=… (ЗАМОРОЖЕН, см. ARCHITECTURE.md §10).
import { connect } from './net.js?v=ca92c8a6e6';

export function isMock() {
  return new URLSearchParams(location.search).has('mock');
}

/**
 * Одинаковый интерфейс для реальной связи и мока:
 * { send(type, payload), serverNow(), status, setPid(pid), reconnect(), close() }
 */
export async function openConnection(opts) {
  if (isMock()) {
    const { connectMock } = await import('../dev/mock.js?v=ca92c8a6e6');
    return connectMock(opts);
  }
  return connect(opts);
}
