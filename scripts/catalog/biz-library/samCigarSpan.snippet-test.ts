import { describe, expect, it } from 'vitest';
import { calculateSamCigarSpan } from './samCigarSpan';

describe('samCigarSpan', () => {
  it('参照上の範囲は 0 始まり・終点を含まない形で返す', () => {
    expect(calculateSamCigarSpan(100, '50M')).toEqual({ start: 99, endExclusive: 149, referenceBases: 50, queryBases: 50 });
  });
  it('M・D・N・=・X は参照を、M・I・S・=・X はクエリを進める。H・P はどちらも進めない', () => {
    expect(calculateSamCigarSpan(1, '10M5I10D3S')).toEqual({ start: 0, endExclusive: 20, referenceBases: 20, queryBases: 18 });
    expect(calculateSamCigarSpan(1, '5M100N5M')).toMatchObject({ referenceBases: 110, queryBases: 10 });
    expect(calculateSamCigarSpan(1, '4H3P6M2H')).toMatchObject({ referenceBases: 6, queryBases: 6 });
    expect(calculateSamCigarSpan(1, '3=2X')).toMatchObject({ referenceBases: 5, queryBases: 5 });
  });
  it('未マップ（POS=0 または CIGAR が *）は null', () => {
    expect(calculateSamCigarSpan(0, '50M')).toBeNull();
    expect(calculateSamCigarSpan(10, '*')).toBeNull();
  });
  it('壊れた CIGAR（0 長・未知の操作・数字だけ・空）は拒否する', () => {
    for (const bad of ['0M', '10Q', '10', 'M', '10M5', '10M x']) expect(() => calculateSamCigarSpan(1, bad), bad).toThrow(SyntaxError);
    expect(() => calculateSamCigarSpan(1, '')).toThrow(SyntaxError);
  });
  it('不正な POS・安全な整数を超える長さは拒否する', () => {
    expect(() => calculateSamCigarSpan(-1, '1M')).toThrow(RangeError);
    expect(() => calculateSamCigarSpan(1.5, '1M')).toThrow(RangeError);
    expect(() => calculateSamCigarSpan(1, '99999999999999999999M')).toThrow(RangeError);
  });
});
