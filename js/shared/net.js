// WebSocket-клиент (ТВ и телефон). ЗАМОРОЖЕН — контракт в docs/ARCHITECTURE.md §4, §10.1.
import { WS_PATH, PROTOCOL_VERSION, C2S, S2C } from './protocol.js?v=ca92c8a6e6';

const BACKOFF = [500, 1000, 2000, 4000, 5000];
const PING_EVERY = 5000;
const SILENCE_LIMIT = 12000;

/**
 * @param {{role:'host'|'player', pid?:string|null, url?:string,
 *          onState?:(s:any)=>void, onMessage?:(m:any)=>void, onStatus?:(st:string)=>void}} opts
 */
export function connect(opts) {
  const { role } = opts;
  let pid = opts.pid ?? null;
  // globalThis.PEREPOLOH_WS — адрес сервера, когда телефонная часть открыта со статического хостинга (GitHub Pages)
  const url = opts.url || globalThis.PEREPOLOH_WS || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${WS_PATH}`;
  const onState = opts.onState || (() => {});
  const onMessage = opts.onMessage || (() => {});
  const onStatus = opts.onStatus || (() => {});

  let ws = null;
  let status = 'connecting';
  let attempt = 0;
  let lastSeq = -1;
  let lastGame = -1;
  let offset = 0;          // serverNow − Date.now()
  let bestRtt = Infinity;
  let lastMsgAt = 0;
  let pingTimer = null;
  let reconnectTimer = null;
  let stopped = false;

  function setStatus(st) { if (st !== status) { status = st; onStatus(st); } }

  function open() {
    clearTimeout(reconnectTimer);
    setStatus('connecting');
    let sock;
    try { sock = ws = new WebSocket(url); } catch { scheduleReconnect(); return; }
    ws.onopen = () => {
      if (ws !== sock) return;
      attempt = 0;
      bestRtt = Infinity;      // сеть могла смениться (Wi‑Fi → LTE): прежний «лучший» RTT больше не мерка
      lastMsgAt = Date.now();
      rawSend({ type: C2S.HELLO, role, pid: pid || undefined, v: PROTOCOL_VERSION });
      setStatus('open');
      clearInterval(pingTimer);
      pingTimer = setInterval(heartbeat, PING_EVERY);
      heartbeat();
    };
    ws.onmessage = (ev) => {
      if (ws !== sock) return;
      lastMsgAt = Date.now();
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (!msg || typeof msg.type !== 'string') return;
      if (msg.type === S2C.PONG) {
        const rtt = Date.now() - msg.t;
        if (rtt <= bestRtt * 1.5 || rtt < 50) { // обновляем по «быстрым» ответам
          bestRtt = Math.min(bestRtt, rtt);
          offset = msg.now - (msg.t + rtt / 2);
        }
        onMessage(msg);
        return;
      }
      if (msg.type === S2C.STATE) {
        if (typeof msg.now === 'number' && bestRtt === Infinity) offset = msg.now - Date.now();
        // новая игра или перезапуск сервера → seq мог начаться заново
        if (msg.game !== lastGame && msg.seq < lastSeq) lastSeq = -1;
        if (typeof msg.seq === 'number' && msg.seq <= lastSeq) return;
        lastSeq = msg.seq; lastGame = msg.game;
        onState(msg);
        return;
      }
      if (msg.type === S2C.WELCOME) {
        if (typeof msg.now === 'number') offset = msg.now - Date.now();
        lastSeq = -1; // сервер мог перезапуститься
      }
      if (msg.type === S2C.JOINED && msg.pid) pid = msg.pid;
      onMessage(msg);
    };
    ws.onclose = (ev) => {
      if (ws !== sock) return; // запоздалое закрытие старого сокета не должно рвать новое соединение
      clearInterval(pingTimer);
      ws = null;
      if (stopped) return;
      if (ev.code === 4001) { setStatus('replaced'); return; }
      if (ev.code === 4002) { setStatus('kicked'); pid = null; scheduleReconnect(); return; }
      setStatus('closed');
      scheduleReconnect();
    };
    ws.onerror = () => { /* onclose придёт следом */ };
  }

  function heartbeat() {
    if (!ws || ws.readyState !== 1) return;
    if (Date.now() - lastMsgAt > SILENCE_LIMIT) { try { ws.close(); } catch {} return; }
    rawSend({ type: C2S.PING, t: Date.now() });
  }

  function scheduleReconnect() {
    if (stopped) return;
    const delay = BACKOFF[Math.min(attempt, BACKOFF.length - 1)];
    attempt++;
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(open, delay);
  }

  function rawSend(obj) {
    if (!ws || ws.readyState !== 1) return false;
    ws.send(JSON.stringify(obj));
    return true;
  }

  // Телефон проснулся / вкладка вернулась — переподключиться сразу, не ждать бэкофф
  const onVisible = () => {
    if (document.visibilityState === 'visible' && !stopped && (!ws || ws.readyState > 1) && status !== 'replaced') {
      attempt = 0; open();
    }
  };
  document.addEventListener('visibilitychange', onVisible);
  addEventListener('online', onVisible);

  open();

  return {
    send(type, payload = {}) { return rawSend({ ...payload, type }); },
    serverNow() { return Date.now() + offset; },
    get status() { return status; },
    setPid(p) { pid = p; },
    /** Повторно подключиться (например, после 4001 по кнопке «Играть здесь»). */
    reconnect() { stopped = false; attempt = 0; if (ws) { try { ws.close(); } catch {} } else open(); },
    close() {
      stopped = true; clearInterval(pingTimer); clearTimeout(reconnectTimer);
      document.removeEventListener('visibilitychange', onVisible);
      if (ws) try { ws.close(); } catch {}
    },
  };
}
