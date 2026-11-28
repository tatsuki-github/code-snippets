import {
  DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, NoSuchKey, NotFound, PutObjectCommand, S3Client, S3ServiceException,
} from '@aws-sdk/client-s3';
import { describe, expect, it } from 'vitest';
import { S3ObjectExistsError, S3Storage, S3_PRESIGN_MAX_SECONDS, createS3Client } from './awsS3Storage';

// テスト用のダミー資格情報（署名付き URL をオフラインで作るためだけ。実在のキーではない）。
const client = () => new S3Client({ region: 'ap-northeast-1', credentials: { accessKeyId: 'AKIDTESTONLY', secretAccessKey: 'test-only-secret' } });
const meta = (s: number) => ({ $metadata: { httpStatusCode: s } });

/** client.send を差し替え、コマンドの型で振り分ける疑似 S3（メモリ上のバケット）。 */
function fakeS3() {
  const c = client();
  const objects = new Map<string, { body: Uint8Array; contentType?: string; metadata?: Record<string, string> }>();
  const calls: { input: Record<string, unknown> }[] = [];
  const listTokens: unknown[] = []; // ページネーターは同じ input を書き換えて使い回すので、呼ばれた時点の値を控える
  let seq = 0;
  (c as unknown as { send: (cmd: { input: Record<string, unknown> }) => Promise<unknown> }).send = async (cmd) => {
    calls.push(cmd);
    const key = cmd.input.Key as string;
    if (cmd instanceof PutObjectCommand) {
      if (cmd.input.IfNoneMatch === '*' && objects.has(key)) throw new S3ServiceException({ name: 'PreconditionFailed', $fault: 'client', message: 'At least one of the pre-conditions you specified did not hold', ...meta(412) });
      const b = cmd.input.Body;
      objects.set(key, { body: typeof b === 'string' ? new TextEncoder().encode(b) : (b as Uint8Array), contentType: cmd.input.ContentType, metadata: cmd.input.Metadata });
      return { ETag: `"e${++seq}"`, ...meta(200) };
    }
    if (cmd instanceof GetObjectCommand || cmd instanceof HeadObjectCommand) {
      const o = objects.get(key);
      if (!o) throw cmd instanceof GetObjectCommand ? new NoSuchKey({ message: 'The specified key does not exist.', ...meta(404) }) : new NotFound({ message: 'NotFound', ...meta(404) });
      const base = { ContentLength: o.body.byteLength, ContentType: o.contentType, Metadata: o.metadata, ETag: '"x"', ...meta(200) };
      return cmd instanceof GetObjectCommand ? { ...base, Body: { transformToByteArray: async () => o.body } } : base;
    }
    if (cmd instanceof ListObjectsV2Command) {
      listTokens.push(cmd.input.ContinuationToken);
      const all = [...objects.keys()].filter((k) => k.startsWith((cmd.input.Prefix as string) ?? '')).sort();
      const start = Number(cmd.input.ContinuationToken ?? 0), size = (cmd.input.MaxKeys as number) ?? 1000;
      const page = all.slice(start, start + size);
      return { Contents: page.map((Key) => ({ Key, Size: objects.get(Key)!.body.byteLength })), NextContinuationToken: start + size < all.length ? String(start + size) : undefined, ...meta(200) };
    }
    if (cmd instanceof DeleteObjectCommand) { objects.delete(key); return meta(204); }
    throw new Error('想定外のコマンド');
  };
  return { s: new S3Storage(c, 'bkt'), objects, calls, listTokens };
}

