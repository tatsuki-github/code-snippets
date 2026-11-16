import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { BlobClient, BlobError, assertBlobName, assertContainerName, parseBlobConnectionString } from './azureBlobClient';

const KEY = Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');
const CS = `DefaultEndpointsProtocol=https;AccountName=acct;AccountKey=${KEY};EndpointSuffix=core.windows.net`;
const NOW = new Date('2026-11-17T01:02:03Z');
const sign = (text: string) => createHmac('sha256', Buffer.from(KEY, 'base64')).update(text, 'utf8').digest('base64');

/** Shared Key の署名を Node の crypto で独立に検証し、コンテナ・blob を保持する疑似 Blob Storage。 */
function fakeBlob(o: { throttle?: number; pageSize?: number } = {}) {
  const containers = new Map<string, Map<string, { data: Uint8Array; type: string; meta: Record<string, string>; etag: string }>>();
  const log: { method: string; path: string; headers: Headers }[] = [];
  let throttle = o.throttle ?? 0, seq = 0;
  const fetch = (async (u: any, init: any) => {
    const url = new URL(String(u)); const h = new Headers(init.headers); const method = String(init.method);
    log.push({ method, path: url.pathname + url.search, headers: h });
    const xms = [...h.entries()].filter(([k]) => k.startsWith('x-ms-')).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => `${k}:${v}\n`).join('');
    const q = [...new Set([...url.searchParams.keys()])].sort().map((k) => `\n${k}:${url.searchParams.getAll(k).join(',')}`).join('');
    const len = init.body && init.body.byteLength ? String(init.body.byteLength) : '';
    const sts = `${method}\n\n\n${len}\n\n${h.get('content-type') ?? ''}\n\n\n${h.get('if-match') ?? ''}\n${h.get('if-none-match') ?? ''}\n\n\n${xms}/acct${url.pathname}${q}`;
    if (h.get('authorization') !== `SharedKey acct:${sign(sts)}`) return new Response('<Error><Code>AuthenticationFailed</Code></Error>', { status: 403 });
    if (throttle > 0) { throttle--; return new Response('', { status: 503, headers: { 'retry-after': '2' } }); }
    const parts = decodeURIComponent(url.pathname).split('/').filter(Boolean);
    const [cname, ...rest] = parts; const name = rest.join('/');
    if (!name) {
      if (method === 'PUT') { if (containers.has(cname!)) return new Response('<Error><Code>ContainerAlreadyExists</Code></Error>', { status: 409 }); containers.set(cname!, new Map()); return new Response(null, { status: 201 }); }
      const c = containers.get(cname!); if (!c) return new Response('<Error><Code>ContainerNotFound</Code></Error>', { status: 404 });
      if (method === 'DELETE') { containers.delete(cname!); return new Response(null, { status: 202 }); }
      const prefix = url.searchParams.get('prefix') ?? '', marker = Number(url.searchParams.get('marker') ?? 0);
      const names = [...c.keys()].filter((n) => n.startsWith(prefix)).sort(); const size = Math.min(Number(url.searchParams.get('maxresults')), o.pageSize ?? 1e9);
      const page = names.slice(marker, marker + size);
      const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      return new Response(`<?xml version="1.0"?><EnumerationResults><Blobs>${page.map((n) => { const b = c.get(n)!; return `<Blob><Name>${esc(n)}</Name><Properties><Content-Length>${b.data.length}</Content-Length><Content-Type>${b.type}</Content-Type><Etag>${b.etag}</Etag><Last-Modified>x</Last-Modified></Properties></Blob>`; }).join('')}</Blobs><NextMarker>${marker + size < names.length ? marker + size : ''}</NextMarker></EnumerationResults>`, { status: 200 });
    }
    const c = containers.get(cname!); if (!c) return new Response('<Error><Code>ContainerNotFound</Code></Error>', { status: 404 });
    if (method === 'PUT') {
      if (h.get('if-none-match') === '*' && c.has(name)) return new Response('<Error><Code>BlobAlreadyExists</Code></Error>', { status: 409 });
      const meta: Record<string, string> = {}; h.forEach((v, k) => { if (k.startsWith('x-ms-meta-')) meta[k.slice(10)] = v; });
      const etag = `"0x${++seq}"`; c.set(name, { data: new Uint8Array(init.body), type: h.get('content-type') ?? '', meta, etag });
      return new Response(null, { status: 201, headers: { etag, 'last-modified': 'Tue, 17 Nov 2026 01:02:03 GMT' } });
    }
    const b = c.get(name); if (!b) return new Response(method === 'HEAD' ? null : '<Error><Code>BlobNotFound</Code></Error>', { status: 404 });
    if (method === 'DELETE') { c.delete(name); return new Response(null, { status: 202 }); }
    const headers: Record<string, string> = { 'content-type': b.type, etag: b.etag, 'content-length': String(b.data.length), ...Object.fromEntries(Object.entries(b.meta).map(([k, v]) => [`x-ms-meta-${k}`, v])) };
    return new Response(method === 'HEAD' ? null : (b.data as BodyInit), { status: 200, headers });
  }) as any;
  return { fetch, containers, log };
}
const mk = (s: ReturnType<typeof fakeBlob>, extra = {}) => new BlobClient({ connectionString: CS, fetch: s.fetch, now: () => NOW, sleep: async () => {}, ...extra });

