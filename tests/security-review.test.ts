import { describe, expect, it } from 'vitest';
import { createPoliteFetcher, isPublicHttpUrl } from '../scripts/catalog/biz-library/scrape';
import { generateStorageKey } from '../scripts/catalog/biz-library/fileValidation';
import { clientIp, rateLimit } from '../scripts/catalog/scaffold-library/middleware';
import { serve } from '../scripts/catalog/scaffold-library/nodeServer';

describe('SSRF 対策（scrape）', () => {
  it.each([
    'http://127.0.0.1/', 'http://localhost/', 'http://10.0.0.5/', 'http://192.168.1.1/', 'http://172.16.0.1/', 'http://169.254.169.254/latest/meta-data/',
    'http://2130706433/', 'http://0x7f.1/', 'http://0177.0.0.1/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://[fe80::1]/', 'http://[fd00::1]/', 'http://100.64.0.1/',
    'http://intranet/', 'http://printer.local/', 'http://db.internal/', 'file:///etc/passwd', 'ftp://example.com/', 'http://user:pw@example.com/', 'gopher://example.com/', 'not a url',
  ])('内部向け・不正な URL は拒否: %s', (u) => expect(isPublicHttpUrl(u)).toBe(false));
  it.each(['https://example.com/a?b=1', 'http://93.184.216.34/', 'https://sub.example.co.jp:8443/x', 'http://[2606:4700:4700::1111]/'])('公開 URL は許可: %s', (u) => expect(isPublicHttpUrl(u)).toBe(true));

  const res = (status: number, headers: Record<string, string> = {}, body = '') => ({ ok: status < 400, status, headers: { get: (n: string) => headers[n.toLowerCase()] ?? null }, text: async () => body });
  it('内部アドレスは取得せず、リダイレクト先も検査する', async () => {
    const calls: string[] = [];
    const fetchImpl = async (url: string) => { calls.push(url); return url === 'https://pub.example.com/' ? res(302, { location: 'http://169.254.169.254/latest/meta-data/' }) : res(200, {}, 'SECRET'); };
    const f = createPoliteFetcher({ userAgent: 'bot', minIntervalMs: 0, fetchImpl, sleep: async () => undefined });
    await expect(f.get('http://127.0.0.1:8080/admin')).rejects.toThrow('blocked URL');
    await expect(f.get('https://pub.example.com/')).rejects.toThrow('blocked URL');
    expect(calls).toEqual(['https://pub.example.com/']); // 内部アドレスへは一度も接続していない
  });
  it('公開サイト間のリダイレクトは辿る。相対 Location も解決する。回数上限あり', async () => {
    const fetchImpl = async (url: string) => (url === 'https://a.example.com/' ? res(301, { location: '/next' }) : res(200, {}, 'ok'));
    const f = createPoliteFetcher({ userAgent: 'bot', minIntervalMs: 0, fetchImpl, sleep: async () => undefined });
    expect(await f.get('https://a.example.com/')).toBe('ok');
    const loop = createPoliteFetcher({ userAgent: 'bot', minIntervalMs: 0, maxRedirects: 2, fetchImpl: async () => res(302, { location: 'https://a.example.com/' }), sleep: async () => undefined });
    await expect(loop.get('https://a.example.com/')).rejects.toThrow('too many redirects');
  });
  it('allowUrl で社内サイトの巡回を明示的に許可できる', async () => {
    const f = createPoliteFetcher({ userAgent: 'bot', minIntervalMs: 0, allowUrl: () => true, fetchImpl: async () => res(200, {}, 'intra'), sleep: async () => undefined });
    expect(await f.get('http://intranet/')).toBe('intra');
  });
});

describe('保存キー', () => {
  it('prefix に ".." や不正な文字があると拒否する', () => {
    for (const p of ['../etc', 'a/../b', 'a//b', 'a b', 'a\\b', '', 'a/%2e%2e']) expect(() => generateStorageKey(p, 'png')).toThrow('invalid prefix');
    expect(generateStorageKey('/uploads/docs/', 'png', new Date('2026-05-01T00:00:00Z'))).toMatch(/^uploads\/docs\/2026\/05\/[0-9a-f-]+\.png$/);
  });
});

describe('クライアント IP（レート制限・監査ログ）', () => {
  const ctx = (h: Record<string, string>) => ({ req: new Request('http://t/', { headers: h }) }) as never;
  it('X-Forwarded-For は左端（クライアントが書ける値）ではなく、右から数える', () => {
    expect(clientIp(ctx({ 'x-forwarded-for': '1.1.1.1, 203.0.113.9' }))).toBe('203.0.113.9');
    expect(clientIp(ctx({ 'x-forwarded-for': '6.6.6.6, 203.0.113.9, 10.0.0.1' }), 2)).toBe('203.0.113.9');
    expect(clientIp(ctx({ 'cf-connecting-ip': '198.51.100.7', 'x-forwarded-for': '1.1.1.1' }))).toBe('198.51.100.7');
    expect(clientIp(ctx({}))).toBe('unknown');
  });
  it('X-Forwarded-For を毎回変えてもレート制限を回避できない', async () => {
    const mw = rateLimit({ limit: 2, windowMs: 60_000 });
    const run = async (spoof: string) => (await mw({ req: new Request('http://t/', { headers: { 'x-forwarded-for': `${spoof}, 203.0.113.9` } }), url: new URL('http://t/'), params: {}, state: {} }, async () => new Response('ok'))).status;
    expect([await run('1.1.1.1'), await run('2.2.2.2'), await run('3.3.3.3')]).toEqual([200, 200, 429]);
  });
});

