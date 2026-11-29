import { describe, expect, it } from 'vitest';
import { measureBedCoverage } from './bedIntervalCoverage';

describe('bedIntervalCoverage', () => {
  it('重なる区間を併合し、対象領域で切り取って塩基数を数える', () => {
    const bed = 'chr1\t100\t200\nchr1\t150\t300\nchr2\t0\t1000\n';
    expect(measureBedCoverage(bed, { contig: 'chr1', start: 0, end: 250 })).toEqual({ covered: 150, intervals: [[100, 250]] });
  });
  it('接する区間（終点＝始点）も併合し、離れた区間は別々に数える', () => {
    expect(measureBedCoverage('c\t0\t10\nc\t10\t20\nc\t30\t40', { contig: 'c', start: 0, end: 100 })).toEqual({ covered: 30, intervals: [[0, 20], [30, 40]] });
  });
  it('順不同の入力、コメント・空行、別の染色体を扱う', () => {
    expect(measureBedCoverage('# header\n\nc\t50\t60\nc\t0\t10\nd\t0\t99', { contig: 'c', start: 0, end: 100 }).covered).toBe(20);
  });
  it('領域外・領域の端で長さ 0 になる区間は数えない', () => {
    expect(measureBedCoverage('c\t0\t10', { contig: 'c', start: 10, end: 20 })).toEqual({ covered: 0, intervals: [] });
  });
  it('壊れた行（列の不足・先頭ゼロ・終点 < 始点）と不正な領域は拒否する', () => {
    expect(() => measureBedCoverage('c\t1', { contig: 'c', start: 0, end: 1 })).toThrow(SyntaxError);
    expect(() => measureBedCoverage('c\t01\t5', { contig: 'c', start: 0, end: 9 })).toThrow(SyntaxError);
    expect(() => measureBedCoverage('c\t9\t5', { contig: 'c', start: 0, end: 9 })).toThrow(SyntaxError);
    expect(() => measureBedCoverage('', { contig: 'c', start: 5, end: 1 })).toThrow(RangeError);
  });
});
