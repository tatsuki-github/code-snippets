import { describe, expect, it } from 'vitest';
import type { GetFilesOptions, GetSignedUrlConfig, SaveOptions } from '@google-cloud/storage';
import {
  createSignedUrl, deleteObject, downloadObject, GcsError, GcsPreconditionError, gcsStatusOf, iterateObjects, listObjects,
  MAX_V4_EXPIRES_SECONDS, objectExists, uploadObject, type GcsBucketLike, type GcsDeleteOptions, type GcsFileLike,
} from './gcpCloudStorage';

const httpError = (code: number) => Object.assign(new Error(`HTTP ${code}`), { code, status: code });

/** メモリ上の疑似バケット。ifGenerationMatch・ページング・署名の設定を記録する。 */
function fakeBucket() {
  const objects = new Map<string, { data: Buffer; generation: number; contentType?: string }>();
  const calls = { save: [] as SaveOptions[], getFiles: [] as GetFilesOptions[], signed: [] as GetSignedUrlConfig[], del: [] as GcsDeleteOptions[] };
  let gen = 1000;
  const file = (name: string): GcsFileLike => {
    const f: GcsFileLike = {
      name,
      metadata: {},
      async save(data, options = {}) {
        calls.save.push(options);
        const want = options.preconditionOpts?.ifGenerationMatch;
        const cur = objects.get(name);
        if (want !== undefined && Number(want) !== (cur?.generation ?? 0)) throw httpError(412);
        const o = { data: Buffer.from(data), generation: ++gen, contentType: options.contentType };
        objects.set(name, o);
        f.metadata = { generation: String(o.generation), contentType: o.contentType, size: String(o.data.length) };
      },
      async download() { const o = objects.get(name); if (!o) throw httpError(404); return [o.data]; },
      async exists() { return [objects.has(name)]; },
      async delete(options = {}) {
        calls.del.push(options);
        const o = objects.get(name);
        if (!o) { if (options.ignoreNotFound) return [{}]; throw httpError(404); }
        if (options.ifGenerationMatch !== undefined && Number(options.ifGenerationMatch) !== o.generation) throw httpError(412);
        objects.delete(name); return [{}];
      },
      async getSignedUrl(cfg) { calls.signed.push(cfg); return [`https://storage.googleapis.com/b/${encodeURIComponent(name)}?X-Goog-Signature=x`]; },
    };
    return f;
  };
  const bucket: GcsBucketLike = {
    name: 'b',
    file,
    async getFiles(q) {
      calls.getFiles.push(q);
      const names = [...objects.keys()].filter((n) => n.startsWith(q.prefix ?? '')).sort();
      const start = q.pageToken ? Number(q.pageToken) : 0, size = q.maxResults ?? 1000;
      const page = names.slice(start, start + size).map((n) => {
        const o = objects.get(n)!; const f = file(n);
        f.metadata = { generation: o.generation, size: String(o.data.length), contentType: o.contentType, updated: '2026-11-28T00:00:00Z' };
        return f;
      });
      return [page, start + size < names.length ? { ...q, pageToken: String(start + size) } : null, {}];
    },
  };
  return { bucket, objects, calls };
}

describe('アップロード', () => {
  it('既定は ifGenerationMatch: 0 で上書き禁止。2 回目は GcsPreconditionError', async () => {
    const s = fakeBucket();
    const r = await uploadObject(s.bucket, 'a/1.json', '{"x":1}', { contentType: 'application/json' });
    expect(r.generation).toBe('1001');
    expect(s.calls.save[0]).toMatchObject({ contentType: 'application/json', preconditionOpts: { ifGenerationMatch: 0 } });
    await expect(uploadObject(s.bucket, 'a/1.json', '{}', { contentType: 'application/json' })).rejects.toBeInstanceOf(GcsPreconditionError);
  });
  it('overwrite: true なら前提条件なし。ifGenerationMatch で楽観ロック', async () => {
    const s = fakeBucket();
    const { generation } = await uploadObject(s.bucket, 'k', 'v1', { contentType: 'text/plain' });
    await uploadObject(s.bucket, 'k', 'v2', { contentType: 'text/plain', overwrite: true });
    expect(s.calls.save[1]!.preconditionOpts).toBeUndefined();
    await expect(uploadObject(s.bucket, 'k', 'v3', { contentType: 'text/plain', ifGenerationMatch: generation! })).rejects.toMatchObject({ status: 412 });
    expect(s.objects.get('k')!.data.toString()).toBe('v2');
  });
  it('412 以外の失敗は GcsError（status 付き）。不正な名前は RangeError', async () => {
    const s = fakeBucket();
    s.bucket.file = () => ({ ...fakeBucket().bucket.file('x'), save: async () => { throw httpError(403); } });
    await expect(uploadObject(s.bucket, 'x', 'v', { contentType: 'text/plain' })).rejects.toMatchObject({ name: 'GcsError', status: 403 });
    await expect(uploadObject(fakeBucket().bucket, '', 'v', { contentType: 'text/plain' })).rejects.toBeInstanceOf(RangeError);
    await expect(uploadObject(fakeBucket().bucket, 'a\nb', 'v', { contentType: 'text/plain' })).rejects.toBeInstanceOf(RangeError);
  });
});

