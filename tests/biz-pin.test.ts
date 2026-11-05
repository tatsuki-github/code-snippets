import { describe, expect, it } from 'vitest';
import { generatePin, hashPin, isLocked, onFailure, verifyPin } from '../scripts/catalog/biz-library/pin';

const PEPPER = 'test-pepper-test-pepper';
describe('pin', () => {
  it('生成: 桁数・数字のみ・単純な並びを避ける', () => {
    for (let i = 0; i < 200; i++) { const p = generatePin(6); expect(p).toMatch(/^\d{6}$/); expect(p).not.toMatch(/^(\d)\1+$/); expect('01234567890').not.toContain(p); }
    expect(() => generatePin(2)).toThrow(RangeError);
  });
  it('保存と照合: subject が違えば別の値、誤りは false、短い pepper は拒否', () => {
    const h = hashPin(PEPPER, 'e:1', '482913');
    expect(verifyPin(PEPPER, 'e:1', '482913', h)).toBe(true);
    expect(verifyPin(PEPPER, 'e:1', '482914', h)).toBe(false);
    expect(verifyPin(PEPPER, 'e:2', '482913', h)).toBe(false);
    expect(verifyPin('other-pepper-other-pepper', 'e:1', '482913', h)).toBe(false);
    expect(verifyPin(PEPPER, 'e:1', '482913', 'zz')).toBe(false);
    expect(() => hashPin('short', 'e:1', '1')).toThrow(RangeError);
  });
  it('ロック: 5 回目でロック、ロック中は延長せず、期限後は数え直す', () => {
    let s = { failedCount: 0, lockedUntil: null as number | null };
    for (let i = 0; i < 4; i++) s = onFailure(s, 1000);
    expect(isLocked(s, 1000)).toBe(false);
    s = onFailure(s, 1000);
    expect(s.lockedUntil).toBe(1000 + 15 * 60_000);
    expect(onFailure(s, 2000)).toBe(s);
    expect(isLocked(s, 1000 + 15 * 60_000)).toBe(false);
    expect(onFailure(s, 1000 + 15 * 60_000 + 1)).toEqual({ failedCount: 1, lockedUntil: null });
  });
});
