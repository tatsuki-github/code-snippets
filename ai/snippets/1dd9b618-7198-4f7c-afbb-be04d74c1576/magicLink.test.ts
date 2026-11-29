import { describe, expect, it } from 'vitest';
import { MagicLinkError, consumeMagicToken, createMagicToken, memoryMagicStore, safeRedirect } from './magicLink';

describe('magicLink', () => {
  it('推測できない 43 文字のトークンを発行し、使うとメールアドレス（正規化済み）と遷移先を返す', async () => {
    const store = memoryMagicStore();
    const token = await createMagicToken(' Taro@Example.COM ', store);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await createMagicToken('a@b.com', store)).not.toBe(token);
    expect(await consumeMagicToken(token, store)).toEqual({ email: 'taro@example.com', redirect: '/', payload: undefined });
  });
  it('1 回しか使えない（2 回目は無効）', async () => {
    const store = memoryMagicStore();
    const token = await createMagicToken('a@b.com', store);
    await consumeMagicToken(token, store);
    await expect(consumeMagicToken(token, store)).rejects.toMatchObject({ code: 'invalid' });
  });
  it('有効期限（既定 15 分）を過ぎると expired。期限切れでもトークンは消える', async () => {
    const store = memoryMagicStore();
    const token = await createMagicToken('a@b.com', store, { now: 1_000_000 });
    await expect(consumeMagicToken(token, store, { now: 1_000_000 + 899_000 })).resolves.toBeTruthy();
    const t2 = await createMagicToken('a@b.com', store, { now: 1_000_000 });
    await expect(consumeMagicToken(t2, store, { now: 1_000_000 + 901_000 })).rejects.toMatchObject({ code: 'expired' });
    expect(store.size()).toBe(0);
    const t3 = await createMagicToken('a@b.com', store, { now: 0, ttlSec: 10 });
    await expect(consumeMagicToken(t3, store, { now: 11_000 })).rejects.toBeInstanceOf(MagicLinkError);
  });
  it('招待用の許可内容（payload）と遷移先を持たせられる。遷移先は安全なものだけ', async () => {
    const store = memoryMagicStore();
    const ok = await createMagicToken('a@b.com', store, { redirect: '/invite/accept?x=1', payload: { org: 'o1', role: 'admin' } });
    expect(await consumeMagicToken(ok, store)).toMatchObject({ redirect: '/invite/accept?x=1', payload: { org: 'o1', role: 'admin' } });
    const bad = await createMagicToken('a@b.com', store, { redirect: '//evil.com' });
    expect((await consumeMagicToken(bad, store)).redirect).toBe('/');
  });
  it('形式の違うトークン・不明なトークンは invalid。不正なメールアドレスは発行しない', async () => {
    const store = memoryMagicStore();
    for (const bad of ['', 'short', 'a'.repeat(129), 'has space ' + 'a'.repeat(20)]) await expect(consumeMagicToken(bad, store), bad).rejects.toMatchObject({ code: 'invalid' });
    await expect(consumeMagicToken('a'.repeat(43), store)).rejects.toMatchObject({ code: 'invalid' });
    await expect(createMagicToken('not-an-email', store)).rejects.toThrow(RangeError);
  });
  it('safeRedirect: サイト内の相対パスだけ許可（オープンリダイレクト対策）', () => {
    expect(safeRedirect('/dashboard?tab=1#x')).toBe('/dashboard?tab=1#x');
    for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'evil.com', '', null, undefined, '/a\nb', '/a\u0000b']) expect(safeRedirect(bad), String(bad)).toBe('/');
    expect(safeRedirect('//evil.com', '/home')).toBe('/home');
  });
});
