import { describe, expect, it } from 'vitest';
import { apiKeyFromHeaders, issueApiKey, parseApiKey, rotateApiKey, verifyApiKey, type StoredApiKey } from './apiKeys';

const store = (...keys: StoredApiKey[]) => {
  const m = new Map(keys.map((k) => [k.id, k]));
  return async (id: string) => m.get(id);
};

describe('issueApiKey / parseApiKey', () => {
  it('接頭辞・環境・チェックつきの形式で、平文は保存しない', async () => {
    const { plaintext, record } = await issueApiKey({ ownerId: 'o', scopes: ['a', 'a', 'b'], env: 'test', prefix: 'pk', now: 0, ttlMs: 1000 });
    expect(plaintext).toMatch(/^pk_test_[0-9A-Za-z]{12}_[0-9A-Za-z]{32}_[0-9A-Za-z]{6}$/);
    expect(JSON.stringify(record)).not.toContain(plaintext.split('_')[3]);
    expect(record).toMatchObject({ prefix: 'pk', env: 'test', scopes: ['a', 'b'], expiresAt: 1000, last4: plaintext.split('_')[3]!.slice(-4) });
    expect(record.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(parseApiKey(plaintext)).toEqual({ prefix: 'pk', env: 'test', id: record.id });
    await expect(issueApiKey({ ownerId: 'o', scopes: [], prefix: 'SK' })).rejects.toThrow(RangeError);
  });
  it('1 文字の打ち間違い・形式違いはチェックで弾く', async () => {
    const { plaintext } = await issueApiKey({ ownerId: 'o', scopes: [] });
    const i = 20;
    const typo = plaintext.slice(0, i) + (plaintext[i] === 'a' ? 'b' : 'a') + plaintext.slice(i + 1);
    expect(parseApiKey(typo)).toBeNull();
    expect(parseApiKey('sk_live_short')).toBeNull();
    expect(parseApiKey(`${plaintext}x`)).toBeNull();
  });
  it('ID・秘密の文字の出現に大きな偏りがない', async () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 200; i++) for (const c of (await issueApiKey({ ownerId: 'o', scopes: [] })).plaintext.split('_')[3]!) counts.set(c, (counts.get(c) ?? 0) + 1);
    expect(counts.size).toBe(62);
    expect(Math.max(...counts.values()) / Math.min(...counts.values())).toBeLessThan(2);
  });
});

describe('verifyApiKey', () => {
  it('正しいキーは通り、別キー・失効・期限切れ・スコープ不足・環境違いを区別する', async () => {
    const a = await issueApiKey({ ownerId: 'o', scopes: ['orders:read'], now: 0, ttlMs: 1000 });
    const b = await issueApiKey({ ownerId: 'o', scopes: ['*'], now: 0 });
    const find = store(a.record, { ...b.record, revokedAt: 500 });
    expect(await verifyApiKey(a.plaintext, find, { requiredScopes: ['orders:read'], now: 10 })).toMatchObject({ ok: true });
    expect(await verifyApiKey(a.plaintext, find, { requiredScopes: ['orders:write'], now: 10 })).toMatchObject({ ok: false, reason: 'insufficient_scope', status: 403 });
    expect(await verifyApiKey(a.plaintext, find, { now: 1000 })).toMatchObject({ reason: 'expired', status: 401 });
    expect(await verifyApiKey(b.plaintext, find, { now: 10, requiredScopes: ['anything'] })).toMatchObject({ ok: true });
    expect(await verifyApiKey(b.plaintext, find, { now: 600 })).toMatchObject({ reason: 'revoked' });
    expect(await verifyApiKey(a.plaintext, find, { now: 10, env: 'test' })).toMatchObject({ reason: 'malformed' });
    expect(await verifyApiKey(null, find)).toMatchObject({ reason: 'malformed', status: 401 });
    const other = await issueApiKey({ ownerId: 'x', scopes: [] });
    expect(await verifyApiKey(other.plaintext, find)).toMatchObject({ reason: 'not_found' });
    // ID は同じでも秘密が違う（形式とチェックは正しい）キー
    const forged = await issueApiKey({ ownerId: 'x', scopes: [] });
    expect(await verifyApiKey(forged.plaintext, async () => ({ ...a.record, id: forged.record.id }))).toMatchObject({ reason: 'not_found' });
  });
  it('ローテーション後は猶予期限まで古いキーも使え、期限後は使えない', async () => {
    const old = await issueApiKey({ ownerId: 'o', scopes: ['r'], now: 0, ttlMs: 10_000, env: 'test' });
    const r = await rotateApiKey(old.record, { graceMs: 100, now: 50 });
    expect(r.plaintext.startsWith('sk_test_')).toBe(true); // 環境と接頭辞を引き継ぐ
    expect(r.previous.graceUntil).toBe(150);
    expect(r.record.expiresAt).toBe(10_050);
    expect(r.record.scopes).toEqual(['r']);
    const find = store(r.record, r.previous);
    expect(await verifyApiKey(old.plaintext, find, { now: 149 })).toMatchObject({ ok: true });
    expect(await verifyApiKey(old.plaintext, find, { now: 150 })).toMatchObject({ reason: 'expired' });
    expect(await verifyApiKey(r.plaintext, find, { now: 150 })).toMatchObject({ ok: true });
  });
});

describe('apiKeyFromHeaders', () => {
  it('Bearer と X-API-Key から取り出す', () => {
    expect(apiKeyFromHeaders(new Headers({ authorization: 'Bearer  abc ' }))).toBe('abc');
    expect(apiKeyFromHeaders(new Headers({ 'x-api-key': 'k' }))).toBe('k');
    expect(apiKeyFromHeaders(new Headers({ authorization: 'Basic xyz' }))).toBeNull();
  });
});
