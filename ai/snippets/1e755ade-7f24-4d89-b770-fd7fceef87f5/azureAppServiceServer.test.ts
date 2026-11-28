import { request, type IncomingMessage } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { clientIp, createAppServer, originalProto, readAppServiceEnv, resolvePort, type AppServer } from './azureAppServiceServer';

const quiet = { info: () => {}, warn: () => {}, error: () => {} };
const fakeReq = (headers: Record<string, string>, remoteAddress = '10.0.0.5') => ({ headers, socket: { remoteAddress } }) as unknown as IncomingMessage;
let current: AppServer | undefined;
afterEach(async () => { await current?.shutdown('test'); current = undefined; });

function get(port: number, path: string, headers: Record<string, string> = {}) {
  return new Promise<{ status: number; body: string; headers: Record<string, unknown> }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, headers, agent: false }, (res) => {
      let body = ''; res.setEncoding('utf8');
      res.on('data', (c) => (body += c)); res.on('end', () => resolve({ status: res.statusCode!, body, headers: res.headers }));
    });
    req.on('error', reject); req.end();
  });
}

describe('環境変数と前段のヘッダー', () => {
  it('PORT を読む（既定 8080）。不正値は例外', () => {
    expect(resolvePort({ PORT: '8181' })).toBe(8181);
    expect(resolvePort({})).toBe(8080);
    expect(() => resolvePort({ PORT: 'abc' })).toThrow(/PORT/);
  });
  it('WEBSITE_* を読む', () => {
    expect(readAppServiceEnv({ WEBSITE_SITE_NAME: 'app1', WEBSITE_HOSTNAME: 'app1.azurewebsites.net', WEBSITE_INSTANCE_ID: 'abc' })).toEqual({ siteName: 'app1', hostname: 'app1.azurewebsites.net', instanceId: 'abc', resourceGroup: undefined, onAppService: true });
    expect(readAppServiceEnv({}).onAppService).toBe(false);
  });
  it('X-Forwarded-Proto: 最初の値を使う', () => {
    expect(originalProto(fakeReq({ 'x-forwarded-proto': 'https' }))).toBe('https');
    expect(originalProto(fakeReq({ 'x-forwarded-proto': 'HTTPS, http' }))).toBe('https');
    expect(originalProto(fakeReq({}))).toBe('http');
  });
  it('X-Forwarded-For: 信頼できるプロキシの数だけ右から数え、ポートを外す', () => {
    expect(clientIp(fakeReq({ 'x-forwarded-for': '203.0.113.7:51234' }))).toBe('203.0.113.7');
    expect(clientIp(fakeReq({ 'x-forwarded-for': '1.1.1.1, 203.0.113.7:51234' }))).toBe('203.0.113.7'); // 左の 1.1.1.1 は偽装されうる
    expect(clientIp(fakeReq({ 'x-forwarded-for': '198.51.100.1, 203.0.113.7:1' }), 2)).toBe('198.51.100.1');
    expect(clientIp(fakeReq({ 'x-forwarded-for': '[2001:db8::1]:443' }))).toBe('2001:db8::1');
    expect(clientIp(fakeReq({}))).toBe('10.0.0.5');
  });
});

describe('createAppServer', () => {
  it('タイムアウトの設定値（フロントの 230 秒より長い keep-alive）', () => {
    current = createAppServer({ handler: () => {}, env: { PORT: '0' }, log: quiet });
    expect(current.server.keepAliveTimeout).toBeGreaterThan(230_000);
    expect(current.server.headersTimeout).toBeGreaterThan(current.server.keepAliveTimeout);
  });

  it('/healthz は 200、readiness 失敗は 503、ハンドラーの例外は 500', async () => {
    let ready = true;
    current = createAppServer({
      env: { PORT: '0', WEBSITE_INSTANCE_ID: 'abcdef0123456789' }, log: quiet,
      readiness: async () => { if (!ready) throw new Error('db down'); },
      handler: (req, res) => {
        if (req.url === '/boom') throw new Error('secret detail');
        res.writeHead(200, { 'content-type': 'text/plain' }); res.end(`proto=${originalProto(req)}`);
      },
    });
    const port = await current.listen();
    const h = await get(port, '/healthz');
    expect(h.status).toBe(200);
    expect(JSON.parse(h.body)).toEqual({ status: 'ok', instance: 'abcdef01' });
    expect((await get(port, '/', { 'x-forwarded-proto': 'https' })).body).toBe('proto=https');
    const boom = await get(port, '/boom');
    expect(boom.status).toBe(500);
    expect(boom.body).not.toContain('secret detail');
    ready = false;
    expect((await get(port, '/healthz')).status).toBe(503);
  });

  it('shutdown: 処理中の要求を待って閉じる。猶予を過ぎたら強制終了して false', async () => {
    let release!: () => void;
    current = createAppServer({
      env: { PORT: '0' }, log: quiet, shutdownTimeoutMs: 100,
      handler: async (req, res) => {
        if (req.url === '/slow') await new Promise<void>((r) => (release = r));
        res.end('done');
      },
    });
    const port = await current.listen();
    const slow = get(port, '/slow');
    await new Promise((r) => setTimeout(r, 30));
    const shutdown = current.shutdown('SIGTERM');
    expect(current.shuttingDown).toBe(true);
    release();
    expect((await slow).body).toBe('done');
    expect(await shutdown).toBe(true);
    expect(await current.shutdown('again')).toBe(true); // 2 回目は同じ結果

    const stuck = createAppServer({ env: { PORT: '0' }, log: quiet, shutdownTimeoutMs: 50, handler: () => new Promise(() => {}) });
    const p2 = await stuck.listen();
    const hanging = get(p2, '/hang').catch((e: Error) => e);
    await new Promise((r) => setTimeout(r, 30));
    expect(await stuck.shutdown('SIGTERM')).toBe(false);
    expect(await hanging).toBeInstanceOf(Error); // 強制的に切断された
  });
});
