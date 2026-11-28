import { describe, expect, it } from 'vitest';
import { TicketBook, TicketError, rescheduleAllowed } from './ticketBook';

function book() {
  const b = new TicketBook();
  b.add('p2', 5, '2026-09-30');
  b.add('p1', 10, '2026-06-30');
  return b;
}

describe('ticketBook', () => {
  it('期限が近い購入分から消化する（追加順に依らない）', () => {
    const b = book();
    expect(b.use(3, '2026-05-01')).toEqual([{ lotId: 'p1', n: 3 }]);
    expect(b.balance('2026-05-01')).toBe(12);
    expect(b.use(9, '2026-05-02')).toEqual([{ lotId: 'p1', n: 7 }, { lotId: 'p2', n: 2 }]);
  });
  it('期限当日までは使え、翌日から失効', () => {
    const b = book();
    expect(b.balance('2026-06-30')).toBe(15);
    expect(b.balance('2026-07-01')).toBe(5);
    expect(() => b.use(6, '2026-07-01')).toThrow(TicketError);
  });
  it('残数不足は何も消費せずに例外', () => {
    const b = book();
    expect(() => b.use(16, '2026-05-01')).toThrow(TicketError);
    expect(b.balance('2026-05-01')).toBe(15);
    expect(() => b.use(0, '2026-05-01')).toThrow(TicketError);
  });
  it('使用の取り消し: 同じ参照の分だけ戻る。無い参照は例外', () => {
    const b = book();
    b.use(12, '2026-05-01', 'r1');
    expect(b.balance('2026-05-02')).toBe(3);
    expect(b.refund('r1')).toBe(12);
    expect(b.balance('2026-05-02')).toBe(15);
    expect(() => b.refund('r1')).toThrow(TicketError);
  });
  it('まもなく失効する残数', () => {
    const b = book();
    b.use(3, '2026-05-01');
    expect(b.expiringSoon('2026-06-10', 30)).toEqual([{ lotId: 'p1', remaining: 7, expiresOn: '2026-06-30' }]);
    expect(b.expiringSoon('2026-06-10', 10)).toEqual([]);
    expect(b.expiringSoon('2026-06-10', 20)).toHaveLength(1); // 6/30 ちょうども含む
  });
  it('使い切った購入は一覧に出ない。不正な入力は例外', () => {
    const b = new TicketBook();
    b.add('x', 2, '2026-06-30');
    b.use(2, '2026-06-01');
    expect(b.expiringSoon('2026-06-02', 60)).toEqual([]);
    expect(() => b.add('x', 1, '2026-06-30')).toThrow(TicketError);
    expect(() => b.add('y', 0, '2026-06-30')).toThrow(TicketError);
    expect(() => b.add('y', 1, '2026-02-30')).toThrow(TicketError);
    expect(() => b.balance('2026/06/01')).toThrow(TicketError);
  });
  it('振替: 欠席日から windowDays 日以内。月の上限', () => {
    expect(rescheduleAllowed('2026-05-10', '2026-05-24', { windowDays: 14 })).toEqual({ ok: true, deadline: '2026-05-24' });
    expect(rescheduleAllowed('2026-05-10', '2026-05-25', { windowDays: 14 })).toEqual({ ok: false, deadline: '2026-05-24', reason: 'window_passed' });
    expect(rescheduleAllowed('2026-05-10', '2026-05-12', { windowDays: 14, usedThisMonth: 2, maxPerMonth: 2 })).toMatchObject({ ok: false, reason: 'monthly_limit' });
    expect(rescheduleAllowed('2026-05-10', '2026-05-12', { windowDays: 14, usedThisMonth: 1, maxPerMonth: 2 }).ok).toBe(true);
  });
});
