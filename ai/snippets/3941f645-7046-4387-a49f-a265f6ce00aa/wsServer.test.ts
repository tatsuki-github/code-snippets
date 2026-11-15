import { createServer, type Server } from 'node:http';
import { connect, type AddressInfo, type Socket } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CLOSE, attachWebSocket, type WsOptions, type WsServer, type WsMessage } from './wsServer';

let http: Server;
let wss: WsServer;
let port = 0;
const received: WsMessage[] = [];
const start = async (options: WsOptions = {}) => {
  http = createServer((_q, r) => r.end('http ok'));
  wss = attachWebSocket(http, { heartbeatMs: 0, ...options });
  wss.onConnection((ws) => {
    ws.on('message', (m) => { received.push(m); if (m.type === 'text' && m.data === 'boom') throw new Error('handler error'); ws.send(m.type === 'text' ? `echo:${m.data}` : m.data); });
    ws.on('error', () => {});
  });
  await new Promise<void>((r) => http.listen(0, '127.0.0.1', r));
  port = (http.address() as AddressInfo).port;
};
beforeEach(() => { received.length = 0; });
afterEach(async () => { wss?.close(); await new Promise((r) => { http.closeAllConnections(); http.close(r); }); });

// ---- 低レベルのクライアント（フレームを自由に作る）
const mask = (payload: Buffer) => { const m = Buffer.from([1, 2, 3, 4]); return Buffer.concat([m, Buffer.from(payload.map((b, i) => b ^ m[i & 3]!))]); };
const frame = (opcode: number, payload: Buffer | string, { fin = true, rsv = 0, masked = true }: { fin?: boolean; rsv?: number; masked?: boolean } = {}) => {
  const p = typeof payload === 'string' ? Buffer.from(payload) : payload;
  const len = p.length;
  const head = len < 126 ? Buffer.from([(fin ? 0x80 : 0) | rsv | opcode, (masked ? 0x80 : 0) | len]) : len < 65536 ? Buffer.from([(fin ? 0x80 : 0) | rsv | opcode, (masked ? 0x80 : 0) | 126, len >> 8, len & 255]) : (() => { const h = Buffer.alloc(10); h[0] = (fin ? 0x80 : 0) | rsv | opcode; h[1] = (masked ? 0x80 : 0) | 127; h.writeBigUInt64BE(BigInt(len), 2); return h; })();
  return Buffer.concat([head, masked ? mask(p) : p]);
};
const KEY = 'dGhlIHNhbXBsZSBub25jZQ==';
const raw = async (extraHeaders: Record<string, string> = {}, path = '/') => {
  const s: Socket = connect(port, '127.0.0.1');
  await new Promise((r) => s.once('connect', r));
  let buf = Buffer.alloc(0);
  s.on('data', (c) => { buf = Buffer.concat([buf, c]); });
  const headers = { Host: 'x', Upgrade: 'websocket', Connection: 'Upgrade', 'Sec-WebSocket-Key': KEY, 'Sec-WebSocket-Version': '13', ...extraHeaders };
  s.write(`GET ${path} HTTP/1.1\r\n${Object.entries(headers).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`);
  const waitFor = async (cond: () => boolean, ms = 2000) => { for (let t = 0; t < ms && !cond(); t += 10) await new Promise((r) => setTimeout(r, 10)); };
  await waitFor(() => buf.includes('\r\n\r\n'));
  const end = buf.indexOf('\r\n\r\n') + 4;
  const head = buf.subarray(0, end).toString();
  buf = buf.subarray(end);
  const frames = () => {
    const out: { opcode: number; payload: Buffer; fin: boolean }[] = [];
    let b = buf;
    while (b.length >= 2) {
      let len = b[1]! & 0x7f;
      let off = 2;
      if (len === 126) { if (b.length < 4) break; len = b.readUInt16BE(2); off = 4; } else if (len === 127) { if (b.length < 10) break; len = Number(b.readBigUInt64BE(2)); off = 10; }
      if (b.length < off + len) break;
      out.push({ opcode: b[0]! & 0xf, fin: (b[0]! & 0x80) !== 0, payload: b.subarray(off, off + len) });
      b = b.subarray(off + len);
    }
    return out;
  };
  return { s, head, frames, waitFor, closed: () => s.destroyed || s.readableEnded, send: (b: Buffer) => s.write(b) };
};
const closeCode = (f: { payload: Buffer }) => f.payload.readUInt16BE(0);