describe('nodeServer の転送ヘッダー', () => {
  it('trustProxy でなければクライアントが付けた X-Forwarded-For / cf-connecting-ip を信用せず接続元に置き換える', async () => {
    const seen: Record<string, string | null> = {};
    const app = { fetch: (req: Request) => { seen.xff = req.headers.get('x-forwarded-for'); seen.cf = req.headers.get('cf-connecting-ip'); return new Response('ok'); } };
    const s = await serve(app, { port: 0, hostname: '127.0.0.1' });
    await fetch(`http://127.0.0.1:${s.port}/`, { headers: { 'x-forwarded-for': '6.6.6.6', 'cf-connecting-ip': '6.6.6.6' } });
    await s.close();
    expect(seen.xff).toMatch(/127\.0\.0\.1$/);
    expect(seen.cf).toBeNull();
    const t = await serve(app, { port: 0, hostname: '127.0.0.1', trustProxy: true });
    await fetch(`http://127.0.0.1:${t.port}/`, { headers: { 'x-forwarded-for': '203.0.113.9' } });
    await t.close();
    expect(seen.xff).toBe('203.0.113.9');
  });
});

import { signJwt, verifyJwt } from '../scripts/catalog/biz-library/jwt';
import { createIdempotency } from '../scripts/catalog/biz-library/idempotency';
import { createApp } from '../scripts/catalog/scaffold-library/httpApp';
import { createMemoryRepository, registerCrud } from '../scripts/catalog/scaffold-library/crudResource';
import { HttpError } from '../scripts/catalog/scaffold-library/httpApp';
import { v } from '../scripts/catalog/scaffold-library/validateInput';

describe('既定を安全側にした変更', () => {
  const SECRET = 'k'.repeat(40);
  it('verifyJwt: exp のないトークンは既定で拒否し、requireExp: false で明示したときだけ通す', async () => {
    const t = await signJwt({ sub: 'u' }, SECRET); // exp なし
    await expect(verifyJwt(t, SECRET)).rejects.toMatchObject({ code: 'expired' });
    expect((await verifyJwt(t, SECRET, { requireExp: false })).sub).toBe('u');
    expect((await verifyJwt(await signJwt({ sub: 'u' }, SECRET, { expiresInSec: 60 }), SECRET)).sub).toBe('u');
  });

  it('idempotency: scope を渡すと、別の利用者が同じキーでも結果を共有しない', async () => {
    const idem = createIdempotency<string>();
    expect(await idem.run('same-key', 'fp', async () => 'alice-result', 'user:alice')).toBe('alice-result');
    expect(await idem.run('same-key', 'fp', async () => 'bob-result', 'user:bob')).toBe('bob-result');
    expect(await idem.run('same-key', 'fp', async () => 'x', 'user:alice')).toBe('alice-result'); // 同じ利用者は再利用
    // scope とキーの境目をずらしても衝突しない
    expect(await idem.run('b:c', 'fp', async () => 'one', 'a')).toBe('one');
    expect(await idem.run('c', 'fp', async () => 'two', 'a:b')).toBe('two');
  });

  it('crudResource: 権限のない人には、対象が存在してもしなくても同じ応答（ID の存在を推測させない）', async () => {
    const app = createApp();
    const repo = createMemoryRepository<{ id: string; version: number; title: string }>();
    registerCrud(app, '/t', {
      repo, createSchema: v.object({ title: v.string() }), updateSchema: v.object({ title: v.string().optional() }), sortable: ['title'],
      authorize: (c, action) => { if (action !== 'list' && c.req.headers.get('x-role') !== 'admin') throw new HttpError(403, 'forbidden', 'forbidden'); },
    });
    const admin = { 'content-type': 'application/json', 'x-role': 'admin' };
    const made = (await (await app.fetch(new Request('http://t/t', { method: 'POST', headers: admin, body: JSON.stringify({ title: 'x' }) }))).json()) as { id: string };
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      const body = method === 'PATCH' ? JSON.stringify({ title: 'y', version: 1 }) : undefined;
      const exists = await app.fetch(new Request(`http://t/t/${made.id}`, { method, headers: { 'content-type': 'application/json' }, body }));
      const missing = await app.fetch(new Request('http://t/t/no-such-id', { method, headers: { 'content-type': 'application/json' }, body }));
      expect([method, exists.status, missing.status]).toEqual([method, 403, 403]);
    }
  });
});
