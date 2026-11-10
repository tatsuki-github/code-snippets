import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';

/** fetch 形式のハンドラー（httpApp の app.fetch）を Node.js の http サーバーで動かす。ボディ上限・SIGTERM でのグレースフルシャットダウン付き。 */
export type FetchHandler = { fetch(req: Request): Promise<Response> | Response };
export type ServeOptions = { port?: number; hostname?: string; maxBodyBytes?: number; shutdownTimeoutMs?: number; trustProxy?: boolean };

async function readBody(req: IncomingMessage, max: number): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > max) return null;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

async function handle(app: FetchHandler, req: IncomingMessage, res: ServerResponse, o: ServeOptions) {
  try {
    const host = req.headers.host ?? 'localhost';
    const proto = o.trustProxy && req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    const headers = new Headers();
    for (const [k, val] of Object.entries(req.headers)) if (val !== undefined) headers.set(k, Array.isArray(val) ? val.join(', ') : val);
    if (!o.trustProxy) {
      // プロキシを挟まない公開では、クライアントが付けた転送ヘッダー（レート制限や監査ログの IP 偽装）を信用せず、実際の接続元に置き換える
      headers.delete('cf-connecting-ip');
      headers.set('x-forwarded-for', req.socket.remoteAddress ?? 'unknown');
    }
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const body = hasBody ? await readBody(req, o.maxBodyBytes ?? 1_000_000) : undefined;
    if (body === null) {
      res.writeHead(413, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { code: 'payload_too_large', message: 'リクエストが大きすぎます' } }));
      return;
    }
    // クライアントが切断したら req.signal を中止する（LLM への問い合わせなど、時間のかかる上流処理を止められる）
    const aborter = new AbortController();
    res.on('close', () => { if (!res.writableFinished) aborter.abort(); });
    const response = await app.fetch(new Request(`${proto}://${host}${req.url ?? '/'}`, { method: req.method, headers, body: body && body.length ? new Uint8Array(body) : undefined, signal: aborter.signal }));
    const out: Record<string, string | string[]> = {};
    response.headers.forEach((val, k) => {
      if (k !== 'set-cookie') out[k] = val;
    });
    const cookies = response.headers.getSetCookie();
    if (cookies.length) out['set-cookie'] = cookies;
    res.writeHead(response.status, out);
    if (!response.body || req.method === 'HEAD') return void res.end();
    await pipeline(Readable.fromWeb(response.body as NodeReadableStream<Uint8Array>), res);
  } catch (err) {
    if (res.destroyed) return;
    console.error(err);
    if (res.headersSent) return void res.destroy();
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 'internal', message: 'サーバーエラーが発生しました' } }));
  }
}

export function serve(app: FetchHandler, o: ServeOptions = {}): Promise<{ server: Server; port: number; close: () => Promise<void> }> {
  const server = createServer((req, res) => void handle(app, req, res, o));
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  const sockets = new Set<import('node:net').Socket>();
  server.on('connection', (s) => (sockets.add(s), s.on('close', () => sockets.delete(s))));
  const close = () =>
    new Promise<void>((resolve) => {
      const force = setTimeout(() => sockets.forEach((s) => s.destroy()), o.shutdownTimeoutMs ?? 10_000);
      server.close(() => (clearTimeout(force), resolve()));
      server.closeIdleConnections();
    });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(o.port ?? 3000, o.hostname ?? '0.0.0.0', () => resolve({ server, port: (server.address() as { port: number }).port, close }));
  });
}

/** SIGTERM / SIGINT で新規接続を止め、処理中のリクエストの完了を待ってから終了する（コンテナの停止に対応）。 */
export function shutdownOnSignal(close: () => Promise<void>, signals: NodeJS.Signals[] = ['SIGTERM', 'SIGINT']): void {
  let closing = false;
  for (const s of signals) process.on(s, () => void (!closing && ((closing = true), close().then(() => process.exit(0)))));
}
