import { describe, expect, it } from 'vitest';
import { balance, dueToExpire, expireLots, expiringSoon, expiryOf, reverse, spend, type Lot } from '../scripts/catalog/biz-library/pointLedger';

const L = (id: string, grantedOn: string, expiresOn: string, points: number, remaining = points): Lot => ({ id, grantedOn, expiresOn, points, remaining });

describe('expiryOf', () => {
  it('n か月後。月末にそろえる(1/31 + 1 か月は 2/28)。toMonthEnd はその月の末日まで', () => {
    expect(expiryOf('2026-01-10', { months: 12 })).toBe('2027-01-10');
    expect(expiryOf('2026-01-10', { months: 12, toMonthEnd: true })).toBe('2027-01-31');
    expect(expiryOf('2026-01-31', { months: 1 })).toBe('2026-02-28');
    expect(expiryOf('2028-01-31', { months: 1 })).toBe('2028-02-29');
    expect(expiryOf('2026-02-28', { months: 12, toMonthEnd: true })).toBe('2027-02-28');
    expect(expiryOf('2028-02-29', { months: 12 })).toBe('2029-02-28');
    expect(() => expiryOf('2026-01-10', { months: 0 })).toThrow(RangeError);
    expect(() => expiryOf('2026-02-30', { months: 1 })).toThrow(RangeError);
  });
});

describe('balance / spend', () => {
  const lots = [L('b', '2026-06-01', '2027-06-30', 300), L('a', '2026-01-10', '2027-01-31', 500), L('c', '2026-09-01', '2027-01-31', 200)];
  it('残高は有効なロットの残りの合計。期限日までは有効、翌日に失効。付与日前は数えない', () => {
    expect(balance(lots, '2026-11-09')).toBe(1000);
    expect(balance(lots, '2027-01-31')).toBe(1000);
    expect(balance(lots, '2027-02-01')).toBe(300);
    expect(balance(lots, '2026-01-09')).toBe(0);
    expect(balance(lots, '2026-05-31')).toBe(500); // b は 6/1 付与、c は 9/1 付与でまだ。a の 500 だけ
    expect(balance(lots, '2026-06-01')).toBe(800); // 付与日当日から使える(a 500 + b 300)
  });
  it('期限の近いロットから先に使う。同じ期限は付与の早い順。足りない分はまたぐ', () => {
    const r = spend(lots, 600, '2026-11-09');
    expect(r.ok && r.allocations).toEqual([{ lotId: 'a', points: 500 }, { lotId: 'c', points: 100 }]);
    expect(r.ok && r.lots.map((l) => [l.id, l.remaining])).toEqual([['b', 300], ['a', 0], ['c', 100]]);
    expect(r.ok && balance(r.lots, '2026-11-09')).toBe(400);
    // 入力は書き換えない
    expect(lots.map((l) => l.remaining)).toEqual([300, 500, 200]);
  });
  it('失効したロットは使えない。足りなければ何も使わず不足を返す', () => {
    expect(spend(lots, 400, '2027-02-01')).toEqual({ ok: false, shortfall: 100, available: 300 });
    const r = spend(lots, 300, '2027-02-01');
    expect(r.ok && r.allocations).toEqual([{ lotId: 'b', points: 300 }]);
    expect(spend(lots, 1001, '2026-11-09')).toMatchObject({ ok: false, shortfall: 1 });
  });
  it('異常系', () => {
    expect(() => spend(lots, 0, '2026-11-09')).toThrow(RangeError);
    expect(() => spend(lots, 1.5, '2026-11-09')).toThrow(RangeError);
    expect(() => spend([L('x', '2026-01-01', '2026-12-31', 10), L('x', '2026-01-01', '2026-12-31', 10)], 1, '2026-06-01')).toThrow('duplicate lot id');
    expect(() => balance([{ ...L('x', '2026-01-01', '2026-12-31', 10), remaining: 11 }], '2026-06-01')).toThrow(RangeError);
    expect(() => balance([L('x', '2026-02-30', '2026-12-31', 10)], '2026-06-01')).toThrow(RangeError);
  });
});

