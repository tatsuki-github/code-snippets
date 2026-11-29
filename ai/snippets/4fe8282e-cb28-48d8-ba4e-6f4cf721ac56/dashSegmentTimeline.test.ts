import { describe, expect, it } from 'vitest';
import { expandDashTimeline } from './dashSegmentTimeline';

describe('dashSegmentTimeline', () => {
  it('繰り返し（r）を展開し、時刻は前の終わりから続ける', () => {
    expect(expandDashTimeline([{ t: 0, d: 10, r: 2 }, { d: 5 }])).toEqual([
      { time: 0, duration: 10 }, { time: 10, duration: 10 }, { time: 20, duration: 10 }, { time: 30, duration: 5 },
    ]);
  });
  it('t を省略すると直前の続き。r を省略すると 1 回', () => {
    expect(expandDashTimeline([{ d: 4 }, { d: 4 }]).map((s) => s.time)).toEqual([0, 4]);
  });
  it('r=-1 は、次の項目の t（最後なら期間の終わり）まで繰り返す', () => {
    expect(expandDashTimeline([{ t: 0, d: 10, r: -1 }, { t: 30, d: 10 }]).map((s) => s.time)).toEqual([0, 10, 20, 30]);
    expect(expandDashTimeline([{ t: 0, d: 10, r: -1 }], 35).map((s) => s.time)).toEqual([0, 10, 20, 30]);
  });
  it('r=-1 で終わりが決まらない・次の項目の時刻に合わない場合は拒否する', () => {
    expect(() => expandDashTimeline([{ t: 0, d: 10, r: -1 }])).toThrow('Unbounded or misaligned');
    expect(() => expandDashTimeline([{ t: 0, d: 10, r: -1 }, { t: 25, d: 10 }])).toThrow('Unbounded or misaligned');
  });
  it('時刻の逆戻り・長さ 0・不正な繰り返し数は拒否する', () => {
    expect(() => expandDashTimeline([{ t: 10, d: 5 }, { t: 12, d: 5 }])).toThrow(SyntaxError);
    expect(() => expandDashTimeline([{ d: 0 }])).toThrow(SyntaxError);
    expect(() => expandDashTimeline([{ d: 5, r: -2 }])).toThrow(SyntaxError);
  });
  it('展開後の件数が上限を超えるものは拒否する（巨大な繰り返しでメモリを使い切らない）', () => {
    expect(() => expandDashTimeline([{ d: 1, r: 999_999_999 }])).toThrow(RangeError);
    expect(expandDashTimeline([{ d: 1, r: 4 }], undefined, 5)).toHaveLength(5);
    expect(() => expandDashTimeline([{ d: 1, r: 5 }], undefined, 5)).toThrow(RangeError);
  });
});
