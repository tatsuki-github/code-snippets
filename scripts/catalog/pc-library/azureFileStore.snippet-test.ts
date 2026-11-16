import { describe, expect, it } from 'vitest';
import { BlobClient } from './azureBlobClient';
import { CosmosContainer } from './azureCosmosClient';
import { FileStore, safeFileName, type StoredFile } from './azureFileStore';

const KEY = Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');
/** 実物の署名・SAS 発行（BlobClient）はそのまま使い、通信だけをメモリ上の疑似にする。 */
function setup(o: { cosmosFails?: boolean; maxBytes?: number; allowedTypes?: string[] } = {}) {
  const blobs = new Map<string, { data: Uint8Array; type: string }>();
  const docs = new Map<string, StoredFile>();
  const blobFetch = (async (u: any, init: any) => {
    const url = new URL(String(u)); const name = decodeURIComponent(url.pathname.split('/').slice(2).join('/')); const m = String(init.method);
    if (m === 'PUT') { if (init.headers['if-none-match'] === '*' && blobs.has(name)) return new Response('', { status: 409 }); blobs.set(name, { data: new Uint8Array(init.body), type: init.headers['content-type'] }); return new Response(null, { status: 201 }); }
    const b = blobs.get(name); if (!b) return new Response(null, { status: 404 });
    if (m === 'DELETE') { blobs.delete(name); return new Response(null, { status: 202 }); }
    return new Response(m === 'HEAD' ? null : (b.data as BodyInit), { status: 200, headers: { 'content-length': String(b.data.length), 'content-type': b.type } });
  }) as any;
  const blob = new BlobClient({ connectionString: `AccountName=acct;AccountKey=${KEY}`, fetch: blobFetch, now: () => new Date('2026-11-17T00:00:00Z') });
  const files = {
    create: async (r: StoredFile) => { if (o.cosmosFails) throw new Error('cosmos down'); docs.set(r.id, { ...r, _etag: 'e' } as any); return r; },
    read: async (id: string, pk: string) => { const d = docs.get(id); return d && d.ownerId === pk ? d : undefined; },
    update: async (id: string, _pk: string, fn: (c: StoredFile) => StoredFile) => { const n = fn(docs.get(id)!); docs.set(id, n); return n; },
    delete: async (id: string) => docs.delete(id),
    query: async (_q: string, p: { value: unknown }[]) => [...docs.values()].filter((d) => d.ownerId === p[0]!.value && d.status === 'active').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
  } as unknown as CosmosContainer<StoredFile>;
  let n = 0;
  const store = new FileStore({ blob, blobContainer: 'files', files, now: () => new Date(2026, 10, 17, 0, 0, n++), newId: () => `id${n}`, maxBytes: o.maxBytes, allowedTypes: o.allowedTypes });
  return { store, blobs, docs };
}

describe('safeFileName', () => {
  it('パス区切り・制御文字・先頭のドットを除く', () => {
    expect(safeFileName('../../etc/passwd')).toBe('passwd');
    expect(safeFileName('C:\\dir\\レポート 1.pdf')).toBe('レポート 1.pdf');
    expect(safeFileName('..hidden"<>.txt')).toBe('hidden.txt');
    expect(() => safeFileName('///')).toThrow(RangeError);
    expect(safeFileName('a'.repeat(300))).toHaveLength(120);
  });
});

describe('サーバー経由', () => {
  it('Blob と Cosmos の両方に保存し、一覧・ダウンロード URL（持ち主だけ）・削除ができる', async () => {
    const { store, blobs, docs } = setup();
    const f = await store.upload('u1', '../請求書.pdf', new Uint8Array([1, 2, 3]), 'application/pdf');
    expect(f).toMatchObject({ ownerId: 'u1', fileName: '請求書.pdf', size: 3, status: 'active' });
    expect(blobs.has(f.blobName)).toBe(true);
    expect((await store.list('u1')).map((x) => x.id)).toEqual([f.id]);
    expect(await store.list('u2')).toEqual([]);
    const { url } = await store.downloadUrl('u1', f.id);
    const q = new URL(url).searchParams;
    expect(q.get('sp')).toBe('r'); expect(q.get('rscd')).toContain("filename*=UTF-8''%E8%AB%8B%E6%B1%82%E6%9B%B8.pdf");
    await expect(store.downloadUrl('u2', f.id)).rejects.toMatchObject({ status: 404 }); // 他人の id
    expect(await store.delete('u2', f.id)).toBe(false);
    expect(await store.delete('u1', f.id)).toBe(true);
    expect(blobs.size).toBe(0); expect(docs.size).toBe(0);
  });
  it('Cosmos の保存に失敗したら Blob を消して巻き戻す', async () => {
    const { store, blobs } = setup({ cosmosFails: true });
    await expect(store.upload('u1', 'a.txt', new Uint8Array([1]))).rejects.toThrow('cosmos down');
    expect(blobs.size).toBe(0);
  });
  it('サイズ上限・形式の許可リスト', async () => {
    const { store } = setup({ maxBytes: 4, allowedTypes: ['image/png'] });
    await expect(store.upload('u1', 'a.png', new Uint8Array(5), 'image/png')).rejects.toThrow(/大きすぎ/);
    await expect(store.upload('u1', 'a.exe', new Uint8Array(1), 'application/x-msdownload')).rejects.toThrow(/許可されていない/);
    await store.upload('u1', 'a.png', new Uint8Array(4), 'image/png');
  });
});

describe('ブラウザ直接アップロード', () => {
  it('pending → アップロード → 完了確認で active（実サイズ）', async () => {
    const { store, blobs, docs } = setup();
    const { id, uploadUrl, headers } = await store.issueUploadUrl('u1', 'photo.png', 'image/png', 10);
    expect(docs.get(id)!.status).toBe('pending');
    expect(new URL(uploadUrl).searchParams.get('sp')).toBe('cw');
    expect(headers['x-ms-blob-type']).toBe('BlockBlob');
    await expect(store.completeUpload('u1', id)).rejects.toMatchObject({ status: 409 }); // まだ
    expect(await store.list('u1')).toEqual([]); // pending は一覧に出ない
    await expect(store.downloadUrl('u1', id)).rejects.toMatchObject({ status: 404 });
    blobs.set(docs.get(id)!.blobName, { data: new Uint8Array(7), type: 'image/png' });
    expect(await store.completeUpload('u1', id)).toMatchObject({ status: 'active', size: 7 });
    expect(await store.list('u1')).toHaveLength(1);
  });
  it('実際のサイズが上限を超えていたら拒否して消す', async () => {
    const { store, blobs, docs } = setup({ maxBytes: 5 });
    const { id } = await store.issueUploadUrl('u1', 'big.bin', 'application/octet-stream', 1);
    blobs.set(docs.get(id)!.blobName, { data: new Uint8Array(9), type: 'application/octet-stream' });
    await expect(store.completeUpload('u1', id)).rejects.toThrow(/大きすぎ/);
    expect(blobs.size).toBe(0); expect(docs.size).toBe(0);
  });
  it('他人の id は完了できない', async () => {
    const { store } = setup();
    const { id } = await store.issueUploadUrl('u1', 'a.txt', 'text/plain');
    await expect(store.completeUpload('u2', id)).rejects.toMatchObject({ status: 404 });
  });
});