describe('失効', () => {
  const lots = [L('a', '2026-01-10', '2027-01-31', 500, 300), L('b', '2026-06-01', '2027-06-30', 300), L('z', '2025-01-01', '2025-12-31', 100, 0)];
  it('期限の翌日に失効させる対象(残りのあるものだけ)と、処理後のロット', () => {
    expect(dueToExpire(lots, '2027-01-31')).toEqual([]);
    expect(dueToExpire(lots, '2027-02-01')).toEqual([{ lotId: 'a', points: 300, expiresOn: '2027-01-31' }]);
    expect(expireLots(lots, '2027-02-01').map((l) => [l.id, l.remaining])).toEqual([['a', 0], ['b', 300], ['z', 0]]);
    expect(dueToExpire(expireLots(lots, '2027-02-01'), '2027-02-01')).toEqual([]); // 2 回流しても同じ(冪等)
  });
  it('近く失効するポイントを失効日ごとに(on を含む days 日以内)', () => {
    const more = [...lots, L('c', '2026-02-01', '2027-01-31', 100)];
    expect(expiringSoon(more, '2027-01-01', 30)).toEqual([{ expiresOn: '2027-01-31', points: 400 }]);
    expect(expiringSoon(more, '2027-01-01', 29)).toEqual([]);
    expect(expiringSoon(more, '2027-01-01', 200)).toEqual([{ expiresOn: '2027-01-31', points: 400 }, { expiresOn: '2027-06-30', points: 300 }]);
    expect(() => expiringSoon(more, '2027-01-01', -1)).toThrow(RangeError);
  });
});

describe('reverse', () => {
  const rule = { months: 12, toMonthEnd: true };
  const base = [L('a', '2026-01-10', '2027-01-31', 500, 100), L('b', '2026-06-01', '2027-06-30', 300, 0)];
  it('元のロットが有効なら元のロットの残りに戻る', () => {
    const r = reverse(base, [{ lotId: 'a', points: 200 }, { lotId: 'b', points: 300 }], '2026-12-01', { expired: 'renew', rule, newLotId: 'n' });
    expect(r).toMatchObject({ restored: 500, renewed: 0, forfeited: 0 });
    expect(r.lots.map((l) => [l.id, l.remaining])).toEqual([['a', 300], ['b', 300]]);
  });
  it('失効済みなら新しい有効期限のロットで戻る(renew)。戻さない(forfeit)も選べる', () => {
    const a = reverse(base, [{ lotId: 'a', points: 100 }], '2027-02-15', { expired: 'renew', rule, newLotId: 'n1' });
    expect(a).toMatchObject({ restored: 0, renewed: 100, forfeited: 0 });
    expect(a.lots.at(-1)).toEqual({ id: 'n1', grantedOn: '2027-02-15', expiresOn: '2028-02-29', points: 100, remaining: 100 });
    const f = reverse(base, [{ lotId: 'a', points: 100 }], '2027-02-15', { expired: 'forfeit' });
    expect(f).toMatchObject({ restored: 0, renewed: 0, forfeited: 100 });
    expect(f.lots).toHaveLength(2);
    expect(base[0]!.remaining).toBe(100); // 入力は書き換えない
  });
  it('異常系: 付与を超える戻し・未知のロット・新しいロットの指定漏れ', () => {
    expect(() => reverse(base, [{ lotId: 'a', points: 401 }], '2026-12-01', { expired: 'forfeit' })).toThrow('cannot restore more');
    expect(() => reverse(base, [{ lotId: 'zz', points: 1 }], '2026-12-01', { expired: 'forfeit' })).toThrow('unknown lot');
    expect(() => reverse(base, [{ lotId: 'a', points: 100 }], '2027-02-15', { expired: 'renew' })).toThrow(RangeError);
    expect(() => reverse(base, [{ lotId: 'a', points: 100 }], '2027-02-15', { expired: 'renew', rule, newLotId: 'a' })).toThrow('duplicate lot id');
    expect(() => reverse(base, [{ lotId: 'a', points: 0 }], '2026-12-01', { expired: 'forfeit' })).toThrow(RangeError);
  });
});
