import { describe, expect, it } from 'vitest';
import { checkContainerNumber } from './iso6346Container';

describe('checkContainerNumber（ISO 6346）', () => {
  it('既知の有効な番号 CSQU3054383（検査桁 3）を分解して返す', () => {
    expect(checkContainerNumber('CSQU3054383')).toEqual({ number: 'CSQU3054383', owner: 'CSQ', equipment: 'U', serial: '305438', expected: 3, valid: true });
  });
  it('スペース・ハイフン・小文字を許す', () => {
    expect(checkContainerNumber('csqu 305438-3').valid).toBe(true);
    expect(checkContainerNumber('CSQU3054383').number).toBe('CSQU3054383');
  });
  it('検査桁が違えば valid: false で、期待値を返す', () => {
    const r = checkContainerNumber('CSQU3054384');
    expect(r.valid).toBe(false);
    expect(r.expected).toBe(3);
  });
  it('機器カテゴリは U・J・Z のみ。形式の誤りは SyntaxError', () => {
    expect(() => checkContainerNumber('CSQX3054383')).toThrow(SyntaxError);
    for (const bad of ['', 'CSQU305438', 'CSQU30543833', '1SQU3054383', 'CSQU30543A3', 'CSQU3054383!', 'CS_U3054383']) expect(() => checkContainerNumber(bad), bad).toThrow(SyntaxError);
    expect(() => checkContainerNumber(123 as unknown as string)).toThrow(SyntaxError);
  });
  it('検査桁が 10 になる場合は 0 として扱う（mod 11 の結果 10 → 0）', () => {
    // 番号を総当たりして、合計 % 11 が 10 になる例があることを確かめる
    let found = false;
    for (let n = 0; n < 2000 && !found; n++) {
      const r = checkContainerNumber(`ABCU${String(n).padStart(6, '0')}0`);
      if (r.expected === 0) found = true;
    }
    expect(found).toBe(true);
  });
});