describe('put / get / head / delete', () => {
  it('Content-Type を付けて書き、Buffer で読む', async () => {
    const { s, calls } = fakeS3();
    await s.put('a.json', '{"x":1}', { contentType: 'application/json', metadata: { owner: 'u1' } });
    expect(calls[0]!.input).toMatchObject({ Bucket: 'bkt', Key: 'a.json', ContentType: 'application/json' });
    expect(calls[0]!.input.IfNoneMatch).toBeUndefined();
    const got = await s.get('a.json');
    expect(Buffer.isBuffer(got!.body)).toBe(true);
    expect(got!.body.toString('utf8')).toBe('{"x":1}');
    expect(got!.metadata).toEqual({ owner: 'u1' });
    expect(await s.put('b.bin', new Uint8Array([1]))).toEqual({ etag: '"e2"', versionId: undefined });
    expect(calls[2]!.input.ContentType).toBe('application/octet-stream');
  });
  it('overwrite: false は IfNoneMatch "*" を付け、412 を S3ObjectExistsError にする', async () => {
    const { s, calls } = fakeS3();
    await s.put('k', 'v1', { overwrite: false });
    expect(calls[0]!.input.IfNoneMatch).toBe('*');
    await expect(s.put('k', 'v2', { overwrite: false })).rejects.toBeInstanceOf(S3ObjectExistsError);
    expect((await s.get('k'))!.body.toString()).toBe('v1');
  });
  it('無いキーは get / head とも undefined、他のエラーはそのまま投げる', async () => {
    const { s } = fakeS3();
    expect(await s.get('none')).toBeUndefined();
    expect(await s.head('none')).toBeUndefined();
    expect(await s.exists('none')).toBe(false);
    await s.put('k', 'abc');
    expect(await s.head('k')).toMatchObject({ key: 'k', size: 3 });
    await s.delete('k');
    expect(await s.exists('k')).toBe(false);
    const c = client();
    (c as unknown as { send: () => Promise<never> }).send = async () => { throw new S3ServiceException({ name: 'AccessDenied', $fault: 'client', message: 'Access Denied', ...meta(403) }); };
    await expect(new S3Storage(c, 'bkt').head('k')).rejects.toThrow(/Access Denied/);
  });
  it('不正なキーは送信前に拒否する', async () => {
    const { s, calls } = fakeS3();
    await expect(s.put('', 'x')).rejects.toThrow(RangeError);
    await expect(s.get('/abs')).rejects.toThrow(RangeError);
    expect(calls).toHaveLength(0);
  });
});

describe('list（paginateListObjectsV2）', () => {
  it('継続トークンを辿って prefix 配下を全件返す', async () => {
    const { s, listTokens } = fakeS3();
    for (let i = 0; i < 5; i++) await s.put(`logs/${i}.txt`, 'x');
    await s.put('other.txt', 'x');
    const keys: string[] = [];
    for await (const o of s.list('logs/', { pageSize: 2 })) keys.push(o.key);
    expect(keys).toEqual(['logs/0.txt', 'logs/1.txt', 'logs/2.txt', 'logs/3.txt', 'logs/4.txt']);
    expect(listTokens).toEqual([undefined, '2', '4']);
  });
});

describe('署名付き URL（getSignedUrl・本物の署名）', () => {
  it('GET は有効期限と保存名を含む', async () => {
    const url = new URL(await new S3Storage(client(), 'bkt').presignGet('dir/レポート.pdf', 600, { downloadName: '報告書.pdf' }));
    expect(url.hostname).toBe('bkt.s3.ap-northeast-1.amazonaws.com');
    expect(decodeURIComponent(url.pathname)).toBe('/dir/レポート.pdf');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('600');
    expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
    expect(url.searchParams.get('response-content-disposition')).toBe(`attachment; filename*=UTF-8''${encodeURIComponent('報告書.pdf')}`);
  });
  it('PUT は Content-Type を署名に含める', async () => {
    const url = new URL(await new S3Storage(client(), 'bkt').presignPut('up/a.png', 'image/png', 300));
    expect(url.searchParams.get('X-Amz-SignedHeaders')!.split(';')).toContain('content-type');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
  });
  it('有効期限は 1 秒〜7 日', () => {
    const s = new S3Storage(client(), 'bkt');
    expect(() => s.presignGet('k', S3_PRESIGN_MAX_SECONDS + 1)).toThrow(RangeError);
    expect(() => s.presignPut('k', 'text/plain', 0)).toThrow(RangeError);
  });
});

describe('createS3Client', () => {
  it('リージョンが無ければ失敗する', () => {
    const saved = process.env.AWS_REGION;
    delete process.env.AWS_REGION;
    try { expect(() => createS3Client()).toThrow(/AWS_REGION/); } finally { if (saved !== undefined) process.env.AWS_REGION = saved; }
    expect(createS3Client('us-west-2')).toBeInstanceOf(S3Client);
  });
});
