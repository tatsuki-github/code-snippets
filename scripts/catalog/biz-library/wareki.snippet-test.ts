
import { describe, expect, it } from 'vitest';
import { fromWareki, toWareki } from './wareki';

describe('wareki', () => {
  it('西暦→和暦（元号の境目・元年）', () => {
    expect(toWareki('2019-05-01').text).toBe('令和元年5月1日');
    expect(toWareki('2019-04-30').text).toBe('平成31年4月30日');
    expect(toWareki('1989-01-08').text).toBe('平成元年1月8日');
    expect(toWareki('1989-01-07').text).toBe('昭和64年1月7日');
    expect(toWareki('1926-12-25').text).toBe('昭和元年12月25日');
    expect(toWareki('1912-07-29').text).toBe('明治45年7月29日');
    expect(toWareki('2026-05-01')).toMatchObject({ era: '令和', abbr: 'R', year: 8 });
    expect(() => toWareki('1872-12-31')).toThrow();
    expect(() => toWareki('2026-02-30')).toThrow();
    expect(() => toWareki('20260101')).toThrow();
  });
  it('和暦→西暦（表記ゆれ・全角・範囲外の拒否）', () => {
    expect(fromWareki('令和6年5月1日')).toBe('2024-05-01');
    expect(fromWareki('R6.5.1')).toBe('2024-05-01');
    expect(fromWareki('平成元年1月8日')).toBe('1989-01-08');
    expect(fromWareki('H1/1/8')).toBe('1989-01-08');
    expect(fromWareki('昭和６４年１月７日')).toBe('1989-01-07');
    expect(fromWareki('令和元年5月1日')).toBe('2019-05-01');
    expect(() => fromWareki('令和元年4月30日')).toThrow(/outside/);
    expect(() => fromWareki('平成31年5月1日')).toThrow(/outside/);
    expect(() => fromWareki('昭和64年1月8日')).toThrow(/outside/);
    expect(() => fromWareki('令和6年2月30日')).toThrow();
    expect(() => fromWareki('西暦2024年')).toThrow();
  });
  it('往復変換が一致する', () => {
    for (const d of ['1873-01-01', '1912-07-30', '1926-12-25', '1989-01-08', '2019-05-01', '2024-02-29', '2099-12-31']) expect(fromWareki(toWareki(d).text)).toBe(d);
  });
});
