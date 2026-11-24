import { describe, expect, it } from 'vitest';
import { normalizeAnswer, parseNumber, sampleUntilConfident, vote } from './selfConsistency';

describe('normalizeAnswer / parseNumber', () => {
  it('表記ゆれと同義語をそろえる', () => {
    expect(['「東京」。', 'Tokyo', 'TOKYO ', 'はい', 'True', 'いいえ!'].map((a) => normalizeAnswer(a))).toEqual(['東京', 'tokyo', 'tokyo', 'yes', 'yes', 'no']);
    expect(normalizeAnswer('承認', { 承認: 'approve' })).toBe('approve');
    expect([parseNumber('約 1,200 円'), parseNumber('－5'), parseNumber('３.５%'), parseNumber('なし')]).toEqual([1200, -5, 3.5, null]); // 全角のマイナスも負数
  });
});

describe('vote', () => {
  it('多数決・一致率・同票・内訳', () => {
    const r = vote(['A', 'b', 'a', 'B', 'c']);
    expect(r).toMatchObject({ answer: 'a', votes: 2, total: 5, agreement: 0.4, tie: true, invalid: 0 });
    expect(r.breakdown.map((g) => [g.answer, g.votes])).toEqual([['a', 2], ['b', 2], ['c', 1]]);
    expect(vote([])).toMatchObject({ answer: null, agreement: 0, tie: false });
    expect(vote(['。', 'x'])).toMatchObject({ answer: 'x', invalid: 1, total: 1, agreement: 1 });
  });
  it('数値は許容誤差の範囲でまとめ、数字の無い回答は数えない', () => {
    expect(vote(['100', '101', '99.5', '120', '答えられません'], { numeric: true, relativeTolerance: 0.02 })).toMatchObject({ answer: '100', votes: 3, total: 4, invalid: 1 });
    expect(vote(['1.0', '1.004', '0.996'], { numeric: true, absoluteTolerance: 0.005 }).votes).toBe(3);
    expect(vote(['100', '101'], { numeric: true }).tie).toBe(true);
  });
});

describe('sampleUntilConfident', () => {
  it('逆転できなくなったら止め、決まらなければ上限まで取る', async () => {
    const calls: number[] = [];
    const r = await sampleUntilConfident(async (i) => {
      calls.push(i);
      return 'A';
    }, { minSamples: 3, maxSamples: 9 });
    expect(r).toMatchObject({ answer: 'a', samples: 3, stoppedEarly: true });
    const seq = ['A', 'B', 'A', 'B', 'A', 'B', 'C'];
    const r2 = await sampleUntilConfident(async (i) => seq[i]!, { minSamples: 3, maxSamples: 7, targetAgreement: 0.9 });
    expect(r2.samples).toBe(7);
    expect(r2.stoppedEarly).toBe(false);
    expect(r2.agreement).toBeCloseTo(3 / 7);
  });
  it('一致率がしきい値に届けば止める（同票なら止めない）', async () => {
    const seq = ['A', 'A', 'B', 'A', 'A', 'B', 'B', 'B', 'B'];
    const r = await sampleUntilConfident(async (i) => seq[i]!, { minSamples: 2, maxSamples: 9, targetAgreement: 0.75 });
    expect(r).toMatchObject({ samples: 2, answer: 'a' }); // 2 票中 2 票で一致率 1
    const tie = ['A', 'B', 'A', 'B', 'C'];
    const t = await sampleUntilConfident(async (i) => tie[i]!, { minSamples: 2, maxSamples: 5, targetAgreement: 0.5 });
    expect(t.samples).toBe(3); // 2 件目は同票なので続け、3 件目で A が 2/3
  });
});
