import { GetSecretValueCommand, ResourceNotFoundException, SecretsManagerClient, SecretsManagerServiceException } from '@aws-sdk/client-secrets-manager';
import { describe, expect, it } from 'vitest';
import { SecretCache, SecretNotFoundError, createSecretsManagerClient } from './awsSecretsManager';

type Input = { SecretId?: string; VersionStage?: string };

/** send を差し替えた SecretsManagerClient。store に無い ID は ResourceNotFoundException。 */
function fakeSm(store: Record<string, { SecretString?: string; SecretBinary?: Uint8Array }>, o: { delayMs?: number; fail?: () => boolean } = {}) {
  const c = new SecretsManagerClient({ region: 'ap-northeast-1', credentials: { accessKeyId: 'AKIDTESTONLY', secretAccessKey: 'test-only-secret' } });
  const calls: Input[] = [];
  (c as unknown as { send: (cmd: { input: Input }) => Promise<unknown> }).send = async (cmd) => {
    if (!(cmd instanceof GetSecretValueCommand)) throw new Error('想定外のコマンド');
    calls.push({ ...cmd.input });
    if (o.delayMs) await new Promise((r) => setTimeout(r, o.delayMs));
    if (o.fail?.()) throw new SecretsManagerServiceException({ name: 'ThrottlingException', $fault: 'client', message: 'Rate exceeded', $metadata: { httpStatusCode: 400 } });
    const v = store[cmd.input.SecretId!];
    if (!v) throw new ResourceNotFoundException({ message: "Secrets Manager can't find the specified secret.", $metadata: { httpStatusCode: 400 } });
    return { ...v, VersionId: 'v1', $metadata: {} };
  };
  return { c, calls };
}

const DB = JSON.stringify({ username: 'app', password: 'p@ss', port: 5432 });

describe('SecretCache', () => {
  it('TTL の間は API を呼ばず、期限切れで取り直す', async () => {
    let t = 0;
    const { c, calls } = fakeSm({ db: { SecretString: DB } });
    const cache = new SecretCache(c, { ttlMs: 1000, now: () => t });
    expect(await cache.getField('db', 'username')).toBe('app');
    expect(await cache.getField('db', 'port')).toBe('5432');
    expect(calls).toHaveLength(1);
    t = 1001;
    await cache.getString('db');
    expect(calls).toHaveLength(2);
    cache.invalidate('db');
    await cache.getString('db');
    expect(calls).toHaveLength(3);
  });
  it('同時の取得は 1 回の呼び出しにまとめる', async () => {
    const { c, calls } = fakeSm({ db: { SecretString: DB } }, { delayMs: 10 });
    const cache = new SecretCache(c);
    const rs = await Promise.all([cache.getJson('db'), cache.getJson('db'), cache.getField('db', 'password')]);
    expect(rs[2]).toBe('p@ss');
    expect(calls).toHaveLength(1);
  });
  it('versionStage ごとに別に持つ', async () => {
    const { c, calls } = fakeSm({ db: { SecretString: DB } });
    const cache = new SecretCache(c);
    await cache.getString('db');
    await cache.getString('db', { versionStage: 'AWSPREVIOUS' });
    expect(calls.map((x) => x.VersionStage)).toEqual([undefined, 'AWSPREVIOUS']);
  });
  it('ResourceNotFound は SecretNotFoundError、JSON でない・項目なしはエラーに値を含めない', async () => {
    const { c } = fakeSm({ plain: { SecretString: 'not-json-secret-value' } });
    const cache = new SecretCache(c);
    await expect(cache.getString('none')).rejects.toBeInstanceOf(SecretNotFoundError);
    const e = await cache.getJson('plain').catch((x: unknown) => x as Error);
    expect(e.message).toMatch(/JSON ではありません/);
    expect(e.message).not.toContain('not-json-secret-value');
    const { c: c2 } = fakeSm({ db: { SecretString: DB } });
    await expect(new SecretCache(c2).getField('db', 'host')).rejects.toThrow(/host/);
  });
  it('バイナリの秘密を読む', async () => {
    const { c } = fakeSm({ cert: { SecretBinary: new TextEncoder().encode('-----BEGIN-----') } });
    const cache = new SecretCache(c);
    expect((await cache.getBinary('cert')).toString()).toBe('-----BEGIN-----');
    expect(await cache.getString('cert')).toBe('-----BEGIN-----');
  });
  it('staleIfError なら取得失敗時に期限切れの値を返し、既定では投げる', async () => {
    let t = 0, failing = false;
    const warns: string[] = [];
    const { c } = fakeSm({ db: { SecretString: DB } }, { fail: () => failing });
    const stale = new SecretCache(c, { ttlMs: 10, now: () => t, staleIfError: true, onWarn: (m) => warns.push(m) });
    const strict = new SecretCache(c, { ttlMs: 10, now: () => t });
    await stale.getString('db'); await strict.getString('db');
    t = 100; failing = true;
    expect(await stale.getField('db', 'username')).toBe('app');
    expect(warns[0]).toMatch(/ThrottlingException/);
    expect(warns[0]).not.toContain('p@ss');
    await expect(strict.getString('db')).rejects.toThrow(/Rate exceeded/);
  });
  it('createSecretsManagerClient はリージョンを受け取る', () => {
    expect(createSecretsManagerClient('ap-northeast-1')).toBeInstanceOf(SecretsManagerClient);
  });
});
