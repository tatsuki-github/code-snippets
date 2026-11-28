import { describe, expect, it } from 'vitest';
import {
  accessSecretBytes, crc32c, createSecretCache, SecretAccessError, SecretCache, SecretIntegrityError, SecretNotFoundError, SecretVersionUnavailableError,
  secretVersionName, type AccessSecretVersionResult, type SecretAccessorLike,
} from './gcpSecretManager';

const grpcError = (code: number) => Object.assign(new Error(`${code} gRPC error`), { code });

/** 版ごとの値を持つ偽の SecretManagerServiceClient。呼び出し回数を数える。 */
function fakeClient(values: Record<string, string>, o: { corrupt?: boolean; crcAs?: 'number' | 'string' | 'long' | 'none'; delayMs?: number } = {}) {
  const calls: string[] = [];
  const client: SecretAccessorLike = {
    async accessSecretVersion({ name }) {
      calls.push(name);
      if (o.delayMs) await new Promise((r) => setTimeout(r, o.delayMs));
      if (name.includes('/secrets/disabled/')) throw grpcError(9);
      if (name.includes('/secrets/denied/')) throw grpcError(7);
      const latest = name.endsWith('/latest');
      const key = latest ? Object.keys(values).filter((k) => k.startsWith(name.replace(/latest$/, ''))).sort().at(-1) : name;
      const v = key ? values[key] : undefined;
      if (v === undefined) throw grpcError(5);
      const data = Buffer.from(v);
      const crc = (crc32c(data) ^ (o.corrupt ? 1 : 0)) >>> 0;
      const dataCrc32c = o.crcAs === 'none' ? undefined : o.crcAs === 'string' ? String(crc) : o.crcAs === 'long' ? { toString: () => String(crc) } : crc;
      const res: AccessSecretVersionResult = { name: key, payload: { data, dataCrc32c } };
      return [res, undefined, {}];
    },
  };
  return { client, calls };
}
const P = 'projects/p/secrets';

describe('CRC32C', () => {
  it('既知の値と一致する（"123456789" → 0xE3069283、空 → 0）', () => {
    expect(crc32c(Buffer.from('123456789'))).toBe(0xe3069283);
    expect(crc32c(new Uint8Array())).toBe(0);
    expect(crc32c(new Uint8Array(32))).toBe(0x8a9136aa);
  });
});

describe('secretVersionName', () => {
  it('latest・版番号・完全な名前。不正な値は RangeError', () => {
    expect(secretVersionName('p', 'api-key')).toBe(`${P}/api-key/versions/latest`);
    expect(secretVersionName('p', 'api-key', '12')).toBe(`${P}/api-key/versions/12`);
    expect(secretVersionName('ignored', `projects/q/secrets/s/versions/3`)).toBe('projects/q/secrets/s/versions/3');
    expect(() => secretVersionName('p', 'a/b')).toThrow(RangeError);
    expect(() => secretVersionName('p', 's', '0')).toThrow(RangeError);
    expect(() => secretVersionName('', 's')).toThrow(RangeError);
  });
});

describe('accessSecretBytes', () => {
  it('CRC32C を number / string / Long のどれで受けても検証し、なければ検証しない', async () => {
    for (const crcAs of ['number', 'string', 'long', 'none'] as const) {
      const { client } = fakeClient({ [`${P}/k/versions/1`]: 'v1' }, { crcAs });
      const r = await accessSecretBytes(client, `${P}/k/versions/1`);
      expect(Buffer.from(r.data).toString()).toBe('v1');
    }
  });
  it('破損は SecretIntegrityError（値はメッセージに含めない）', async () => {
    const { client } = fakeClient({ [`${P}/k/versions/1`]: 'top-secret' }, { corrupt: true });
    const e = await accessSecretBytes(client, `${P}/k/versions/1`).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(SecretIntegrityError);
    expect((e as Error).message).not.toContain('top-secret');
  });
  it('NOT_FOUND / FAILED_PRECONDITION / PERMISSION_DENIED を分けて投げる', async () => {
    const { client } = fakeClient({});
    await expect(accessSecretBytes(client, `${P}/none/versions/latest`)).rejects.toBeInstanceOf(SecretNotFoundError);
    await expect(accessSecretBytes(client, `${P}/disabled/versions/1`)).rejects.toBeInstanceOf(SecretVersionUnavailableError);
    await expect(accessSecretBytes(client, `${P}/denied/versions/1`)).rejects.toMatchObject({ name: 'SecretAccessError', code: 7, message: expect.stringMatching(/secretAccessor/) });
  });
});

