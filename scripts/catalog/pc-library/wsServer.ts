// 依存なしの WebSocket サーバー（RFC 6455）。node:http の upgrade に接続して使う: ハンドシェイク・フレームの解析（マスク・分割・ping/pong・close）・上限・Origin の許可リスト・ハートビート。
import { createHash } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
export const CLOSE = { NORMAL: 1000, GOING_AWAY: 1001, PROTOCOL_ERROR: 1002, UNSUPPORTED: 1003, INVALID_DATA: 1007, POLICY: 1008, TOO_BIG: 1009, INTERNAL: 1011 } as const;

export interface WsOptions {
  /** 1 メッセージ（分割をつなげたもの）の上限（バイト）。超えたら 1009 で閉じる。既定 1MB。 */
  maxPayload?: number;
  /** 許可する Origin（完全一致）。省略すると Origin を確かめない（ブラウザ以外のクライアント向け）。ブラウザから使うなら必ず指定する。 */
  allowedOrigins?: string[];
  /** 受け付ける経路（完全一致）。省略すると全部。 */
  path?: string;
  /** 接続ごとの認可。false か文字列（拒否の理由）を返すと 401 / 403 で拒否する。 */
  verifyClient?: (req: IncomingMessage) => boolean | string | Promise<boolean | string>;
  /** サブプロトコルの選択（クライアントの希望の一覧から 1 つ返す）。 */
  selectProtocol?: (offered: string[]) => string | null;
  /** ping を送る間隔（ms）。pong が返らない接続は閉じる。0 で無効。既定 30000。 */
  heartbeatMs?: number;
  /** 同時接続の上限。超えたら 503 で拒否。 */
  maxConnections?: number;
}
export type WsMessage = { type: 'text'; data: string } | { type: 'binary'; data: Buffer };