describe('接続文字列・名前', () => {
  it('通常・BlobEndpoint 指定・Azurite を解析する', () => {
    expect(parseBlobConnectionString(CS)).toEqual({ account: 'acct', key: KEY, endpoint: 'https://acct.blob.core.windows.net' });
    expect(parseBlobConnectionString(`AccountName=a;AccountKey=${KEY};BlobEndpoint=http://127.0.0.1:10000/a/`).endpoint).toBe('http://127.0.0.1:10000/a');
    const dev = parseBlobConnectionString('UseDevelopmentStorage=true');
    expect(dev).toMatchObject({ account: 'devstoreaccount1', endpoint: 'http://127.0.0.1:10000/devstoreaccount1' });
    expect(() => parseBlobConnectionString('AccountName=a')).toThrow(/AccountKey/);
  });
  it('コンテナ名・blob 名の検証', () => {
    for (const bad of ['AB', 'a', 'my_container', '-abc', 'abc-', 'a--b', 'x'.repeat(64)]) expect(() => assertContainerName(bad)).toThrow(RangeError);
    expect(assertContainerName('uploads-2026')).toBe('uploads-2026');
    for (const bad of ['', '/a', 'a/../b', './a', 'a\\b', 'a\nb', 'x'.repeat(1025)]) expect(() => assertBlobName(bad)).toThrow(RangeError);
    expect(assertBlobName('users/1/日本語 ファイル.pdf')).toBe('users/1/日本語 ファイル.pdf');
  });
});

describe('コンテナ・blob の操作（Shared Key 署名つき）', () => {
  it('コンテナ作成（既存は 409 でも成功）→ アップロード → ダウンロード → プロパティ → 削除', async () => {
    const s = fakeBlob(); const b = mk(s);
    expect(await b.createContainerIfNotExists('files')).toBe(true);
    expect(await b.createContainerIfNotExists('files')).toBe(false);
    const up = await b.upload('files', 'docs/メモ 1.txt', 'こんにちは', { metadata: { owner: 'u1', kind: 'memo' } });
    expect(up.etag).toBeTruthy();
    expect(await b.downloadText('files', 'docs/メモ 1.txt')).toBe('こんにちは');
    const p = (await b.properties('files', 'docs/メモ 1.txt'))!;
    expect(p).toMatchObject({ size: 15, contentType: 'text/plain; charset=utf-8', metadata: { owner: 'u1', kind: 'memo' } });
    expect(await b.exists('files', 'nope')).toBe(false);
    expect(await b.download('files', 'nope')).toBeUndefined();
    expect(await b.delete('files', 'docs/メモ 1.txt')).toBe(true);
    expect(await b.delete('files', 'docs/メモ 1.txt')).toBe(false);
    expect(await b.deleteContainer('files')).toBe(true);
  });
  it('バイナリはそのまま往復し、overwrite:false は既存を壊さない', async () => {
    const s = fakeBlob(); const b = mk(s); await b.createContainerIfNotExists('files');
    const bytes = Uint8Array.from([0, 255, 1, 2, 128]);
    await b.upload('files', 'a.bin', bytes, { contentType: 'image/png' });
    expect([...(await b.download('files', 'a.bin'))!.data]).toEqual([0, 255, 1, 2, 128]);
    await expect(b.upload('files', 'a.bin', 'x', { overwrite: false })).rejects.toMatchObject({ status: 409, code: 'BlobAlreadyExists' });
    expect((await b.download('files', 'a.bin'))!.data.length).toBe(5);
  });
  it('空のファイルも保存できる', async () => {
    const s = fakeBlob(); const b = mk(s); await b.createContainerIfNotExists('files');
    await b.upload('files', 'empty', new Uint8Array());
    expect((await b.download('files', 'empty'))!.data.length).toBe(0);
  });
  it('maxBytes を超えるものは読み込まない', async () => {
    const s = fakeBlob(); const b = mk(s); await b.createContainerIfNotExists('files');
    await b.upload('files', 'big', new Uint8Array(100));
    await expect(b.download('files', 'big', { maxBytes: 10 })).rejects.toThrow(RangeError);
  });
  it('メタデータは非 ASCII・不正なキーを拒否する', async () => {
    const s = fakeBlob(); const b = mk(s); await b.createContainerIfNotExists('files');
    await expect(b.upload('files', 'a', 'x', { metadata: { name: '日本語' } })).rejects.toThrow(RangeError);
    await expect(b.upload('files', 'a', 'x', { metadata: { 'bad-key': 'v' } })).rejects.toThrow(RangeError);
    await b.upload('files', 'a', 'x', { metadata: { name: encodeURIComponent('日本語') } });
  });
  it('存在しないコンテナは BlobError（鍵を含めない）', async () => {
    const s = fakeBlob(); const e = await mk(s).upload('nocontainer', 'a', 'x').catch((x) => x);
    expect(e).toBeInstanceOf(BlobError); expect(e.status).toBe(404); expect(e.code).toBe('ContainerNotFound');
    expect(e.message).not.toContain(KEY);
  });
  it('署名が違うと 403', async () => {
    const s = fakeBlob();
    const bad = new BlobClient({ connectionString: CS.replace(KEY, Buffer.from('another-key-another-key-another!').toString('base64')), fetch: s.fetch, now: () => NOW });
    await expect(bad.createContainerIfNotExists('files')).rejects.toMatchObject({ status: 403 });
  });
  it('503 は Retry-After に従って再試行し、上限で諦める', async () => {
    const waits: number[] = []; const s = fakeBlob({ throttle: 2 });
    await mk(s, { sleep: async (ms: number) => { waits.push(ms); } }).createContainerIfNotExists('files');
    expect(waits).toEqual([2000, 2000]);
    await expect(mk(fakeBlob({ throttle: 99 }), { maxRetries: 1 }).createContainerIfNotExists('files')).rejects.toMatchObject({ status: 503 });
  });
});

