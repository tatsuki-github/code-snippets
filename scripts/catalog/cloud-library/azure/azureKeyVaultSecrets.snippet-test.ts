import { describe, expect, it } from 'vitest';
import { KeyVaultSecretCache, SecretNotFoundError, SecretUnavailableError, createSecretClient, type SecretReader } from './azureKeyVaultSecrets';

type Props = { enabled?: boolean; expiresOn?: Date; notBefore?: Date };
const restError = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });

function fakeVault(secrets: Record<string, { value?: string; props?: Props } | Error>) {
  const calls: { name: string; version?: string }[] = [];
  const reader = {
    getSecret: async (name: string, o?: { version?: string }) => {
      calls.push({ name, version: o?.version });
      await new Promise((r) => setTimeout(r, 5));
      const s = secrets[name];
      if (!s) throw restError(404, 'SecretNotFound');
      if (s instanceof Error) throw s;
      return { name, value: s.value, properties: { name, vaultUrl: 'https://kv.vault.azure.net', version: o?.version ?? 'v1', ...s.props } };
    },
  };
  return { reader: reader as unknown as SecretReader, calls, secrets };
}

describe('KeyVaultSecretCache', () => {
  it('TTL の間はキャッシュし、過ぎたら読み直す', async () => {
    let t = 0;
    const v = fakeVault({ 'db-password': { value: 'p1' } });
    const cache = new KeyVaultSecretCache(v.reader, { ttlMs: 1000, now: () => t });
    expect(await cache.get('db-password')).toBe('p1');
    t = 999;
    expect(await cache.get('db-password')).toBe('p1');
    expect(v.calls).toHaveLength(1);
    v.secrets['db-password'] = { value: 'p2' };
    t = 1000;
    expect(await cache.get('db-password')).toBe('p2');
    expect(v.calls).toHaveLength(2);
  });

  it('同時取得は 1 回の要求にまとめる', async () => {
    const v = fakeVault({ a: { value: 'A' }, b: { value: 'B' } });
    const cache = new KeyVaultSecretCache(v.reader);
    const r = await Promise.all([cache.get('a'), cache.get('a'), cache.get('a'), cache.get('b')]);
    expect(r).toEqual(['A', 'A', 'A', 'B']);
    expect(v.calls.map((c) => c.name).sort()).toEqual(['a', 'b']);
    expect(await cache.getMany(['a', 'b'] as const)).toEqual({ a: 'A', b: 'B' });
  });

  it('見つからない・無効・期限切れ・まだ有効でない・権限なしを区別する', async () => {
    const now = Date.parse('2026-11-28T00:00:00Z');
    const v = fakeVault({
      off: { value: 'x', props: { enabled: false } },
      old: { value: 'x', props: { expiresOn: new Date(now - 1) } },
      future: { value: 'x', props: { notBefore: new Date(now + 60_000) } },
      empty: { value: '' },
      locked: restError(403, 'Operation get is not allowed on a disabled secret.'),
      denied: restError(403, 'Caller is not authorized to perform action on resource.'),
      boom: restError(500, 'server error'),
    });
    const cache = new KeyVaultSecretCache(v.reader, { now: () => now });
    await expect(cache.get('missing')).rejects.toBeInstanceOf(SecretNotFoundError);
    await expect(cache.get('off')).rejects.toMatchObject({ reason: 'disabled' });
    await expect(cache.get('old')).rejects.toMatchObject({ reason: 'expired' });
    await expect(cache.get('future')).rejects.toMatchObject({ reason: 'not-yet-valid' });
    await expect(cache.get('empty')).rejects.toMatchObject({ reason: 'empty' });
    await expect(cache.get('locked')).rejects.toMatchObject({ reason: 'disabled' });
    await expect(cache.get('denied')).rejects.toBeInstanceOf(SecretUnavailableError);
    await expect(cache.get('denied')).rejects.toMatchObject({ reason: 'forbidden' });
    await expect(cache.get('boom')).rejects.toThrow('server error');
    // エラーはキャッシュしない
    v.secrets.missing = { value: 'now-here' };
    expect(await cache.get('missing')).toBe('now-here');
  });

  it('期限が TTL より近いシークレットは期限までしかキャッシュしない。版指定は別にキャッシュ', async () => {
    let t = 0;
    const v = fakeVault({ k: { value: 'x', props: { expiresOn: new Date(100) } } });
    const cache = new KeyVaultSecretCache(v.reader, { ttlMs: 10_000, now: () => t });
    await cache.get('k');
    t = 100;
    await expect(cache.get('k')).rejects.toMatchObject({ reason: 'expired' });
    v.secrets.v = { value: 'pinned' };
    await cache.get('v', { version: 'abc' });
    t = 1e9;
    await cache.get('v', { version: 'abc' });
    expect(v.calls.filter((c) => c.version === 'abc')).toHaveLength(1);
  });

  it('invalidate で読み直す。名前・URL の検査', async () => {
    const v = fakeVault({ a: { value: 'A' } });
    const cache = new KeyVaultSecretCache(v.reader);
    await cache.get('a');
    cache.invalidate('a');
    await cache.get('a');
    expect(v.calls).toHaveLength(2);
    await expect(cache.get('bad_name')).rejects.toThrow(RangeError);
    const cred = { getToken: async () => ({ token: 't', expiresOnTimestamp: 0 }) };
    expect(() => createSecretClient('https://evil.example.com', cred)).toThrow(/URL が不正/);
    expect(createSecretClient('https://my-vault.vault.azure.net', cred).vaultUrl).toBe('https://my-vault.vault.azure.net');
  });
});
