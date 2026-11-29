import { describe, expect, it } from 'vitest';
import { generatePin, hashPin, isLocked, onFailure, verifyPin } from './pin';

const pepper = 'a-long-enough-server-secret';

describe('pin', () => {
  it('指定の桁数の数字を作る（既定 6 桁）。連番・同一数字は出さない', () => {
    expect(generatePin()).toMatch(/^\d{6}$/);
    expect(generatePin(4)).toMatch(/^\d{4}$/);
    for (let i = 0; i < 300; i++) {
      const pin = generatePin(4);
      expect(pin).not.toMatch(/^(\d)\1+$/);
      expect('0123456789012345678901234567890').not.toContain(pin);
      expect('9876543210987654321098765432109').not.toContain(pin);
    }
  });
  it('桁数は 4〜12', () => {
    expect(() => generatePin(3)).toThrow(RangeError);
    expect(() => generatePin(13)).toThrow(RangeError);
    expect(() => generatePin(6.5)).toThrow(RangeError);
  });
  it('保存用ハッシュは対象者ごとに変わり、秘密（pepper）が違えば別の値。短い pepper は拒否する', () => {
    const h = hashPin(pepper, 'emp1', '482913');
    expect(h).toMatch(/^[a-f0-9]{64}$/);
    expect(hashPin(pepper, 'emp1', '482913')).toBe(h);
    expect(hashPin(pepper, 'emp2', '482913')).not.toBe(h);
    expect(hashPin(pepper + 'x', 'emp1', '482913')).not.toBe(h);
    expect(() => hashPin('short', 'emp1', '1')).toThrow(RangeError);
  });
  it('照合: 正しい PIN だけ true。保存値が壊れていても例外にせず false', () => {
    const stored = hashPin(pepper, 'emp1', '482913');
    expect(verifyPin(pepper, 'emp1', '482913', stored)).toBe(true);
    expect(verifyPin(pepper, 'emp1', '482914', stored)).toBe(false);
    expect(verifyPin(pepper, 'emp2', '482913', stored)).toBe(false);
    expect(verifyPin(pepper, 'emp1', '482913', 'zz')).toBe(false);
    expect(verifyPin(pepper, 'emp1', '482913', '')).toBe(false);
  });
  it('連続失敗が上限（既定 5 回）に達したらロックし、既定 15 分', () => {
    let s = { failedCount: 0, lockedUntil: null as number | null };
    for (let i = 1; i <= 4; i++) { s = onFailure(s, 1000); expect(s).toEqual({ failedCount: i, lockedUntil: null }); }
    s = onFailure(s, 1000);
    expect(s).toEqual({ failedCount: 5, lockedUntil: 1000 + 15 * 60_000 });
    expect(isLocked(s, 1001)).toBe(true);
  });
  it('ロック中の失敗はロックを延長しない（本人の誤入力で永久にロックされない）', () => {
    const locked = { failedCount: 5, lockedUntil: 10_000 };
    expect(onFailure(locked, 5000)).toBe(locked);
  });
  it('ロックが解けた後の失敗は、1 回目として数え直す。ロックの境界は期限ちょうどで解除', () => {
    expect(onFailure({ failedCount: 5, lockedUntil: 10_000 }, 10_000)).toEqual({ failedCount: 1, lockedUntil: null });
    expect(isLocked({ failedCount: 5, lockedUntil: 10_000 }, 9999)).toBe(true);
    expect(isLocked({ failedCount: 5, lockedUntil: 10_000 }, 10_000)).toBe(false);
    expect(isLocked({ failedCount: 0, lockedUntil: null }, 0)).toBe(false);
  });
  it('上限回数とロック時間は変えられる', () => {
    expect(onFailure({ failedCount: 2, lockedUntil: null }, 0, { maxFailures: 3, lockMs: 1000 })).toEqual({ failedCount: 3, lockedUntil: 1000 });
  });
});
