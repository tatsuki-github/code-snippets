import { describe, expect, it } from 'vitest';
import { InviteService, MemoryInviteStore, safeEqual } from './inviteLinks';

function setup() {
  let t = 1_000_000;
  const store = new MemoryInviteStore();
  return { svc: new InviteService(store, () => t), store, advance: (ms: number) => (t += ms) };
}

describe('inviteLinks', () => {
  it('発行して使える。保存されるのはハッシュだけ', () => {
    const { svc, store } = setup();
    const { token } = svc.create({ createdBy: 'a', ttlMs: 1000 });
    expect([...store.rows.keys()].includes(token)).toBe(false);
    expect(svc.redeem(token).ok).toBe(true);
  });
  it('使用回数: 既定は 1 回。maxUses 回まで使え、超えると used_up。peek は回数を増やさない', () => {
    const { svc } = setup();
    const one = svc.create({ createdBy: 'a', ttlMs: 1000 }).token;
    expect(svc.peek(one).ok).toBe(true);
    expect(svc.peek(one).ok).toBe(true);
    expect(svc.redeem(one).ok).toBe(true);
    expect(svc.redeem(one)).toEqual({ ok: false, reason: 'used_up' });
    const three = svc.create({ createdBy: 'a', ttlMs: 1000, maxUses: 3 }).token;
    expect([1, 2, 3, 4].map(() => svc.redeem(three).ok)).toEqual([true, true, true, false]);
  });
  it('期限: ちょうどで期限切れ', () => {
    const { svc, advance } = setup();
    const { token } = svc.create({ createdBy: 'a', ttlMs: 1000 });
    advance(999);
    expect(svc.peek(token).ok).toBe(true);
    advance(1);
    expect(svc.redeem(token)).toEqual({ ok: false, reason: 'expired' });
  });
  it('メール・ドメインの限定（大文字小文字は区別しない）', () => {
    const { svc } = setup();
    const byMail = svc.create({ createdBy: 'a', ttlMs: 1000, email: 'Taro@Example.com' }).token;
    expect(svc.peek(byMail, 'taro@example.com').ok).toBe(true);
    expect(svc.peek(byMail, 'jiro@example.com')).toEqual({ ok: false, reason: 'email_mismatch' });
    expect(svc.peek(byMail)).toEqual({ ok: false, reason: 'email_mismatch' });
    const byDomain = svc.create({ createdBy: 'a', ttlMs: 1000, domain: 'example.co.jp' }).token;
    expect(svc.peek(byDomain, 'a@Example.co.jp').ok).toBe(true);
    expect(svc.peek(byDomain, 'a@evil-example.co.jp')).toEqual({ ok: false, reason: 'domain_mismatch' });
    expect(svc.peek(byDomain, 'a@sub.example.co.jp')).toEqual({ ok: false, reason: 'domain_mismatch' });
  });
  it('失効と、ロールの引き渡し。未知のトークン', () => {
    const { svc } = setup();
    const { token, invite } = svc.create({ createdBy: 'a', ttlMs: 1000, role: 'admin' });
    expect((svc.peek(token) as { ok: true; invite: { role?: string } }).invite.role).toBe('admin');
    expect(svc.revoke(invite.id)).toBe(true);
    expect(svc.redeem(token)).toEqual({ ok: false, reason: 'revoked' });
    expect(svc.revoke('nope')).toBe(false);
    expect(svc.redeem('unknown-token')).toEqual({ ok: false, reason: 'unknown' });
  });
  it('トークンは毎回違い、推測しにくい長さ。不正な設定は例外', () => {
    const { svc } = setup();
    const a = svc.create({ createdBy: 'a', ttlMs: 1 }).token, b = svc.create({ createdBy: 'a', ttlMs: 1 }).token;
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(32);
    expect(() => svc.create({ createdBy: 'a', ttlMs: 0 })).toThrow(RangeError);
    expect(() => svc.create({ createdBy: 'a', ttlMs: 1, maxUses: 0 })).toThrow(RangeError);
  });
  it('safeEqual', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});
