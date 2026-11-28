import { Readable } from 'node:stream';
import type { BlobServiceClient } from '@azure/storage-blob';
import { describe, expect, it } from 'vitest';
import { AzureBlobStore, BlobAlreadyExistsError, BlobTooLargeError, createBlobServiceClient } from './azureBlobStorage';

type Stored = { data: Buffer; contentType?: string; etag: string };
const restError = (statusCode: number, code?: string) => Object.assign(new Error(`${statusCode} ${code}`), { statusCode, code });

/** BlobServiceClient と同じ形の偽物（メモリ上）。SAS 生成（generateBlobSASQueryParameters）は本物を使う。 */
function fakeService(o: { changeDuringDownload?: number } = {}) {
  const blobs = new Map<string, Stored>();
  let seq = 0, changes = o.changeDuringDownload ?? 0;
  const log: { op: string; args?: unknown }[] = [];
  const url = (n: string) => `https://acct.blob.core.windows.net/docs/${encodeURIComponent(n)}`;
  const blob = (name: string) => ({
    url: url(name),
    uploadData: async (data: Buffer, opts: { blobHTTPHeaders: { blobContentType?: string }; conditions?: { ifNoneMatch?: string } }) => {
      log.push({ op: 'uploadData', args: opts });
      if (opts.conditions?.ifNoneMatch === '*' && blobs.has(name)) throw restError(409, 'BlobAlreadyExists');
      const etag = `"0x${++seq}"`; blobs.set(name, { data, contentType: opts.blobHTTPHeaders.blobContentType, etag }); return { etag };
    },
    uploadStream: async (stream: Readable, bufferSize: number, maxConcurrency: number, opts: { blobHTTPHeaders: { blobContentType?: string }; conditions?: { ifNoneMatch?: string } }) => {
      log.push({ op: 'uploadStream', args: { bufferSize, maxConcurrency } });
      const chunks: Buffer[] = []; for await (const c of stream) chunks.push(Buffer.from(c));
      if (opts.conditions?.ifNoneMatch === '*' && blobs.has(name)) throw restError(412, 'ConditionNotMet');
      const etag = `"0x${++seq}"`; blobs.set(name, { data: Buffer.concat(chunks), contentType: opts.blobHTTPHeaders.blobContentType, etag }); return { etag };
    },
    getProperties: async () => {
      const b = blobs.get(name); if (!b) throw restError(404);
      return { contentLength: b.data.length, contentType: b.contentType, etag: b.etag };
    },
    downloadToBuffer: async (_off: number, _count: undefined, opts: { conditions: { ifMatch?: string } }) => {
      const b = blobs.get(name); if (!b) throw restError(404, 'BlobNotFound');
      if (changes > 0) { changes--; b.etag = `"0x${++seq}"`; }
      if (opts.conditions.ifMatch !== b.etag) throw restError(412, 'ConditionNotMet');
      return b.data;
    },
    exists: async () => blobs.has(name),
    deleteIfExists: async (opts: unknown) => { log.push({ op: 'delete', args: opts }); return { succeeded: blobs.delete(name) }; },
  });
  const container = {
    getBlockBlobClient: blob,
    getBlobClient: blob,
    listBlobsFlat: ({ prefix }: { prefix: string }) => ({
      byPage: ({ continuationToken, maxPageSize }: { continuationToken?: string; maxPageSize: number }) => {
        const names = [...blobs.keys()].filter((n) => n.startsWith(prefix)).sort();
        const start = Number(continuationToken ?? 0);
        const page = names.slice(start, start + maxPageSize);
        const next = start + maxPageSize < names.length ? String(start + maxPageSize) : '';
        return { next: async () => ({ done: false, value: { segment: { blobItems: page.map((n) => ({ name: n, properties: { contentLength: blobs.get(n)!.data.length, contentType: blobs.get(n)!.contentType, lastModified: new Date(0), etag: blobs.get(n)!.etag } })) }, continuationToken: next } }) };
      },
    }),
  };
  const service = {
    accountName: 'acct',
    getContainerClient: (n: string) => { expect(n).toBe('docs'); return container; },
    getUserDelegationKey: async (startsOn: Date, expiresOn: Date) => {
      log.push({ op: 'udk', args: { startsOn, expiresOn } });
      return { signedObjectId: 'oid-1', signedTenantId: 'tid-1', signedStartsOn: startsOn, signedExpiresOn: expiresOn, signedService: 'b', signedVersion: '2025-11-05', value: Buffer.from('k'.repeat(32)).toString('base64') };
    },
  };
  return { service: service as unknown as BlobServiceClient, blobs, log };
}

const NOW = new Date('2026-11-28T00:00:00Z');
const storeOf = (f = fakeService(), o = {}) => ({ ...f, store: new AzureBlobStore(f.service, 'docs', { now: () => NOW, ...o }) });