export class WsConnection {
  readonly protocol: string | null;
  private buf: Buffer = Buffer.alloc(0);
  private frags: Buffer[] = [];
  private fragSize = 0;
  private fragOpcode = 0;
  private closed = false;
  private alive = true;
  private readonly handlers = { message: [] as ((m: WsMessage) => void)[], close: [] as ((code: number, reason: string) => void)[], error: [] as ((e: Error) => void)[] };
  constructor(private readonly socket: Duplex, readonly request: IncomingMessage, private readonly maxPayload: number, protocol: string | null) {
    this.protocol = protocol;
    socket.on('data', (c: Buffer) => this.onData(c));
    socket.on('end', () => socket.end()); // 相手が close フレームなしで接続を閉じたら、こちらも閉じる（HTTP サーバーのソケットは半開きのまま残る）
    socket.on('close', () => this.finish(1006, ''));
    socket.on('error', (e) => {
      for (const h of this.handlers.error) h(e);
      socket.destroy();
    });
  }
  on(event: 'message', h: (m: WsMessage) => void): this;
  on(event: 'close', h: (code: number, reason: string) => void): this;
  on(event: 'error', h: (e: Error) => void): this;
  on(event: 'message' | 'close' | 'error', h: any): this {
    this.handlers[event].push(h);
    return this;
  }
  get open(): boolean {
    return !this.closed;
  }
  /** メッセージを送る（文字列はテキスト、Buffer / Uint8Array はバイナリ）。 */
  send(data: string | Uint8Array): void {
    if (this.closed) return;
    this.write(typeof data === 'string' ? 0x1 : 0x2, typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data));
  }
  ping(): void {
    if (!this.closed) this.write(0x9, Buffer.alloc(0));
  }
  /** 正常に閉じる（close フレームを送り、相手の close を待たずにソケットを閉じる）。reason は 123 バイトまで。 */
  close(code: number = CLOSE.NORMAL, reason = ''): void {
    if (this.closed) return;
    const r = Buffer.from(reason, 'utf8').subarray(0, 123);
    const body = Buffer.alloc(2 + r.length);
    body.writeUInt16BE(code, 0);
    r.copy(body, 2);
    this.write(0x8, body);
    this.finish(code, reason);
    this.socket.end();
  }
  terminate(): void {
    this.finish(1006, '');
    this.socket.destroy();
  }
  /** @internal ハートビート用 */
  _heartbeat(): boolean {
    if (!this.alive) return false;
    this.alive = false;
    this.ping();
    return true;
  }
  private finish(code: number, reason: string): void {
    if (this.closed) return;
    this.closed = true;
    for (const h of this.handlers.close) h(code, reason);
  }
  private write(opcode: number, payload: Buffer): void {
    const len = payload.length;
    const head = len < 126 ? Buffer.from([0x80 | opcode, len]) : len < 65536 ? Buffer.from([0x80 | opcode, 126, len >> 8, len & 0xff]) : (() => {
      const h = Buffer.alloc(10);
      h[0] = 0x80 | opcode;
      h[1] = 127;
      h.writeBigUInt64BE(BigInt(len), 2);
      return h;
    })();
    this.socket.write(Buffer.concat([head, payload])); // サーバーからのフレームはマスクしない
  }
  private fail(code: number, reason: string): void {
    this.close(code, reason);
  }
  private onData(chunk: Buffer): void {
    if (this.closed) return;
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    for (;;) {
      if (this.buf.length < 2) return;
      const b0 = this.buf[0]!;
      const b1 = this.buf[1]!;
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      if (b0 & 0x70) return this.fail(CLOSE.PROTOCOL_ERROR, 'RSV ビットは使えません');
      if (!(b1 & 0x80)) return this.fail(CLOSE.PROTOCOL_ERROR, 'クライアントのフレームはマスクが必要です');
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        const big = this.buf.readBigUInt64BE(2);
        if (big > BigInt(this.maxPayload)) return this.fail(CLOSE.TOO_BIG, 'メッセージが大きすぎます');
        len = Number(big);
        off = 10;
      }
      const control = opcode >= 0x8;
      if (control && (!fin || len > 125)) return this.fail(CLOSE.PROTOCOL_ERROR, '制御フレームが正しくありません');
      if (len > this.maxPayload || this.fragSize + len > this.maxPayload) return this.fail(CLOSE.TOO_BIG, 'メッセージが大きすぎます'); // 受け取る前に判定する
      if (this.buf.length < off + 4 + len) return;
      const mask = this.buf.subarray(off, off + 4);
      const payload = Buffer.from(this.buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < payload.length; i++) payload[i]! ^= mask[i & 3]!;
      this.buf = this.buf.subarray(off + 4 + len);
      if (!this.frame(fin, opcode, payload)) return;
    }
  }
  /** false なら処理を打ち切る（閉じた・失敗した）。 */
  private frame(fin: boolean, opcode: number, payload: Buffer): boolean {
    switch (opcode) {
      case 0x8: {
        let code: number = CLOSE.NORMAL;
        let reason = '';
        if (payload.length === 1) return this.fail(CLOSE.PROTOCOL_ERROR, 'close の本文が正しくありません'), false;
        if (payload.length >= 2) {
          code = payload.readUInt16BE(0);
          const valid = (code >= 1000 && code <= 1003) || (code >= 1007 && code <= 1011) || (code >= 3000 && code <= 4999);
          if (!valid) return this.fail(CLOSE.PROTOCOL_ERROR, 'close のコードが正しくありません'), false;
          try {
            reason = new TextDecoder('utf-8', { fatal: true }).decode(payload.subarray(2));
          } catch {
            return this.fail(CLOSE.INVALID_DATA, 'close の理由が UTF-8 ではありません'), false;
          }
        }
        this.write(0x8, payload.subarray(0, 2));
        this.finish(code, reason);
        this.socket.end();
        return false;
      }
      case 0x9:
        this.write(0xa, payload);
        return true;
      case 0xa:
        this.alive = true;
        return true;
      case 0x1:
      case 0x2:
        if (this.fragOpcode) return this.fail(CLOSE.PROTOCOL_ERROR, '分割の途中に新しいメッセージが始まりました'), false;
        if (fin) return this.deliver(opcode, payload);
        this.fragOpcode = opcode;
        this.frags = [payload];
        this.fragSize = payload.length;
        return true;
      case 0x0: {
        if (!this.fragOpcode) return this.fail(CLOSE.PROTOCOL_ERROR, '続きのフレームだけが届きました'), false;
        this.frags.push(payload);
        this.fragSize += payload.length;
        if (!fin) return true;
        const op = this.fragOpcode;
        const all = Buffer.concat(this.frags);
        this.fragOpcode = 0;
        this.frags = [];
        this.fragSize = 0;
        return this.deliver(op, all);
      }
      default:
        return this.fail(CLOSE.PROTOCOL_ERROR, `未知の opcode です: ${opcode}`), false;
    }
  }
  private deliver(opcode: number, data: Buffer): boolean {
    let msg: WsMessage;
    if (opcode === 0x1) {
      try {
        msg = { type: 'text', data: new TextDecoder('utf-8', { fatal: true }).decode(data) };
      } catch {
        return this.fail(CLOSE.INVALID_DATA, 'テキストが UTF-8 ではありません'), false;
      }
    } else msg = { type: 'binary', data };
    for (const h of this.handlers.message) {
      try {
        h(msg);
      } catch (e) {
        for (const eh of this.handlers.error) eh(e as Error);
      }
    }
    return true;
  }
}

