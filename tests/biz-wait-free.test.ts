import { describe, expect, it } from 'vitest';
import { consume, episodeAccess, fullState, nextTicketAt, refill, type TicketRule, type TicketState } from '../scripts/catalog/biz-library/waitFree';

const rule: TicketRule = { max: 2, intervalMin: 60 }; const M = 60_000; const t0 = Date.parse('2026-11-09T10:00:00+09:00');
const use = (s: TicketState, now: number, n = 1) => { const r = consume(s, now, rule, n); if (!r.ok) throw new Error('not ok'); return r.state; };

describe('チケットの回復', () => {
  it('満タンから 1 枚使うと、その時刻から回復を数え始める。1 時間で満タンに戻る。回復の途中経過は失われない', () => {
    let s = fullState(rule, t0);
    s = use(s, t0); expect(s).toEqual({ tickets: 1, since: t0 });
    expect(refill(s, t0 + 59 * M, rule)).toEqual({ tickets: 1, since: t0 });
    expect(refill(s, t0 + 60 * M, rule)).toEqual({ tickets: 2, since: t0 + 60 * M });
    // 30 分たってからもう 1 枚使っても、数え始めは動かない(先の 1 枚は t0+60 分に回復する)
    s = use(s, t0 + 30 * M); expect(s).toEqual({ tickets: 0, since: t0 });
    expect(refill(s, t0 + 60 * M, rule)).toEqual({ tickets: 1, since: t0 + 60 * M });
    expect(refill(s, t0 + 150 * M, rule)).toEqual({ tickets: 2, since: t0 + 150 * M }); // 2 枚で上限
  });
  it('端数は持ち越す: 2.5 時間たって 2 枚回復しても、次の回復は 30 分後', () => {
    const empty: TicketState = { tickets: 0, since: t0 };
    const r = refill({ tickets: 0, since: t0 }, t0 + 90 * M, { max: 5, intervalMin: 60 });
    expect(r).toEqual({ tickets: 1, since: t0 + 60 * M });
    expect(nextTicketAt(r, t0 + 90 * M, { max: 5, intervalMin: 60 })).toBe(t0 + 120 * M);
    expect(empty.tickets).toBe(0);
  });
  it('足りないときは使えず、あと何ミリ秒待つかを返す(状態は回復済みのもの)。複数枚の消費', () => {
    const empty: TicketState = { tickets: 0, since: t0 };
    expect(consume(empty, t0 + 20 * M, rule)).toEqual({ ok: false, state: empty, waitMs: 40 * M });
    expect(consume({ tickets: 1, since: t0 }, t0 + 10 * M, rule, 2)).toEqual({ ok: false, state: { tickets: 1, since: t0 }, waitMs: 50 * M });
    expect(consume(fullState(rule, t0), t0, rule, 2)).toEqual({ ok: true, state: { tickets: 0, since: t0 } });
  });
  it('満タンのときは次の回復なし(null)。時刻が戻っても増えず壊れない。不正な入力は例外', () => {
    expect(nextTicketAt(fullState(rule, t0), t0, rule)).toBeNull();
    expect(refill({ tickets: 0, since: t0 }, t0 - 5 * M, rule)).toEqual({ tickets: 0, since: t0 });
    expect(() => refill({ tickets: 3, since: t0 }, t0, rule)).toThrow(/invalid ticket state/);
    expect(() => refill({ tickets: 0, since: NaN }, t0, rule)).toThrow();
    expect(() => consume(fullState(rule, t0), t0, rule, 3)).toThrow();
    expect(() => fullState({ max: 0, intervalMin: 60 }, t0)).toThrow(); expect(() => fullState({ max: 2, intervalMin: 0 }, t0)).toThrow();
  });
});

describe('episodeAccess', () => {
  const ep = { no: 5, releasedAt: t0, priceCoins: 50 };
  const ar = { freeFirst: 3, freeAfterDays: 30 };
  it('無料の話・購入済み・チケット/レンタルの期限内は読める(期限は当日が最後ではなく、その時刻まで)', () => {
    expect(episodeAccess({ ...ep, priceCoins: 0 }, [], t0)).toEqual({ allowed: true, via: 'free' });
    expect(episodeAccess(ep, [{ kind: 'purchase' }], t0)).toEqual({ allowed: true, via: 'purchase' });
    const until = t0 + 48 * 3600_000;
    expect(episodeAccess(ep, [{ kind: 'ticket', until }], until - 1)).toEqual({ allowed: true, via: 'ticket', until });
    expect(episodeAccess(ep, [{ kind: 'ticket', until }], until)).toMatchObject({ allowed: false }); // 期限ちょうどは切れている
    expect(episodeAccess(ep, [{ kind: 'ticket', until: t0 + 1000 }, { kind: 'rental', until: t0 + 5000 }], t0)).toMatchObject({ via: 'rental', until: t0 + 5000 }); // 長いほう
  });
  it('先行無料(最初の N 話)・公開から 30 日後の無料開放・読めないときは値段と無料になる時刻', () => {
    expect(episodeAccess({ ...ep, no: 3 }, [], t0, ar)).toEqual({ allowed: true, via: 'free_first' });
    expect(episodeAccess({ ...ep, no: 4 }, [], t0, ar)).toEqual({ allowed: false, via: null, priceCoins: 50, freeAt: t0 + 30 * 86_400_000 });
    expect(episodeAccess(ep, [], t0 + 30 * 86_400_000 - 1, ar).allowed).toBe(false);
    expect(episodeAccess(ep, [], t0 + 30 * 86_400_000, ar)).toEqual({ allowed: true, via: 'free_after' });
    expect(episodeAccess(ep, [], t0)).toEqual({ allowed: false, via: null, priceCoins: 50 }); // 無料開放なし
  });
  it('不正な話・無料開放の日数は例外', () => {
    expect(() => episodeAccess({ no: 0, releasedAt: t0, priceCoins: 1 }, [], t0)).toThrow();
    expect(() => episodeAccess({ ...ep, priceCoins: -1 }, [], t0)).toThrow();
    expect(() => episodeAccess(ep, [], t0, { freeAfterDays: -1 })).toThrow();
  });
});
