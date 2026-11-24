import { gunzipSync, inflateSync, brotliDecompressSync, constants } from 'node:zlib';
import { Readable } from 'node:stream';
import { createBrotliCompress } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { compressResponse, negotiateEncoding } from './contentEncoding';

describe('negotiateEncoding', () => {
  it('q 値・ワイルドカード・identity の扱い（RFC 9110 12.5.3）', () => {
    expect(negotiateEncoding(null)).toBe('identity');
    expect(negotiateEncoding('')).toBe('identity');
    expect(negotiateEncoding('gzip, deflate, br')).toBe('br'); // 同じ q はサーバーの好みの順
    expect(negotiateEncoding('gzip;q=1.0, br;q=0.5')).toBe('gzip');
    expect(negotiateEncoding('GZIP; Q=0.9')).toBe('gzip');
    expect(negotiateEncoding('x-gzip')).toBe('gzip');
    expect(negotiateEncoding('compress, zstd')).toBe('identity'); // 使えない方式だけ
    expect(negotiateEncoding('gzip;q=0')).toBe('identity');
    expect(negotiateEncoding('*')).toBe('br');
    expect(negotiateEncoding('*;q=0.5, gzip;q=0')).toBe('br');
    expect(negotiateEncoding('identity;q=0')).toBe(null); // 圧縮方式の指定が無く、無圧縮も不可
    expect(negotiateEncoding('gzip, identity;q=0')).toBe('gzip');
    expect(negotiateEncoding('*;q=0')).toBe(null);
    expect(negotiateEncoding('br;q=0.4, identity;q=0.5')).toBe('identity');
    expect(negotiateEncoding('gzip;q=abc')).toBe('gzip'); // 壊れた q は無視（既定 1）
    expect(negotiateEncoding('br', ['gzip'])).toBe('identity');
  });
});

const big = 'あいうえお,'.repeat(1000);
const json = (body: string, init: ResponseInit = {}) => new Response(body, { ...init, headers: { 'content-type': 'application/json', 'content-length': String(new TextEncoder().encode(body).length), ...(init.headers as Record<string, string>) } });
const req = (ae = 'gzip', extra: Record<string, string> = {}, method = 'GET') => new Request('https://x.test/', { method, headers: { 'accept-encoding': ae, ...extra } });
const bytes = async (r: Response) => Buffer.from(await r.arrayBuffer());

describe('compressResponse', () => {
  it('gzip / deflate で圧縮し、Content-Length を外して Vary と弱い ETag を付ける', async () => {
    const r = compressResponse(req('gzip'), json(big, { headers: { etag: '"v1"', vary: 'Origin' } }));
    expect(r.headers.get('content-encoding')).toBe('gzip');
    expect(r.headers.get('content-length')).toBeNull();
    expect(r.headers.get('vary')).toBe('Origin, Accept-Encoding');
    expect(r.headers.get('etag')).toBe('W/"v1"');
    const raw = await bytes(r);
    expect(raw.length).toBeLessThan(big.length / 5);
    expect(gunzipSync(raw).toString()).toBe(big);
    const d = compressResponse(req('deflate'), json(big));
    expect(inflateSync(await bytes(d)).toString()).toBe(big);
  });

  it('br は compressors で渡したときだけ使う', async () => {
    const br = (body: ReadableStream<Uint8Array>) => Readable.toWeb(Readable.fromWeb(body as never).pipe(createBrotliCompress({ params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }))) as unknown as ReadableStream<Uint8Array>;
    expect(compressResponse(req('br, gzip;q=0.5'), json(big)).headers.get('content-encoding')).toBe('gzip');
    const r = compressResponse(req('br, gzip;q=0.5'), json(big), { compressors: { br } });
    expect(r.headers.get('content-encoding')).toBe('br');
    expect(brotliDecompressSync(await bytes(r)).toString()).toBe(big);
  });

  it('圧縮しない条件では元の応答をそのまま返す', async () => {
    const same = (r: Request, res: Response) => expect(compressResponse(r, res)).toBe(res);
    same(req(), json('{"small":true}'));
    same(req(), new Response(big, { headers: { 'content-type': 'image/png' } }));
    same(req(), new Response(big, { headers: { 'content-type': 'text/plain', 'content-encoding': 'gzip' } }));
    same(req(), new Response(big, { headers: { 'content-type': 'text/plain', 'cache-control': 'public, no-transform' } }));
    same(req('gzip', { range: 'bytes=0-10' }), json(big));
    same(req('gzip', {}, 'HEAD'), json(big));
    same(req(), new Response(null, { status: 204 }));
    expect(compressResponse(req(), new Response(big, { headers: { 'content-type': 'image/svg+xml' } })).headers.get('content-encoding')).toBe('gzip');
  });

  it('identity を選んだときも Vary を付け、本文は変えない', async () => {
    const r = compressResponse(req('gzip;q=0'), json(big, { headers: { vary: 'accept-encoding' } }));
    expect(r.headers.get('content-encoding')).toBeNull();
    expect(r.headers.get('vary')).toBe('accept-encoding');
    expect(await r.text()).toBe(big);
  });
});
