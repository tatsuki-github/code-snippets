import { describe, expect, it } from 'vitest';
import { ORDINARY, REBUILD, SPECIAL, tally, type Ballot, type Member } from '../scripts/catalog/biz-library/quorumVote';

const M = (n: number, votes = 1): Member[] => Array.from({ length: n }, (_, i) => ({ id: `m${i + 1}`, votes }));
const B = (spec: string): Ballot[] => spec.split(' ').filter(Boolean).map((s) => { const [id, v] = s.split(':'); return { memberId: id!, how: 'written', vote: v === 'F' ? 'for' : v === 'A' ? 'against' : 'abstain' }; });

describe('quorumVote', () => {
  it('普通決議: 出席が半数ちょうどで定足数、賛成が出席の過半数で可決。同数は否決', () => {
    // 10 人中 4 人出席(半数未満)
    expect(tally(M(10), B('m1:F m2:F m3:F m4:F'), ORDINARY)).toMatchObject({ passed: false, reasons: ['組合員数の定足数に達していない', '議決権の定足数に達していない'] });
    // 5 人出席 = 半数以上。賛成 3 / 反対 2 → 可決
    expect(tally(M(10), B('m1:F m2:F m3:F m4:A m5:A'), ORDINARY).passed).toBe(true);
    // 6 人出席で賛成 3 反対 3 → 過半数を超えない
    const tie = tally(M(10), B('m1:F m2:F m3:F m4:A m5:A m6:A'), ORDINARY);
    expect(tie.passed).toBe(false);
    expect(tie.reasons).toEqual(['賛成した組合員数が基準に満たない', '賛成の議決権が基準に満たない']);
    // 棄権は出席には数え、賛成には数えない: 5 人出席、賛成 2 棄権 3 → 否決
    expect(tally(M(10), B('m1:F m2:F m3:B m4:B m5:B'), ORDINARY).passed).toBe(false);
  });
  it('頭数と議決権の両方が必要: 頭数は過半数でも議決権が足りなければ否決', () => {
    // 3 戸が小さい(1 票)、2 戸が大きい(10 票)。大きい 2 戸が反対
    const members: Member[] = [{ id: 'a', votes: 1 }, { id: 'b', votes: 1 }, { id: 'c', votes: 1 }, { id: 'd', votes: 10 }, { id: 'e', votes: 10 }];
    const r = tally(members, B('a:F b:F c:F d:A e:A'), ORDINARY);
    expect(r.approved).toEqual({ members: true, votes: false });
    expect(r.passed).toBe(false);
  });
  it('特別決議: 全員の 3/4 以上。欠席は反対と同じ。ちょうど 3/4 は可決', () => {
    expect(tally(M(8), B('m1:F m2:F m3:F m4:F m5:F m6:F'), SPECIAL).passed).toBe(true); // 6/8 = 3/4
    expect(tally(M(8), B('m1:F m2:F m3:F m4:F m5:F'), SPECIAL).passed).toBe(false);
    expect(tally(M(4), B('m1:F m2:F m3:F'), SPECIAL).passed).toBe(true); // 3/4
    expect(tally(M(5), B('m1:F m2:F m3:F m4:F'), REBUILD).passed).toBe(true); // 4/5
    expect(tally(M(10), B('m1:F m2:F m3:F m4:F m5:F m6:F m7:F'), REBUILD).passed).toBe(false); // 7/10 < 4/5
  });
  it('出席は本人・委任・書面のどれでも同じに数える', () => {
    const b: Ballot[] = [{ memberId: 'm1', how: 'attend', vote: 'for' }, { memberId: 'm2', how: 'proxy', vote: 'for' }, { memberId: 'm3', how: 'written', vote: 'for' }];
    const r = tally(M(5), b, ORDINARY);
    expect(r.members).toMatchObject({ present: 3, for: 3, absent: 2 });
    expect(r.passed).toBe(true);
  });
  it('議決権の定足数だけ満たさない場合も否決。割合は整数で比べる(1/3 など)', () => {
    const members: Member[] = [{ id: 'a', votes: 1 }, { id: 'b', votes: 1 }, { id: 'c', votes: 1 }, { id: 'd', votes: 100 }];
    const r = tally(members, B('a:F b:F c:F'), ORDINARY);
    expect(r.quorum).toMatchObject({ members: true, votes: false, met: false });
    const third = tally(M(3), B('m1:F'), { base: 'all', threshold: [1, 3] });
    expect(third.passed).toBe(true); // 1/3 以上(ちょうど)
    expect(tally(M(3), B('m1:F'), { base: 'all', threshold: [1, 3], strict: true }).passed).toBe(false);
  });
  it('異常系: 重複・未知の組合員・空・不正な割合・議決権', () => {
    expect(() => tally(M(3), B('m1:F m1:A'), ORDINARY)).toThrow('duplicate ballot');
    expect(() => tally(M(3), B('zz:F'), ORDINARY)).toThrow('unknown member');
    expect(() => tally([], [], ORDINARY)).toThrow(RangeError);
    expect(() => tally(M(3), [], { base: 'all', threshold: [3, 2] })).toThrow(RangeError);
    expect(() => tally(M(3), [], { base: 'all', threshold: [1, 0] })).toThrow(RangeError);
    expect(() => tally([{ id: 'a', votes: 0 }], [], ORDINARY)).toThrow(RangeError);
    expect(() => tally([{ id: 'a', votes: 1 }, { id: 'a', votes: 1 }], [], ORDINARY)).toThrow('duplicate member');
    expect(tally(M(3), [], ORDINARY)).toMatchObject({ passed: false, members: { present: 0, absent: 3 } }); // 誰も出席しない
  });
});
