import { describe, expect, it } from 'vitest';
import { PolicyError, Waitlist, cancellationFee, daysBetween } from './cancellationPolicy';

const tiers = [{ fromDaysBefore: 7, rate: 0 }, { fromDaysBefore: 3, rate: 0.3 }, { fromDaysBefore: 1, rate: 0.5 }, { fromDaysBefore: 0, rate: 1 }];

describe('cancellationFee', () => {
  it('段階: 7 日前は無料、4 日前は 30%、2 日前は 50%、当日は 100%', () => {
    expect(cancellationFee(20000, '2026-05-10', '2026-05-03', tiers)).toMatchObject({ daysBefore: 7, rate: 0, fee: 0, refund: 20000 });
    expect(cancellationFee(20000, '2026-05-10', '2026-05-06', tiers)).toMatchObject({ daysBefore: 4, rate: 0.3, fee: 6000, refund: 14000 });
    expect(cancellationFee(20000, '2026-05-10', '2026-05-08', tiers)).toMatchObject({ rate: 0.5, fee: 10000 });
    expect(cancellationFee(20000, '2026-05-10', '2026-05-10', tiers)).toMatchObject({ rate: 1, refund: 0 });
  });
  it('境界: 6 日前は 30%、3 日前も 30%、2 日前は 50%。利用日を過ぎたら最も重い率', () => {
    expect(cancellationFee(1000, '2026-05-10', '2026-05-04', tiers).rate).toBe(0.3);
    expect(cancellationFee(1000, '2026-05-10', '2026-05-07', tiers).rate).toBe(0.3);
    expect(cancellationFee(1000, '2026-05-10', '2026-05-08', tiers).rate).toBe(0.5);
    expect(cancellationFee(1000, '2026-05-10', '2026-05-12', tiers)).toMatchObject({ daysBefore: -2, rate: 1 });
  });
  it('手数料は切り捨て、返金は残り（合計が一致）。月またぎ・うるう日', () => {
    const r = cancellationFee(10001, '2026-05-10', '2026-05-06', tiers);
    expect(r.fee + r.refund).toBe(10001);
    expect(r.fee).toBe(3000);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
  });
  it('不正な入力は例外', () => {
    expect(() => cancellationFee(-1, '2026-05-10', '2026-05-01', tiers)).toThrow(PolicyError);
    expect(() => cancellationFee(100, '2026-02-30', '2026-05-01', tiers)).toThrow(PolicyError);
    expect(() => cancellationFee(100, '2026-05-10', '2026-05-01', [])).toThrow(PolicyError);
    expect(() => cancellationFee(100, '2026-05-10', '2026-05-01', [{ fromDaysBefore: 0, rate: 1.5 }])).toThrow(PolicyError);
  });
});

describe('Waitlist', () => {
  it('定員までは確定、超えたら待ち。キャンセルで先頭が繰り上がる', () => {
    const w = new Waitlist(2);
    expect(w.join('a').type).toBe('confirmed');
    expect(w.join('b').type).toBe('confirmed');
    expect(w.join('c').type).toBe('waitlisted');
    expect(w.join('d').type).toBe('waitlisted');
    expect(w.position('d')).toBe(2);
    expect(w.cancel('a')).toEqual([{ type: 'promoted', id: 'c' }]);
    expect([...w.confirmed]).toEqual(['b', 'c']);
    expect(w.position('d')).toBe(1);
  });
  it('待ちの人のキャンセルでは繰り上げは起きない。二重登録・未登録のキャンセルは例外', () => {
    const w = new Waitlist(1);
    w.join('a'); w.join('b'); w.join('c');
    expect(w.cancel('b')).toEqual([]);
    expect(w.position('c')).toBe(1);
    expect(() => w.join('a')).toThrow(PolicyError);
    expect(() => w.cancel('zzz')).toThrow(PolicyError);
  });
  it('承諾期限つき: 繰り上げ後は承諾待ちで枠を押さえ、期限切れで次の人へ', () => {
    const w = new Waitlist(1, 1000);
    w.join('a'); w.join('b'); w.join('c');
    expect(w.cancel('a', 0)).toEqual([{ type: 'promoted', id: 'b' }]);
    expect(w.confirmed.has('b')).toBe(false);
    expect(w.join('d').type).toBe('waitlisted'); // 承諾待ちが枠を押さえている
    expect(w.expire(999)).toEqual([]);
    expect(w.expire(1000)).toEqual([{ type: 'offer_expired', id: 'b' }, { type: 'promoted', id: 'c' }]);
    w.accept('c');
    expect([...w.confirmed]).toEqual(['c']);
    expect(() => w.accept('c')).toThrow(PolicyError);
  });
  it('定員が不正なら例外。待ちがいる間は新規が割り込まない', () => {
    expect(() => new Waitlist(0)).toThrow(PolicyError);
    const w = new Waitlist(1, 1000);
    w.join('a'); w.join('b');
    w.cancel('a', 0); // b は承諾待ち
    w.cancel('b', 0); // 承諾待ちのキャンセル → 枠が空く
    expect(w.join('x').type).toBe('confirmed');
  });
});