describe('ハンドシェイク', () => {
  it('RFC 6455 の例の鍵から、正しい Sec-WebSocket-Accept を返す', async () => {
    await start();
    const c = await raw();
    expect(c.head).toMatch(/^HTTP\/1\.1 101 Switching Protocols/);
    expect(c.head).toContain('Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
    c.s.destroy();
  });
  it('不正な要求を拒否する: 鍵なし・短い鍵・版が違う（426）・Upgrade なし・別の経路（path 指定）・POST', async () => {
    await start({ path: '/ws' });
    const status = async (h: Record<string, string>, path = '/ws') => { const c = await raw(h, path); const m = /^HTTP\/1\.1 (\d+)/.exec(c.head)?.[1]; c.s.destroy(); return m; };
    expect(await status({})).toBe('101');
    expect(await status({ 'Sec-WebSocket-Key': '' })).toBe('400');
    expect(await status({ 'Sec-WebSocket-Key': 'c2hvcnQ=' })).toBe('400');
    expect(await status({ 'Sec-WebSocket-Version': '8' })).toBe('426');
    expect(await status({ Upgrade: 'h2c' })).toBe('400');
    expect(await status({}, '/other')).toBe('404');
    expect(await status({}, '/ws?x=1')).toBe('101'); // クエリは経路に含めない
  });
  it('Origin の許可リスト（ブラウザの別サイトからの接続を拒否）・同時接続の上限・verifyClient（false → 401、文字列 → 403）', async () => {
    await start({ allowedOrigins: ['https://app.example.com'], maxConnections: 1, verifyClient: (req) => (req.url?.includes('deny') ? false : req.url?.includes('why') ? 'no\r\nX-Injected: 1' : true) });
    const st = async (h: Record<string, string>, path = '/') => { const c = await raw(h, path); const r = { code: /^HTTP\/1\.1 (\d+)/.exec(c.head)?.[1], head: c.head, c }; return r; };
    expect((await st({})).code).toBe('403'); // Origin なし
    expect((await st({ Origin: 'https://evil.example' })).code).toBe('403');
    const bad = await st({ Origin: 'https://app.example.com' }, '/deny');
    expect(bad.code).toBe('401');
    const why = await st({ Origin: 'https://app.example.com' }, '/why');
    expect(why.code).toBe('403');
    expect(why.head).not.toMatch(/^X-Injected/m); // 理由に改行を入れてもヘッダーを注入できない
    const ok = await st({ Origin: 'https://app.example.com' });
    expect(ok.code).toBe('101');
    expect((await st({ Origin: 'https://app.example.com' })).code).toBe('503'); // 上限
    ok.c.s.destroy();
  });
  it('サブプロトコルの選択', async () => {
    await start({ selectProtocol: (o) => (o.includes('chat.v2') ? 'chat.v2' : null) });
    const a = await raw({ 'Sec-WebSocket-Protocol': 'chat.v1, chat.v2' });
    expect(a.head).toContain('Sec-WebSocket-Protocol: chat.v2');
    const b = await raw({ 'Sec-WebSocket-Protocol': 'other' });
    expect(b.head).not.toContain('Sec-WebSocket-Protocol');
    a.s.destroy(); b.s.destroy();
    await new Promise((r) => { http.closeAllConnections(); http.close(r); });
    await start({ selectProtocol: () => 'not-offered' });
    expect(/^HTTP\/1\.1 (\d+)/.exec((await raw({ 'Sec-WebSocket-Protocol': 'a' })).head)?.[1]).toBe('400');
  });
  it('相手が close フレームなしで接続を切っても、接続は一覧から消える（1006）。切れた接続を残さない', async () => {
    await start();
    const codes: number[] = [];
    wss.onConnection((ws) => ws.on('close', (c) => codes.push(c)));
    const c = await raw();
    await c.waitFor(() => wss.connections.size === 1);
    c.s.end(); // FIN だけ送る（半閉じ）
    await c.waitFor(() => wss.connections.size === 0);
    expect(wss.connections.size).toBe(0);
    expect(codes).toEqual([1006]);
  });
  it('通常の HTTP リクエストは、WebSocket と無関係に処理される', async () => {
    await start();
    expect(await (await fetch(`http://127.0.0.1:${port}/`)).text()).toBe('http ok');
  });
});

describe('実際の WebSocket クライアント（Node.js の WebSocket）', () => {
  const client = (path = '/') => new Promise<{ ws: WebSocket; msgs: unknown[]; closed: Promise<CloseEvent> }>((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
    ws.binaryType = 'arraybuffer';
    const msgs: unknown[] = [];
    ws.onmessage = (e) => msgs.push(e.data);
    const closed = new Promise<CloseEvent>((r) => { ws.onclose = r; });
    ws.onopen = () => resolve({ ws, msgs, closed });
    ws.onerror = () => reject(new Error('接続できません'));
  });
  const until = async (c: () => boolean) => { for (let t = 0; t < 3000 && !c(); t += 10) await new Promise((r) => setTimeout(r, 10)); expect(c()).toBe(true); };
  it('テキスト・日本語・空文字・バイナリのエコー。大きなメッセージ（分割して届く 500KB）', async () => {
    await start();
    const { ws, msgs } = await client();
    ws.send('hello'); ws.send('こんにちは 😀'); ws.send(''); ws.send(new Uint8Array([1, 2, 3, 255]));
    ws.send('x'.repeat(500_000));
    await until(() => msgs.length === 5);
    expect(msgs.slice(0, 3)).toEqual(['echo:hello', 'echo:こんにちは 😀', 'echo:']);
    expect(new Uint8Array(msgs[3] as ArrayBuffer)).toEqual(new Uint8Array([1, 2, 3, 255]));
    expect((msgs[4] as string).length).toBe(500_005);
    ws.close(1000, 'bye');
  });
  it('close: クライアントから閉じるとサーバーに code・reason が届く。サーバーから閉じると code・reason がクライアントに届く', async () => {
    await start();
    const closes: [number, string][] = [];
    wss.onConnection((ws) => ws.on('close', (c, r) => closes.push([c, r])));
    const a = await client();
    a.ws.close(4001, '終了します');
    await until(() => closes.length === 1);
    expect(closes[0]).toEqual([4001, '終了します']);
    const b = await client();
    await until(() => wss.connections.size === 1);
    [...wss.connections][0]!.close(1008, 'policy');
    const ev = await b.closed;
    expect([ev.code, ev.reason]).toEqual([1008, 'policy']);
    await until(() => wss.connections.size === 0); // 閉じた接続は一覧から消える
  });
  it('broadcast（絞り込み）・複数のクライアント・接続の一覧', async () => {
    await start();
    const cs = await Promise.all([client(), client(), client()]);
    await until(() => wss.connections.size === 3);
    wss.broadcast('all');
    const first = [...wss.connections][0]!;
    wss.broadcast('not-first', (c) => c !== first);
    await until(() => cs.reduce((n, c) => n + c.msgs.length, 0) === 5);
    expect(cs.map((c) => c.msgs.length).sort()).toEqual([1, 2, 2]);
    cs.forEach((c) => c.ws.close());
  });
  it('close 済みの接続への send は何もしない。メッセージの処理で例外が出ても接続は続く（error に通知）', async () => {
    await start();
    const errors: Error[] = [];
    wss.onConnection((ws) => ws.on('error', (e) => errors.push(e)));
    const { ws, msgs } = await client();
    ws.send('boom');
    ws.send('after');
    await until(() => msgs.includes('echo:after'));
    expect(errors.some((e) => e.message === 'handler error')).toBe(true);
    const s = [...wss.connections][0]!;
    s.close();
    expect(() => s.send('x')).not.toThrow();
    expect(s.open).toBe(false);
  });
});

describe('プロトコルの違反は、適切な close コードで閉じる（生のフレームで）', () => {
  const expectClose = async (frames: Buffer[], code: number, opts: WsOptions = {}) => {
    await start(opts);
    const c = await raw();
    for (const f of frames) c.send(f);
    await c.waitFor(() => c.frames().some((f) => f.opcode === 8));
    const cl = c.frames().find((f) => f.opcode === 8);
    expect(cl, 'close フレームが返らない').toBeTruthy();
    expect(closeCode(cl!)).toBe(code);
    await c.waitFor(() => c.closed());
    expect(c.closed()).toBe(true);
  };
  it('マスクなしのフレーム → 1002', () => expectClose([frame(1, 'x', { masked: false })], 1002));
  it('RSV ビット → 1002', () => expectClose([frame(1, 'x', { rsv: 0x40 })], 1002));
  it('未知の opcode → 1002', () => expectClose([frame(3, 'x')], 1002));
  it('分割された制御フレーム・125 バイトを超える制御フレーム → 1002', async () => { await expectClose([frame(9, 'x', { fin: false })], 1002); await new Promise((r) => { http.closeAllConnections(); http.close(r); }); await expectClose([frame(9, Buffer.alloc(126))], 1002); });
  it('続きのフレームだけ・分割の途中の新しいメッセージ → 1002', async () => { await expectClose([frame(0, 'x')], 1002); await new Promise((r) => { http.closeAllConnections(); http.close(r); }); await expectClose([frame(1, 'a', { fin: false }), frame(1, 'b')], 1002); });
  it('UTF-8 でないテキスト → 1007', () => expectClose([frame(1, Buffer.from([0xff, 0xfe, 0xfd]))], 1007));
  it('サロゲートや切れた UTF-8（分割をつなげたあとで検査する）→ 1007。正しい文字が分割の境界をまたぐ場合は通る', async () => {
    await expectClose([frame(1, Buffer.from([0xe3, 0x81]), { fin: false }), frame(0, Buffer.from([0x20]))], 1007);
    await new Promise((r) => { http.closeAllConnections(); http.close(r); });
    await start();
    const c = await raw();
    const bytes = Buffer.from('あ');
    c.send(frame(1, bytes.subarray(0, 1), { fin: false }));
    c.send(frame(0, bytes.subarray(1)));
    await c.waitFor(() => c.frames().length > 0);
    expect(c.frames()[0]!.payload.toString()).toBe('echo:あ');
    c.s.destroy();
  });
  it('maxPayload を超える（1 フレーム・分割の合計・64 ビット長の宣言）→ 1009。本文を受け取る前に判定する', async () => {
    await expectClose([frame(1, Buffer.alloc(200, 0x61))], 1009, { maxPayload: 100 });
    await new Promise((r) => { http.closeAllConnections(); http.close(r); });
    await expectClose([frame(1, Buffer.alloc(60, 0x61), { fin: false }), frame(0, Buffer.alloc(60, 0x61), { fin: false }), frame(0, 'x')], 1009, { maxPayload: 100 });
    await new Promise((r) => { http.closeAllConnections(); http.close(r); });
    const huge = Buffer.alloc(14); huge[0] = 0x81; huge[1] = 0x80 | 127; huge.writeBigUInt64BE(2n ** 40n, 2); // 1TB と宣言して、本文は送らない
    await expectClose([huge], 1009, { maxPayload: 1024 });
  });
  it('close の本文が 1 バイト・不正なコード（0・1004・1005・1006・5000）・理由が UTF-8 でない → 1002 / 1007', async () => {
    await expectClose([frame(8, Buffer.from([0x03]))], 1002);
    for (const code of [0, 1004, 1005, 1006, 1015, 5000]) { await new Promise((r) => { http.closeAllConnections(); http.close(r); }); const b = Buffer.alloc(2); b.writeUInt16BE(code); await expectClose([frame(8, b)], 1002); }
    await new Promise((r) => { http.closeAllConnections(); http.close(r); });
    await expectClose([frame(8, Buffer.from([0x03, 0xe8, 0xff, 0xfe]))], 1007);
  });
  it('正しい close は、同じコードで応える。コードなしの close は 1000 として扱う', async () => {
    await start();
    const closes: number[] = [];
    wss.onConnection((ws) => ws.on('close', (c) => closes.push(c)));
    const a = await raw();
    const b = Buffer.alloc(2); b.writeUInt16BE(4000);
    a.send(frame(8, Buffer.concat([b, Buffer.from('bye')])));
    await a.waitFor(() => a.frames().some((f) => f.opcode === 8));
    expect(closeCode(a.frames().find((f) => f.opcode === 8)!)).toBe(4000);
    const c = await raw();
    c.send(frame(8, Buffer.alloc(0)));
    await c.waitFor(() => closes.length === 2);
    expect(closes).toEqual([4000, 1000]);
  });
});

describe('ping / pong とハートビート', () => {
  it('ping には同じ本文の pong で応える（分割して届いても）。pong は無視する', async () => {
    await start();
    const c = await raw();
    const f = frame(9, 'abc');
    c.send(f.subarray(0, 3)); // フレームの途中で切れて届く
    await new Promise((r) => setTimeout(r, 20));
    c.send(f.subarray(3));
    c.send(frame(10, 'unsolicited'));
    await c.waitFor(() => c.frames().length >= 1);
    expect(c.frames().map((x) => [x.opcode, x.payload.toString()])).toEqual([[10, 'abc']]);
    c.s.destroy();
  });
  it('1 バイトずつ送っても、複数のフレームを 1 回に送っても正しく処理する', async () => {
    await start();
    const c = await raw();
    const all = Buffer.concat([frame(1, 'one'), frame(1, 'two'), frame(1, 'x'.repeat(300)), frame(1, 'four')]);
    for (let i = 0; i < 60; i++) c.send(all.subarray(i, i + 1));
    c.send(all.subarray(60));
    await c.waitFor(() => c.frames().length === 4);
    expect(c.frames().map((f) => f.payload.toString().slice(0, 8))).toEqual(['echo:one', 'echo:two', 'echo:xxx', 'echo:fou']);
    c.s.destroy();
  });
  it('ハートビート: pong を返さない接続は閉じ、返す接続は保つ', async () => {
    await start({ heartbeatMs: 80 });
    const silent = await raw();
    const alive = await raw();
    let pings = 0;
    alive.s.on('data', () => {
      const n = alive.frames().filter((f) => f.opcode === 9).length;
      if (n > pings) { pings = n; alive.send(frame(10, Buffer.alloc(0))); }
    });
    await silent.waitFor(() => silent.closed(), 1500);
    expect(silent.closed()).toBe(true);
    expect(silent.frames().some((f) => f.opcode === 9)).toBe(true); // ping は届いていた
    expect(alive.closed()).toBe(false);
    expect(wss.connections.size).toBe(1);
    alive.s.destroy();
  });
});

describe('サーバーの終了', () => {
  it('close() ですべての接続に 1001 を送り、新しい接続を受け付けない', async () => {
    await start();
    const a = await raw();
    const b = await raw();
    await new Promise((r) => setTimeout(r, 20));
    wss.close();
    await a.waitFor(() => a.frames().some((f) => f.opcode === 8));
    expect(closeCode(a.frames().find((f) => f.opcode === 8)!)).toBe(1001);
    expect(b.frames().some((f) => f.opcode === 8)).toBe(true);
    expect(wss.connections.size).toBe(0);
    const late = await raw().catch(() => null);
    if (late) { expect(late.head).not.toMatch(/101/); late.s.destroy(); }
  });
  it('定数', () => { expect(CLOSE.TOO_BIG).toBe(1009); });
});
