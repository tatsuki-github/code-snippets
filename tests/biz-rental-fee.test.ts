import { describe, expect, it } from 'vitest';
import { billableDays, rentalCharge, rentalFee } from '../scripts/catalog/biz-library/rentalFee';

const T = { dailyRate: 1000, blocks: [{ days: 6, rate: 5000, label: '週額' }, { days: 26, rate: 18000, label: '月額' }] };
const noSunday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0;

describe('billableDays', () => {
  it('貸出日・返却日を含めて数える。当日返却は 1 日。除外日は数えない', () => {
    expect(billableDays('2026-11-02', '2026-11-02')).toEqual({ span: 1, billable: 1 });
    expect(billableDays('2026-11-02', '2026-11-08')).toEqual({ span: 7, billable: 7 }); // 月〜日
    expect(billableDays('2026-11-02', '2026-11-08', noSunday)).toEqual({ span: 7, billable: 6 });
    expect(billableDays('2026-11-08', '2026-11-08', noSunday)).toEqual({ span: 1, billable: 0 }); // 日曜だけ
    expect(billableDays('2026-12-30', '2027-01-02', (d) => d >= '2026-12-30' && d <= '2027-01-03')).toEqual({ span: 4, billable: 0 });
  });
  it('異常系', () => {
    expect(() => billableDays('2026-11-03', '2026-11-02')).toThrow(RangeError);
    expect(() => billableDays('2026-02-30', '2026-03-02')).toThrow(RangeError);
  });
});

describe('rentalFee', () => {
  it('日額 / 週額 / 月額の最も安い組み合わせ。週額のほうが安ければ 5 日でも週額', () => {
    expect(rentalFee(0, T).fee).toBe(0);
    expect(rentalFee(1, T).fee).toBe(1000);
    expect(rentalFee(4, T).fee).toBe(4000);
    expect(rentalFee(5, T).fee).toBe(5000); // 日額 5 日 = 5000、週額 = 5000(同額)
    expect(rentalFee(6, T).fee).toBe(5000);
    expect(rentalFee(7, T).fee).toBe(6000); // 週額 + 日額 1
    expect(rentalFee(12, T).fee).toBe(10000);
    expect(rentalFee(24, T).fee).toBe(18000); // 週額 4 つ(20000)より月額 1 つのほうが安い
    expect(rentalFee(26, T).fee).toBe(18000);
    expect(rentalFee(27, T).fee).toBe(19000);
    expect(rentalFee(52, T).fee).toBe(36000);
  });
  it('内訳: 月額・週額・日額の件数と金額', () => {
    const r = rentalFee(33, T); // 月額 1 + 週額 1 + 日額 1
    expect(r.fee).toBe(18000 + 5000 + 1000);
    expect(r.lines).toEqual([{ kind: 'block', label: '月額', count: 1, amount: 18000 }, { kind: 'block', label: '週額', count: 1, amount: 5000 }, { kind: 'day', label: '日額', count: 1, amount: 1000 }]);
    expect(rentalFee(3, T).lines).toEqual([{ kind: 'day', label: '日額', count: 3, amount: 3000 }]);
    expect(rentalFee(0, T).lines).toEqual([]);
  });
  it('週額が日額 5 日分より安いなら、5 日でも週額(半端な日にブロックを使う)', () => {
    const cheap = { dailyRate: 1000, blocks: [{ days: 6, rate: 4000 }] };
    expect(rentalFee(5, cheap).fee).toBe(4000);
    expect(rentalFee(4, cheap).fee).toBe(4000);
    expect(rentalFee(3, cheap).fee).toBe(3000);
  });
  it('最低課金日数。ブロックなしは日額だけ', () => {
    expect(rentalFee(1, { dailyRate: 1000, minDays: 3 }).fee).toBe(3000);
    expect(rentalFee(5, { dailyRate: 1000, minDays: 3 }).fee).toBe(5000);
    expect(rentalFee(0, { dailyRate: 1000, minDays: 3 }).fee).toBe(0);
    expect(rentalFee(10, { dailyRate: 700 }).fee).toBe(7000);
  });
  it('異常系', () => {
    expect(() => rentalFee(-1, T)).toThrow(RangeError);
    expect(() => rentalFee(1.5, T)).toThrow(RangeError);
    expect(() => rentalFee(1, { dailyRate: -1 })).toThrow(RangeError);
    expect(() => rentalFee(1, { dailyRate: 1, blocks: [{ days: 1, rate: 1 }] })).toThrow(RangeError);
    expect(() => rentalFee(1, { dailyRate: 1, minDays: 0 })).toThrow(RangeError);
    expect(() => rentalFee(1, { dailyRate: 1, overdueMultiplier: 0.5 })).toThrow(RangeError);
  });
});

describe('rentalCharge', () => {
  it('日曜を除く 2 週間は週額 2 つ(日曜を除くと 12 課金日)', () => {
    const r = rentalCharge({ outOn: '2026-11-02', returnOn: '2026-11-14' }, T, noSunday);
    expect(r).toMatchObject({ billableDays: 12, rental: 10000, overdue: 0, total: 10000, overdueDays: 0 });
  });
  it('予定の返却日を過ぎた分は、課金日だけ日額 × 1.5 の延滞料', () => {
    // 予定 11/14(土)、実際は 11/20(金): 11/15(日)は除外、11/16〜11/20 の 5 日が延滞
    const r = rentalCharge({ outOn: '2026-11-02', returnOn: '2026-11-20', plannedReturnOn: '2026-11-14' }, T, noSunday);
    expect(r).toMatchObject({ rental: 10000, overdueDays: 5, overdue: 7500, total: 17500 });
    expect(rentalCharge({ outOn: '2026-11-02', returnOn: '2026-11-20', plannedReturnOn: '2026-11-14' }, { ...T, overdueMultiplier: 2 }, noSunday).overdue).toBe(10000);
  });
  it('予定より早い返却は実際の日数。予定が貸出日より前・返却が貸出日より前は例外', () => {
    expect(rentalCharge({ outOn: '2026-11-02', returnOn: '2026-11-04', plannedReturnOn: '2026-11-14' }, T, noSunday)).toMatchObject({ billableDays: 3, rental: 3000, overdue: 0 });
    expect(() => rentalCharge({ outOn: '2026-11-02', returnOn: '2026-11-01' }, T)).toThrow(RangeError);
    expect(() => rentalCharge({ outOn: '2026-11-05', returnOn: '2026-11-10', plannedReturnOn: '2026-11-01' }, T)).toThrow(RangeError);
  });
});