export interface WsServer {
  connections: Set<WsConnection>;
  onConnection(h: (ws: WsConnection) => void): void;
  /** すべての接続に送る（filter で絞れる）。 */
  broadcast(data: string | Uint8Array, filter?: (c: WsConnection) => boolean): void;
  /** 接続を閉じ、ハートビートを止める（HTTP サーバーは閉じない）。 */
  close(code?: number, reason?: string): void;
}
/** http.Server の upgrade イベントに WebSocket を接続する。 */
export const attachWebSocket = (server: Server, options: WsOptions = {}): WsServer => {
  const maxPayload = options.maxPayload ?? 1024 * 1024;
  const connections = new Set<WsConnection>();
  const handlers: ((ws: WsConnection) => void)[] = [];
  const reject = (socket: Duplex, status: number, text: string) => {
    socket.end(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  };
  const onUpgrade = async (req: IncomingMessage, socket: Duplex) => {
    socket.on('error', () => socket.destroy());
    try {
      if (options.path && new URL(req.url ?? '/', 'http://x').pathname !== options.path) return reject(socket, 404, 'Not Found');
      if (req.headers.upgrade?.toLowerCase() !== 'websocket' || !/\bupgrade\b/i.test(req.headers.connection ?? '')) return reject(socket, 400, 'Bad Request');
      if (req.method !== 'GET' || req.headers['sec-websocket-version'] !== '13') {
        socket.end('HTTP/1.1 426 Upgrade Required\r\nSec-WebSocket-Version: 13\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
        return;
      }
      const key = req.headers['sec-websocket-key'];
      if (typeof key !== 'string' || Buffer.from(key, 'base64').length !== 16) return reject(socket, 400, 'Bad Request');
      if (options.allowedOrigins && !options.allowedOrigins.includes(req.headers.origin ?? '')) return reject(socket, 403, 'Forbidden');
      if (options.maxConnections !== undefined && connections.size >= options.maxConnections) return reject(socket, 503, 'Service Unavailable');
      if (options.verifyClient) {
        const ok = await options.verifyClient(req);
        if (ok !== true) return reject(socket, typeof ok === 'string' ? 403 : 401, typeof ok === 'string' ? ok.replace(/[\r\n]/g, ' ') : 'Unauthorized');
      }
      const offered = String(req.headers['sec-websocket-protocol'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
      const protocol = options.selectProtocol ? options.selectProtocol(offered) : null;
      if (protocol !== null && !offered.includes(protocol)) return reject(socket, 400, 'Bad Request');
      const accept = createHash('sha1').update(key + GUID).digest('base64');
      socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Accept: ${accept}`, ...(protocol ? [`Sec-WebSocket-Protocol: ${protocol}`] : []), '', ''].join('\r\n'));
      const ws = new WsConnection(socket, req, maxPayload, protocol);
      connections.add(ws);
      ws.on('close', () => connections.delete(ws));
      for (const h of handlers) h(ws);
    } catch {
      reject(socket, 500, 'Internal Server Error');
    }
  };
  server.on('upgrade', onUpgrade);
  const hb = options.heartbeatMs ?? 30_000;
  const timer = hb > 0 ? setInterval(() => { for (const c of connections) if (!c._heartbeat()) c.terminate(); }, hb) : null;
  timer?.unref();
  return {
    connections,
    onConnection: (h) => void handlers.push(h),
    broadcast: (data, filter) => { for (const c of connections) if (!filter || filter(c)) c.send(data); },
    close: (code = CLOSE.GOING_AWAY, reason = '') => {
      if (timer) clearInterval(timer);
      server.off('upgrade', onUpgrade);
      for (const c of [...connections]) c.close(code, reason);
    },
  };
};
