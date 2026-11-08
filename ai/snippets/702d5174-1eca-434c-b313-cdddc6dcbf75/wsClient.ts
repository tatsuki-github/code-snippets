/** 自動再接続つき WebSocket クライアント（ブラウザ／Node 22+ の標準 WebSocket 用）。指数バックオフ＋ジッター、接続前の送信キュー、ハートビート（応答が無ければ切断して再接続）、再接続ごとの URL（トークン）再取得、致命的な切断コードでの停止。 */
export type WsLike = {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code: number; reason?: string }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
};
export type WsStatus = 'connecting' | 'open' | 'reconnecting' | 'closed';
export type WsOptions = {
  /** 接続先。再接続のたびに呼ばれるので、期限付きトークンを付けた URL を毎回作れる。ws: / wss: のみ。 */
  url: string | (() => string | Promise<string>);
  onMessage: (data: string) => void;
  onStatus?: (status: WsStatus, info?: { attempt: number; code?: number }) => void;
  WebSocketImpl?: new (url: string) => WsLike;
  backoff?: { baseMs?: number; maxMs?: number };
  /** 送信待ちの最大件数。超えた分は古いものから捨てる。 */
  maxQueue?: number;
  /** 再接続しない切断コード（認証失敗・ポリシー違反など）。既定: 1008, 4401, 4403。 */
  fatalCodes?: number[];
  heartbeat?: { intervalMs: number; timeoutMs: number; ping: () => string };
};

const OPEN = 1;
export function createReconnectingSocket(o: WsOptions) {
  if (typeof o.url === 'string' && !/^wss?:\/\//i.test(o.url)) throw new RangeError('url must start with ws:// or wss://');
  const Impl = o.WebSocketImpl ?? (globalThis as unknown as { WebSocket: new (url: string) => WsLike }).WebSocket;
  const fatal = new Set(o.fatalCodes ?? [1008, 4401, 4403]);
  const queue: string[] = [];
  let ws: WsLike | null = null, status: WsStatus = 'connecting', attempt = 0, stopped = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined, pingTimer: ReturnType<typeof setInterval> | undefined, deadTimer: ReturnType<typeof setTimeout> | undefined;

  const setStatus = (s: WsStatus, code?: number) => { status = s; o.onStatus?.(s, { attempt, code }); };
  const stopHeartbeat = () => { clearInterval(pingTimer); clearTimeout(deadTimer); };
  const alive = () => { clearTimeout(deadTimer); if (o.heartbeat) deadTimer = setTimeout(() => ws?.close(4000, 'heartbeat timeout'), o.heartbeat.intervalMs + o.heartbeat.timeoutMs); };

  async function connect() {
    if (stopped) return;
    let url: string;
    try { url = typeof o.url === 'string' ? o.url : await o.url(); } catch { return scheduleRetry(); }
    if (stopped) return;
    if (!/^wss?:\/\//i.test(url)) return (stopped = true), setStatus('closed'); // 動的に作った URL が不正（再試行しても直らない）
    const sock = new Impl(url);
    ws = sock;
    sock.onopen = () => {
      if (ws !== sock) return;
      attempt = 0;
      setStatus('open');
      while (queue.length && sock.readyState === OPEN) sock.send(queue.shift()!);
      if (o.heartbeat) {
        alive();
        pingTimer = setInterval(() => sock.readyState === OPEN && sock.send(o.heartbeat!.ping()), o.heartbeat.intervalMs);
      }
    };
    sock.onmessage = (ev) => { alive(); if (typeof ev.data === 'string') o.onMessage(ev.data); };
    sock.onerror = () => { /* 詳細は onclose で扱う */ };
    sock.onclose = (ev) => {
      if (ws !== sock) return;
      stopHeartbeat();
      if (stopped) return setStatus('closed', ev.code);
      if (fatal.has(ev.code)) { stopped = true; return setStatus('closed', ev.code); }
      scheduleRetry(ev.code);
    };
  }
  function scheduleRetry(code?: number) {
    if (stopped) return;
    const base = o.backoff?.baseMs ?? 500, max = o.backoff?.maxMs ?? 30_000;
    const delay = Math.random() * Math.min(max, base * 2 ** attempt); // フルジッター（多数のクライアントが同時に再接続して集中するのを避ける）
    attempt++;
    setStatus('reconnecting', code);
    retryTimer = setTimeout(connect, delay);
  }
  void connect();

  return {
    get status() { return status; },
    /** 送信。接続中でなければキューに積み、接続後に順番どおり送る。キューが溢れたら古いものを捨てて false を返す。 */
    send(data: string | object): boolean {
      const text = typeof data === 'string' ? data : JSON.stringify(data);
      if (stopped) return false;
      if (ws && ws.readyState === OPEN && queue.length === 0) return (ws.send(text), true);
      queue.push(text);
      const over = queue.length - (o.maxQueue ?? 100);
      if (over > 0) queue.splice(0, over);
      return over <= 0;
    },
    /** 利用者操作・画面遷移で閉じる。以後は再接続しない。 */
    close(code = 1000, reason = 'client closed') {
      stopped = true;
      clearTimeout(retryTimer);
      stopHeartbeat();
      if (ws && ws.readyState <= OPEN) ws.close(code, reason);
      else setStatus('closed');
    },
  };
}
