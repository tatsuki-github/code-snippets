import { describe, expect, it } from 'vitest';
import { MemoryTokenStore, RefreshTokens } from './refreshRotation';

function setup(o: { ttlMs?: number; graceMs?: number } = {}) {
  let t = 1_000_000;
  const store = new MemoryTokenStore();
  const tk = new RefreshTokens(store, { ...o, now: () => t });
  return { tk, store, advance: (ms: number) => (t += ms) };
}

describe('refreshRotation', () => {
  it('発行 → 交換で新しいトークンが出て、保存されるのはハッシュだけ', () => {
    const { tk, store } = setup();
    const a = tk.issue('u1');
    const r = tk.rotate(a.token);
    expect(r).toMatchObject({ ok: true, userId: 'u1' });
    if (r.ok) expect(r.token).not.toBe(a.token);
    expect([...store.rows.keys()].some((h) => h === a.token)).toBe(false);
    expect([...store.rows.keys()].every((h) => /^[0-9a-f]{64}$/.test(h))).toBe(true);
  });
  it('交換を重ねても使える。系列は同じ', () => {
    const { tk, store, advance } = setup();
    let cur = tk.issue('u1').token;
    for (let i = 0; i < 5; i++) {
      advance(60_000);
      const r = tk.rotate(cur);
      expect(r.ok).toBe(true);
      if (r.ok) cur = r.token;
    }
    expect(new Set([...store.rows.values()].map((x) => x.familyId)).size).toBe(1);
  });
  it('使用済みトークンの再利用（猶予後）は盗用とみなし、系列の最新トークンも失効する', () => {
    const { tk, advance } = setup({ graceMs: 10_000 });
    const a = tk.issue('u1');
    const b = tk.rotate(a.token);
    advance(60_000);
    expect(tk.rotate(a.token)).toEqual({ ok: false, reason: 'reuse_detected' });
    if (b.ok) expect(tk.rotate(b.token)).toEqual({ ok: false, reason: 'revoked' });
  });
  it('猶予内の再送では系列を壊さない（盗用扱いにしない）', () => {
    const { tk, advance } = setup({ graceMs: 10_000 });
    const a = tk.issue('u1');
    const b = tk.rotate(a.token);
    advance(5_000);
    expect(tk.rotate(a.token)).toEqual({ ok: false, reason: 'replayed' }); // 再送は失敗するが…
    if (b.ok) expect(tk.rotate(b.token).ok).toBe(true); // 先に届いた交換結果の新トークンは使える
  });
  it('期限切れ・未知のトークン・ログアウト', () => {
    const { tk, advance } = setup({ ttlMs: 1000 });
    const a = tk.issue('u1');
    advance(1000);
    expect(tk.rotate(a.token)).toEqual({ ok: false, reason: 'expired' });
    expect(tk.rotate('nope')).toEqual({ ok: false, reason: 'unknown' });
    const b = setup().tk;
    const t = b.issue('u2').token;
    expect(b.revoke(t)).toBe(true);
    expect(b.rotate(t)).toEqual({ ok: false, reason: 'revoked' });
    expect(b.revoke('nope')).toBe(false);
  });
  it('別の系列には影響しない', () => {
    const { tk, advance } = setup();
    const a = tk.issue('u1');
    const other = tk.issue('u1'); // 別の端末
    tk.rotate(a.token);
    advance(60_000);
    tk.rotate(a.token); // 盗用検知で a の系列だけ失効
    expect(tk.rotate(other.token).ok).toBe(true);
  });
});
