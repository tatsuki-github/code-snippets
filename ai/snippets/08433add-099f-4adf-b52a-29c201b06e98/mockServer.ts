// テスト・開発用のモック HTTP サーバー（node:http）。応答の順番・遅延・接続切断・ヘッダーを指定でき、届いたリクエストを記録する。127.0.0.1 の空きポートで待ち受ける。
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface MockResponse {
  status?: number;
  headers?: Record<string, string | string[]>;
  /** 文字列はそのまま、オブジェクトは JSON にして返す。 */
  body?: string | Uint8Array;
  json?: unknown;
  /** 応答を返すまでの遅延（ms）。 */
  delayMs?: number;
  /** true なら、応答せずに接続を切る（通信エラーの再現）。 */
  drop?: boolean;
  /** 本文を、この間隔（ms）で 1 バイトずつ流す（遅い応答・タイムアウトの再現）。 */
  trickleMs?: number;
}
export interface RecordedRequest {
  method: string;
  path: string;
  query: Record<string, string | string[]>;
  headers: Record<string, string | string[] | undefined>;
  body: string;
  /** 受け取った順（0 から）。 */
  index: number;
}
export type MockHandler = MockResponse | MockResponse[] | ((req: RecordedRequest, n: number) => MockResponse | Promise<MockResponse>);
export interface MockServer {
  /** 例: http://127.0.0.1:41234 */
  url: string;
  requests: RecordedRequest[];
  /** 経路を登録する。配列は順番に 1 つずつ返し、最後のものを繰り返す。path は完全一致の文字列か正規表現。method を省略すると全メソッド。 */
  on(method: string | '*', path: string | RegExp, handler: MockHandler): MockServer;
  /** 登録した経路と記録を消す。 */
  reset(): void;
  close(): Promise<void>;
}
const MAX_BODY = 5 * 1024 * 1024;

export const startMockServer = async (): Promise<MockServer> => {
  const routes: { method: string; path: string | RegExp; handler: MockHandler; hits: number }[] = [];
  const requests: RecordedRequest[] = [];
  const sockets = new Set<import('node:net').Socket>();
  const server: Server = createServer(async (req: IncomingMessage, res) => {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req) {
      size += (c as Buffer).length;
      if (size > MAX_BODY) {
        res.statusCode = 413;
        res.end();
        return;
      }
      chunks.push(c as Buffer);
    }
    const url = new URL(req.url ?? '/', 'http://localhost');
    const query: Record<string, string | string[]> = {};
    for (const [k, v] of url.searchParams) {
      const prev = query[k];
      query[k] = prev === undefined ? v : Array.isArray(prev) ? [...prev, v] : [prev, v];
    }
    const rec: RecordedRequest = { method: req.method ?? 'GET', path: url.pathname, query, headers: { ...req.headers }, body: Buffer.concat(chunks).toString('utf8'), index: requests.length };
    requests.push(rec);
    const route = routes.find((r) => (r.method === '*' || r.method === rec.method) && (typeof r.path === 'string' ? r.path === rec.path : r.path.test(rec.path)));
    let spec: MockResponse = { status: 404, json: { error: 'no route' } };
    if (route) {
      const n = route.hits++;
      const h = route.handler;
      spec = typeof h === 'function' ? await h(rec, n) : Array.isArray(h) ? h[Math.min(n, h.length - 1)]! : h;
    }
    if (spec.delayMs) await new Promise((r) => setTimeout(r, spec.delayMs));
    if (spec.drop) {
      req.socket.destroy();
      return;
    }
    const body = spec.json !== undefined ? JSON.stringify(spec.json) : spec.body ?? '';
    res.statusCode = spec.status ?? 200;
    if (spec.json !== undefined) res.setHeader('content-type', 'application/json');
    for (const [k, v] of Object.entries(spec.headers ?? {})) res.setHeader(k, v);
    if (spec.trickleMs) {
      res.flushHeaders();
      const buf = Buffer.from(body);
      for (let i = 0; i < buf.length && !res.destroyed; i++) {
        res.write(buf.subarray(i, i + 1));
        await new Promise((r) => setTimeout(r, spec.trickleMs));
      }
      res.end();
    } else res.end(body);
  });
  server.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  const mock: MockServer = {
    url: `http://127.0.0.1:${port}`,
    requests,
    on(method, path, handler) {
      routes.push({ method: method.toUpperCase(), path, handler, hits: 0 });
      return mock;
    },
    reset() {
      routes.length = 0;
      requests.length = 0;
    },
    close: () =>
      new Promise((resolve) => {
        for (const s of sockets) s.destroy();
        server.close(() => resolve());
      }),
  };
  return mock;
};
