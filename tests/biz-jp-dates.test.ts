import { describe, expect, it } from 'vitest';
import { addMonths, toJstDate } from '../scripts/catalog/biz-library/jpHolidays';

describe('jpHolidays: addMonths / toJstDate', () => {
  it('同じ日が無い月は月末にそろえる(閏年を含む)。負数で前の月', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2026-11-15', 14)).toBe('2028-01-15');
    expect(addMonths('2026-05-31', 0)).toBe('2026-05-31');
    expect(addMonths('2026-08-31', 12)).toBe('2027-08-31');
  });
  it('不正な日付・小数は例外', () => {
    expect(() => addMonths('2026-02-30', 1)).toThrow(RangeError);
    expect(() => addMonths('2026-02-01', 1.5)).toThrow(RangeError);
  });
  it('toJstDate は日本時間の日付(UTC 15:00 以降は翌日)', () => {
    expect(toJstDate(new Date('2026-11-08T14:59:59Z'))).toBe('2026-11-08');
    expect(toJstDate(new Date('2026-11-08T15:00:00Z'))).toBe('2026-11-09');
  });
});