describe('SecretCache', () => {
  it('TTL の間は再取得せず、期限が切れたら latest の新しい版を読む', async () => {
    const values: Record<string, string> = { [`${P}/k/versions/1`]: 'v1' };
    const { client, calls } = fakeClient(values);
    let now = 0; const cache = new SecretCache(client, { projectId: 'p', ttlMs: 1000, now: () => now });
    expect(await cache.getString('k')).toBe('v1');
    values[`${P}/k/versions/2`] = 'v2';
    now = 999; expect(await cache.getString('k')).toBe('v1');
    now = 1000; expect(await cache.getWithVersion('k')).toMatchObject({ versionName: `${P}/k/versions/2` });
    expect(calls).toHaveLength(2);
    expect(await cache.getString('k', '1')).toBe('v1'); // 版指定は別のキー
    cache.invalidate('k'); expect(await cache.getString('k')).toBe('v2');
    expect(calls).toHaveLength(4);
  });
  it('同時の取得は 1 回にまとめ、失敗はキャッシュしない', async () => {
    const values: Record<string, string> = {};
    const { client, calls } = fakeClient(values, { delayMs: 5 });
    const cache = new SecretCache(client, { projectId: 'p' });
    await expect(Promise.all([cache.getString('k'), cache.getString('k')])).rejects.toBeInstanceOf(SecretNotFoundError);
    expect(calls).toHaveLength(1);
    values[`${P}/k/versions/1`] = 'ok';
    expect(await cache.getString('k')).toBe('ok');
    expect(calls).toHaveLength(2);
  });
  it('getJson は JSON を解析し、不正なら値を含まないエラー', async () => {
    const { client } = fakeClient({ [`${P}/j/versions/1`]: '{"host":"db"}', [`${P}/bad/versions/1`]: 'pw=123' });
    const cache = new SecretCache(client, { projectId: 'p' });
    expect(await cache.getJson<{ host: string }>('j')).toEqual({ host: 'db' });
    const e = await cache.getJson('bad').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(SecretAccessError);
    expect((e as Error).message).not.toContain('123');
    expect(() => new SecretCache(client, { projectId: 'p', ttlMs: -1 })).toThrow(RangeError);
  });
});

describe('createSecretCache', () => {
  it('projectId を引数 → 環境変数 → クライアントの getProjectId の順に決める', async () => {
    const { client, calls } = fakeClient({ [`${P}/k/versions/1`]: 'v', ['projects/adc/secrets/k/versions/1']: 'adc' });
    const saved = process.env.GOOGLE_CLOUD_PROJECT;
    try {
      delete process.env.GOOGLE_CLOUD_PROJECT;
      const c1 = await createSecretCache({ client: { ...client, getProjectId: async () => 'adc' } });
      expect(await c1.getString('k')).toBe('adc');
      process.env.GOOGLE_CLOUD_PROJECT = 'p';
      const c2 = await createSecretCache({ client: { ...client, getProjectId: async () => 'adc' } });
      expect(await c2.getString('k')).toBe('v');
      const c3 = await createSecretCache({ projectId: 'adc', client: { ...client, getProjectId: async () => 'x' } });
      expect(await c3.getString('k', '1')).toBe('adc');
      expect(calls.at(-1)).toBe('projects/adc/secrets/k/versions/1');
    } finally {
      if (saved === undefined) delete process.env.GOOGLE_CLOUD_PROJECT; else process.env.GOOGLE_CLOUD_PROJECT = saved;
    }
  });
});
