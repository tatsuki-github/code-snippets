import { describe, expect, it } from 'vitest';
import { GrantError, TemporaryGrants } from './temporaryGrant';

const reason = 'INC-1234 の調査のため注文テーブルを確認する';
function setup() {
  let t = 0;
  const g = new TemporaryGrants({ approvers: (p) => (p.startsWith('prod') ? ['lead', 'cto'] : ['admin']), maxDurationMs: 4 * 3600_000, now: () => t });
  return { g, advance: (ms: number) => (t += ms), at: () => t };
}

describe('temporaryGrant', () => {
  it('承認前は無効、承認から指定時間だけ有効（ちょうどの時刻で終了）', () => {
    const { g, advance } = setup();
    const r = g.request('alice', 'prod:read', reason, 3600_000);
    expect(g.isActive('alice', 'prod:read')).toBe(false);
    g.approve(r.id, 'lead');
    expect(g.isActive('alice', 'prod:read')).toBe(true);
    advance(3600_000 - 1);
    expect(g.isActive('alice', 'prod:read')).toBe(true);
    advance(1);
    expect(g.isActive('alice', 'prod:read')).toBe(false);
  });
  it('自己承認・権限のない人の承認は拒否。権限・利用者は別々', () => {
    const { g } = setup();
    const r = g.request('lead', 'prod:read', reason, 1000);
    expect(() => g.approve(r.id, 'lead')).toThrow(GrantError); // 承認者本人の申請でも自己承認不可
    expect(() => g.approve(r.id, 'mallory')).toThrow(GrantError);
    g.approve(r.id, 'cto');
    expect(g.isActive('lead', 'prod:read')).toBe(true);
    expect(g.isActive('lead', 'prod:write')).toBe(false);
    expect(g.isActive('someone', 'prod:read')).toBe(false);
  });
  it('理由が短い・期間が最長超過・二重承認・却下後の承認は拒否', () => {
    const { g } = setup();
    expect(() => g.request('a', 'prod:read', '調査', 1000)).toThrow(GrantError);
    expect(() => g.request('a', 'prod:read', reason, 5 * 3600_000)).toThrow(GrantError);
    expect(() => g.request('a', 'prod:read', reason, 0)).toThrow(GrantError);
    const r = g.request('a', 'prod:read', reason, 1000);
    g.approve(r.id, 'lead');
    expect(() => g.approve(r.id, 'cto')).toThrow(GrantError);
    const d = g.request('a', 'prod:read', reason, 1000);
    g.deny(d.id, 'lead', '範囲が広い');
    expect(() => g.approve(d.id, 'lead')).toThrow(GrantError);
    expect(() => g.approve('nope', 'lead')).toThrow(GrantError);
  });
  it('失効: 即座に無効になり、監査に残る', () => {
    const { g } = setup();
    const r = g.request('a', 'prod:read', reason, 3600_000);
    g.approve(r.id, 'lead');
    g.revoke(r.id, 'lead');
    expect(g.isActive('a', 'prod:read')).toBe(false);
    expect(g.audit.map((x) => x.action)).toEqual(['request', 'approve', 'revoke']);
    expect(() => g.revoke(r.id, 'lead')).toThrow(GrantError);
  });
  it('緊急付与（ブレークグラス）: すぐ有効で 1 時間だけ。事後確認が済むまで要確認として残る', () => {
    const { g, advance } = setup();
    const r = g.breakGlass('bob', 'prod:read', '本番停止中のため緊急で調査（INC-1）');
    expect(g.isActive('bob', 'prod:read')).toBe(true);
    expect(g.pendingReviews().map((x) => x.id)).toEqual([r.id]);
    expect(() => g.review(r.id, 'bob', true)).toThrow(GrantError); // 本人は確認できない
    g.review(r.id, 'lead', true);
    expect(g.pendingReviews()).toEqual([]);
    advance(3600_000);
    expect(g.isActive('bob', 'prod:read')).toBe(false);
    expect(() => g.breakGlass('bob', 'prod:read', '短い')).toThrow(GrantError);
  });
  it('sweep で期限切れを expired にして記録する', () => {
    const { g, advance } = setup();
    const r = g.request('a', 'prod:read', reason, 1000);
    g.approve(r.id, 'lead');
    expect(g.sweep()).toBe(0);
    advance(1000);
    expect(g.sweep()).toBe(1);
    expect(g.sweep()).toBe(0);
    expect(g.audit.at(-1)).toMatchObject({ actor: 'system', action: 'expire', requestId: r.id });
  });
});
