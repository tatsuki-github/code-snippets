import { describe, expect, it } from 'vitest';
import { canChange, scheduleDate, shipDate, tierDiscount, upcoming } from '../scripts/catalog/biz-library/subscriptionCycle';

const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();
const shippable = (d: string) => dow(d) !== 0 && d !== '2026-03-03'; // 日曜と 3/3 は出荷なし

describe('scheduleDate', () => {
  it('毎月: 月末の補正が以降の日付をずらさない(1/31 → 2/28 → 3/31)。年またぎ・閏年', () => {
    const p = { anchor: '2026-01-31', every: 1, unit: 'month' as const };
    expect([0, 1, 2, 3].map((k) => scheduleDate(p, k))).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
    expect(scheduleDate({ anchor: '2027-12-31', every: 2, unit: 'month' }, 3)).toBe('2028-06-30');
    expect(scheduleDate({ anchor: '2027-12-31', every: 2, unit: 'month' }, 1)).toBe('2028-02-29');
  });
  it('毎週・隔週は基準日から 7 日 × n × k', () => {
    expect(scheduleDate({ anchor: '2026-11-09', every: 1, unit: 'week' }, 3)).toBe('2026-11-30');
    expect(scheduleDate({ anchor: '2026-11-09', every: 2, unit: 'week' }, 2)).toBe('2026-12-07');
  });
  it('不正な周期・回・日付は例外', () => {
    expect(() => scheduleDate({ anchor: '2026-11-09', every: 0, unit: 'week' }, 0)).toThrow();
    expect(() => scheduleDate({ anchor: '2026-11-09', every: 25, unit: 'month' }, 0)).toThrow();
    expect(() => scheduleDate({ anchor: '2026-11-09', every: 1, unit: 'day' as never }, 0)).toThrow();
    expect(() => scheduleDate({ anchor: '2026-02-30', every: 1, unit: 'week' }, 0)).toThrow(/invalid date/);
    expect(() => scheduleDate({ anchor: '2026-11-09', every: 1, unit: 'week' }, -1)).toThrow();
  });
});

describe('shipDate', () => {
  it('出荷できない日は次(または前)の出荷日。続けて出荷できないなら例外', () => {
    expect(shipDate('2026-03-01', shippable)).toBe('2026-03-02'); // 日曜 → 月曜
    expect(shipDate('2026-03-03', shippable)).toBe('2026-03-04'); // 臨時休業
    expect(shipDate('2026-03-01', shippable, 'previous')).toBe('2026-02-28');
    expect(shipDate('2026-03-02', shippable)).toBe('2026-03-02');
    expect(() => shipDate('2026-03-02', () => false)).toThrow(/出荷日/);
  });
});

describe('upcoming', () => {
  const plan = { anchor: '2026-01-31', every: 1, unit: 'month' as const };
  it('出荷日が from 以降の回を count 件。スキップ・一時停止は status で区別し、数には含める', () => {
    const r = upcoming(plan, '2026-02-01', 4, { isShippable: shippable, skipped: ['2026-03-31'], paused: [{ from: '2026-04-01', to: '2026-04-30' }] });
    expect(r.map((u) => [u.nominal, u.ship, u.status])).toEqual([
      ['2026-02-28', '2026-02-28', 'scheduled'], ['2026-03-31', '2026-03-31', 'skipped'], ['2026-04-30', '2026-04-30', 'paused'], ['2026-05-31', '2026-06-01', 'scheduled'],
    ]);
    expect(r[0]!.index).toBe(1);
  });
  it('名目の日が from より前でも、ずらした出荷日が from 以降なら含める(3/1 日曜 → 3/2)', () => {
    const p = { anchor: '2026-03-01', every: 1, unit: 'month' as const };
    expect(upcoming(p, '2026-03-02', 1, { isShippable: shippable })[0]).toMatchObject({ nominal: '2026-03-01', ship: '2026-03-02' });
    expect(upcoming(p, '2026-03-03', 1, { isShippable: shippable })[0]).toMatchObject({ nominal: '2026-04-01' });
  });
  it('不正な件数・逆の期間は例外', () => {
    expect(() => upcoming(plan, '2026-02-01', 0, { isShippable: shippable })).toThrow();
    expect(() => upcoming(plan, '2026-02-01', 1, { isShippable: shippable, paused: [{ from: '2026-05-01', to: '2026-04-01' }] })).toThrow(/reversed/);
  });
});

describe('canChange', () => {
  it('締切 = 出荷日の n 出荷日前の日の終わり。出荷できない日は数えない', () => {
    // 出荷 3/4(水): 3/3 は休業、3/1 は日曜。出荷日で 3 日前 → 3/2(月)=1、2/28(土)=2、2/27(金)=3
    expect(canChange('2026-03-04', '2026-02-27', { cutoffDays: 3, isShippable: shippable })).toEqual({ ok: true, deadline: '2026-02-27' });
    expect(canChange('2026-03-04', '2026-02-28', { cutoffDays: 3, isShippable: shippable }).ok).toBe(false);
    expect(canChange('2026-03-04', '2026-03-04', { cutoffDays: 0, isShippable: shippable })).toEqual({ ok: true, deadline: '2026-03-04' });
    expect(canChange('2026-03-04', '2026-03-05', { cutoffDays: 0, isShippable: shippable }).ok).toBe(false);
    expect(() => canChange('2026-03-04', '2026-02-27', { cutoffDays: -1, isShippable: shippable })).toThrow();
    expect(() => canChange('2026-03-04', '2026-02-27', { cutoffDays: 3, isShippable: () => false })).toThrow(/締切/);
  });
});

describe('tierDiscount', () => {
  const tiers = [{ from: 1, pct: 10 }, { from: 4, pct: 15 }, { from: 10, pct: 20 }];
  it('回数に応じた段。該当なしは 0。順不同でも最大の from を選ぶ', () => {
    expect([1, 3, 4, 9, 10, 99].map((n) => tierDiscount(n, tiers))).toEqual([10, 10, 15, 15, 20, 20]);
    expect(tierDiscount(5, [...tiers].reverse())).toBe(15);
    expect(tierDiscount(1, [{ from: 2, pct: 5 }])).toBe(0);
    expect(tierDiscount(3, [])).toBe(0);
    expect(() => tierDiscount(0, tiers)).toThrow();
    expect(() => tierDiscount(1, [{ from: 1, pct: 101 }])).toThrow();
    expect(() => tierDiscount(1, [{ from: 0, pct: 10 }])).toThrow();
  });
});