describe('AzureBlobStore', () => {
  it('upload: 既定は上書き禁止（If-None-Match: *）、overwrite で上書き', async () => {
    const { store, log } = storeOf();
    await store.upload('a/report.json', '{"x":1}', { contentType: 'application/json' });
    expect(log[0]!.args).toMatchObject({ blobHTTPHeaders: { blobContentType: 'application/json' }, conditions: { ifNoneMatch: '*' } });
    await expect(store.upload('a/report.json', 'again')).rejects.toBeInstanceOf(BlobAlreadyExistsError);
    await store.upload('a/report.json', 'again', { overwrite: true });
    expect((await store.download('a/report.json'))!.data.toString()).toBe('again');
  });

  it('uploadStream: stream を送り、確定時の 412 も上書き禁止として扱う', async () => {
    const { store } = storeOf();
    await store.uploadStream('big.bin', Readable.from([Buffer.from('ab'), Buffer.from('cd')]), { contentType: 'application/octet-stream' });
    expect((await store.download('big.bin'))!.data.toString()).toBe('abcd');
    await expect(store.uploadStream('big.bin', Readable.from([Buffer.from('x')]))).rejects.toBeInstanceOf(BlobAlreadyExistsError);
  });

  it('download: 404 は undefined、途中の更新（412）は読み直す、サイズ上限', async () => {
    const f = storeOf(fakeService({ changeDuringDownload: 1 }), { maxDownloadBytes: 10 });
    expect(await f.store.download('none')).toBeUndefined();
    await f.store.upload('x.txt', 'hello', { contentType: 'text/plain' });
    expect(await f.store.download('x.txt')).toMatchObject({ contentType: 'text/plain' });
    await f.store.upload('huge.txt', 'x'.repeat(11));
    await expect(f.store.download('huge.txt')).rejects.toBeInstanceOf(BlobTooLargeError);
  });

  it('exists / delete は冪等', async () => {
    const { store, log } = storeOf();
    await store.upload('d.txt', 'x');
    expect(await store.exists('d.txt')).toBe(true);
    expect(await store.delete('d.txt')).toBe(true);
    expect(await store.delete('d.txt')).toBe(false);
    expect(log.find((l) => l.op === 'delete')!.args).toEqual({ deleteSnapshots: 'include' });
  });

  it('listPage: 接頭辞と継続トークンでページングする', async () => {
    const { store } = storeOf();
    for (const n of ['in/1', 'in/2', 'in/3', 'out/1']) await store.upload(n, n);
    const p1 = await store.listPage('in/', { pageSize: 2 });
    expect(p1.items.map((b) => b.name)).toEqual(['in/1', 'in/2']);
    expect(p1.continuationToken).toBe('2');
    const p2 = await store.listPage('in/', { pageSize: 2, continuationToken: p1.continuationToken });
    expect(p2.items.map((b) => b.name)).toEqual(['in/3']);
    expect(p2.continuationToken).toBeUndefined();
  });

  it('Blob 名の検査', async () => {
    const { store } = storeOf();
    for (const bad of ['', '/abs', 'dir/', 'a\u0000b', 'x'.repeat(1025)]) await expect(store.upload(bad, 'x')).rejects.toThrow(RangeError);
  });
});

describe('ユーザー委任 SAS', () => {
  it('読み取り SAS: https のみ・開始は 5 分前・権限 r・委任キーの ID が入る', async () => {
    const { store, log } = storeOf();
    const { url, expiresOn } = await store.createSasUrl('a b/レポート.pdf', { access: 'read', downloadFileName: '月次レポート.pdf' });
    const u = new URL(url);
    expect(u.origin + u.pathname).toBe('https://acct.blob.core.windows.net/docs/a%20b%2F%E3%83%AC%E3%83%9D%E3%83%BC%E3%83%88.pdf');
    const q = u.searchParams;
    expect(q.get('sp')).toBe('r');
    expect(q.get('sr')).toBe('b');
    expect(q.get('spr')).toBe('https');
    expect(q.get('st')).toBe('2026-11-27T23:55:00Z');
    expect(q.get('se')).toBe('2026-11-28T00:15:00Z');
    expect(expiresOn.toISOString()).toBe('2026-11-28T00:15:00.000Z');
    expect(q.get('skoid')).toBe('oid-1');
    expect(q.get('sig')).toMatch(/^[A-Za-z0-9+/=]{40,}$/);
    expect(q.get('rscd')).toContain("filename*=UTF-8''");
    expect(log.filter((l) => l.op === 'udk')).toHaveLength(1);
  });

  it('書き込み SAS は cw。委任キーはキャッシュし、期限の上限を検査する', async () => {
    const { store, log } = storeOf(fakeService(), { maxSasMinutes: 60 });
    const w = new URL((await store.createSasUrl('up.bin', { access: 'write' })).url);
    expect(w.searchParams.get('sp')).toBe('cw');
    await store.createSasUrl('up2.bin', { access: 'read', expiresInMinutes: 60 });
    expect(log.filter((l) => l.op === 'udk')).toHaveLength(1);
    await expect(store.createSasUrl('x', { access: 'read', expiresInMinutes: 61 })).rejects.toThrow(RangeError);
    await expect(store.createSasUrl('x', { access: 'read', expiresInMinutes: 0 })).rejects.toThrow(RangeError);
  });

  it('createBlobServiceClient: アカウント名を検査する', () => {
    const cred = { getToken: async () => ({ token: 't', expiresOnTimestamp: 0 }) };
    expect(() => createBlobServiceClient('Bad_Name', cred)).toThrow(/アカウント名/);
    expect(createBlobServiceClient('myacct01', cred).url).toBe('https://myacct01.blob.core.windows.net/');
  });
});