describe('ダウンロード・存在確認・削除', () => {
  it('404 は undefined、exists は boolean', async () => {
    const s = fakeBucket();
    expect(await downloadObject(s.bucket, 'none')).toBeUndefined();
    expect(await objectExists(s.bucket, 'none')).toBe(false);
    await uploadObject(s.bucket, 'f', Buffer.from([1, 2, 3]), { contentType: 'application/octet-stream' });
    expect([...(await downloadObject(s.bucket, 'f'))!]).toEqual([1, 2, 3]);
    expect(await objectExists(s.bucket, 'f')).toBe(true);
  });
  it('削除は ignoreNotFound で冪等。世代違いは GcsPreconditionError', async () => {
    const s = fakeBucket();
    await deleteObject(s.bucket, 'none');
    expect(s.calls.del[0]).toEqual({ ignoreNotFound: true });
    await uploadObject(s.bucket, 'f', 'x', { contentType: 'text/plain' });
    await expect(deleteObject(s.bucket, 'f', { ifGenerationMatch: 1 })).rejects.toBeInstanceOf(GcsPreconditionError);
    await deleteObject(s.bucket, 'f', { ifGenerationMatch: s.objects.get('f')!.generation });
    expect(s.objects.has('f')).toBe(false);
  });
});

describe('一覧', () => {
  it('autoPaginate: false と pageToken で 1 ページずつ、iterateObjects で全件', async () => {
    const s = fakeBucket();
    for (const n of ['r/1', 'r/2', 'r/3', 'r/4', 'r/5', 'x/1']) await uploadObject(s.bucket, n, n, { contentType: 'text/plain' });
    const p1 = await listObjects(s.bucket, { prefix: 'r/', pageSize: 2 });
    expect(s.calls.getFiles[0]).toMatchObject({ prefix: 'r/', maxResults: 2, autoPaginate: false });
    expect(p1.items.map((i) => i.name)).toEqual(['r/1', 'r/2']);
    expect(p1.items[0]).toMatchObject({ size: 3, contentType: 'text/plain', generation: expect.any(String) });
    const p2 = await listObjects(s.bucket, { prefix: 'r/', pageSize: 2, pageToken: p1.nextPageToken });
    expect(p2.items.map((i) => i.name)).toEqual(['r/3', 'r/4']);
    const all: string[] = [];
    for await (const o of iterateObjects(s.bucket, 'r/', { pageSize: 2 })) all.push(o.name);
    expect(all).toEqual(['r/1', 'r/2', 'r/3', 'r/4', 'r/5']);
    const capped: string[] = [];
    for await (const o of iterateObjects(s.bucket, 'r/', { pageSize: 2, maxItems: 3 })) capped.push(o.name);
    expect(capped).toHaveLength(3);
    await expect(listObjects(s.bucket, { pageSize: 0 })).rejects.toBeInstanceOf(RangeError);
  });
});

describe('署名付き URL', () => {
  it('V4・有効期限・write の Content-Type を渡す。7 日を超えると RangeError', async () => {
    const s = fakeBucket(); const now = Date.UTC(2026, 10, 28);
    const r = await createSignedUrl(s.bucket, 'u/a.png', { action: 'write', contentType: 'image/png', expiresInSeconds: 600, now: () => now });
    expect(r.expiresAt.toISOString()).toBe('2026-11-28T00:10:00.000Z');
    expect(s.calls.signed[0]).toEqual({ version: 'v4', action: 'write', expires: r.expiresAt, contentType: 'image/png' });
    await createSignedUrl(s.bucket, 'u/a.png', { action: 'read', downloadFileName: 'a.png', now: () => now });
    expect(s.calls.signed[1]).toMatchObject({ action: 'read', promptSaveAs: 'a.png' });
    expect(s.calls.signed[1]!.contentType).toBeUndefined();
    await expect(createSignedUrl(s.bucket, 'x', { action: 'read', expiresInSeconds: MAX_V4_EXPIRES_SECONDS + 1 })).rejects.toBeInstanceOf(RangeError);
    await expect(createSignedUrl(s.bucket, 'x', { action: 'read', expiresInSeconds: MAX_V4_EXPIRES_SECONDS })).resolves.toBeTruthy();
  });
});

describe('gcsStatusOf', () => {
  it('code / status のどちらからでも読む', () => {
    expect(gcsStatusOf({ code: 404 })).toBe(404);
    expect(gcsStatusOf({ status: 412 })).toBe(412);
    expect(gcsStatusOf({ code: 'ECONNRESET' })).toBeUndefined();
    expect(gcsStatusOf(null)).toBeUndefined();
    expect(new GcsError('x', 500).status).toBe(500);
  });
});