describe('一覧', () => {
  it('prefix・ページングをたどり、XML のエスケープを戻す', async () => {
    const s = fakeBlob({ pageSize: 2 }); const b = mk(s); await b.createContainerIfNotExists('files');
    for (const n of ['a/1', 'a/2', 'a/3', 'a/x&y', 'b/1']) await b.upload('files', n, n);
    const list = await b.listAll('files', { prefix: 'a/' });
    expect(list.map((x) => x.name)).toEqual(['a/1', 'a/2', 'a/3', 'a/x&y']);
    expect(list[0]).toMatchObject({ size: 3, contentType: 'text/plain; charset=utf-8' });
    expect(s.log.filter((l) => l.path.includes('comp=list'))).toHaveLength(2);
    expect(await b.listAll('files', { maxItems: 3 })).toHaveLength(3);
  });
});

describe('SAS URL', () => {
  const verify = (url: string, canonical: string, extra: { rscd?: string; rsct?: string } = {}) => {
    const q = new URL(url).searchParams;
    const sts = [q.get('sp'), q.get('st'), q.get('se'), canonical, '', '', q.get('spr'), q.get('sv'), q.get('sr'), '', '', '', extra.rscd ?? '', '', '', extra.rsct ?? ''].join('\n');
    return q.get('sig') === sign(sts);
  };
  it('blob の SAS: 署名・権限・有効期限・エンコード', async () => {
    const b = mk(fakeBlob());
    const url = await b.sasUrl('files', 'users/1/日本語 a.png', { permissions: 'cw', expiresInSec: 600 });
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe('https://acct.blob.core.windows.net/files/users/1/%E6%97%A5%E6%9C%AC%E8%AA%9E%20a.png');
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ sp: 'cw', sr: 'b', spr: 'https', sv: '2022-11-02', st: '2026-11-17T00:57:03Z', se: '2026-11-17T01:12:03Z' });
    expect(verify(url, '/blob/acct/files/users/1/日本語 a.png')).toBe(true);
  });
  it('コンテナの SAS（一覧）と、ダウンロード名の上書き', async () => {
    const b = mk(fakeBlob());
    expect(verify(await b.sasUrl('files', undefined, { permissions: 'rl' }), '/blob/acct/files')).toBe(true);
    const url = await b.sasUrl('files', 'a.pdf', { permissions: 'r', contentDisposition: 'attachment; filename="r.pdf"', contentType: 'application/pdf' });
    expect(verify(url, '/blob/acct/files/a.pdf', { rscd: 'attachment; filename="r.pdf"', rsct: 'application/pdf' })).toBe(true);
  });
  it('不正な権限・期限・blob への l を拒否する', async () => {
    const b = mk(fakeBlob());
    await expect(b.sasUrl('files', 'a', { permissions: 'wr' })).rejects.toThrow(RangeError);
    await expect(b.sasUrl('files', 'a', { permissions: '' })).rejects.toThrow(RangeError);
    await expect(b.sasUrl('files', 'a', { permissions: 'rl' })).rejects.toThrow(RangeError);
    await expect(b.sasUrl('files', 'a', { permissions: 'r', expiresInSec: 8 * 86400 })).rejects.toThrow(RangeError);
    await expect(b.sasUrl('files', 'a', { permissions: 'r', expiresInSec: 0 })).rejects.toThrow(RangeError);
  });
});
