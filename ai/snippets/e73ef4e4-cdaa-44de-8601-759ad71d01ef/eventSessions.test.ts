import { describe, expect, it } from 'vitest';
import { dayIndex, funnel, retention, sessionize, type Event } from './eventSessions';

const M = 60_000;
const ev = (userId: string, minute: number, name = 'x'): Event => ({ userId, at: Date.UTC(2026, 10, 1, 0, 0) + minute * M, name });

describe('sessionize', () => {
  it('無操作が gap を超えたら区切る（ちょうど gap は同じセッション）。入力の順番は問わない', () => {
    const s = sessionize([ev('a', 40, 'b'), ev('a', 0, 'a'), ev('a', 10), ev('a', 71, 'c'), ev('b', 5)], { gapMs: 30 * M });
    expect(s.map((x) => [x.sessionId, x.events, x.durationMs / M, x.first, x.last])).toEqual([
      ['a#1', 3, 40, 'a', 'b'],
      ['b#1', 1, 0, 'x', 'x'],
      ['a#2', 1, 0, 'c', 'c'],
    ]);
  });
  it('日本時間の日付の変わり目で区切れる', () => {
    // 2026-11-01T14:50Z = 23:50 JST、15:10Z = 翌 0:10 JST
    const a = { userId: 'a', at: '2026-11-01T14:50:00Z', name: 'x' };
    const b = { userId: 'a', at: '2026-11-01T15:10:00Z', name: 'y' };
    expect(sessionize([a, b])).toHaveLength(1);
    expect(sessionize([a, b], { splitAtMidnight: true })).toHaveLength(2);
    expect(sessionize([a, b], { splitAtMidnight: true, tzOffsetMin: 0 })).toHaveLength(1);
    expect(dayIndex(Date.parse('2026-11-01T15:00:00Z')) - dayIndex(Date.parse('2026-11-01T14:59:59Z'))).toBe(1);
    expect(() => sessionize([{ userId: 'a', at: 'not a date', name: 'x' }])).toThrow(RangeError);
  });
});

describe('funnel', () => {
  const steps = [{ label: 'view', match: 'view' }, { label: 'cart', match: 'cart' }, { label: 'buy', match: (n: string) => n.startsWith('buy') }];
  it('順番どおりに期限内に通った人だけを数え、最も先まで進んだ試行を採用する', () => {
    const events = [
      ev('a', 0, 'view'), ev('a', 1, 'cart'), ev('a', 2, 'buy_card'), // 完走
      ev('b', 0, 'cart'), ev('b', 1, 'view'), // 順番が逆: view のみ
      ev('c', 0, 'view'), ev('c', 100, 'cart'), // 期限切れ: view のみ
      ev('c', 200, 'view'), ev('c', 201, 'cart'), // 2 回目の試行で cart まで
      ev('d', 0, 'other'),
    ];
    const r = funnel(events, steps, { windowMs: 60 * M });
    expect(r.map((x) => x.users)).toEqual([3, 2, 1]);
    expect(r[1]!.fromPrevious).toBeCloseTo(2 / 3);
    expect(r[2]!.fromFirst).toBeCloseTo(1 / 3);
    expect(funnel([], steps).map((x) => x.fromFirst)).toEqual([0, 0, 0]);
    expect(() => funnel([], [])).toThrow(RangeError);
  });
});

describe('retention', () => {
  it('初回の日でコホートに分け、k 日後に戻った割合', () => {
    const d = (userId: string, day: number) => ({ userId, at: Date.UTC(2026, 10, 1 + day, 3), name: 'x' }); // JST 12 時
    const r = retention([d('a', 0), d('a', 1), d('a', 3), d('b', 0), d('b', 3), d('c', 1), d('c', 2)], { periods: 4 });
    expect(r).toEqual([
      { cohort: '2026-11-01', users: 2, rates: [1, 0.5, 0, 1] },
      { cohort: '2026-11-02', users: 1, rates: [1, 1, 0, 0] },
    ]);
  });
  it('週単位は月曜始まり（日曜始まりも可）でまとめる', () => {
    // 2026-11-02 は月曜。11-01（日）と 11-02（月）は別の週
    const at = (day: number) => Date.UTC(2026, 10, day, 3);
    const events = [{ userId: 'a', at: at(1), name: 'x' }, { userId: 'a', at: at(9), name: 'x' }, { userId: 'b', at: at(2), name: 'x' }, { userId: 'b', at: at(8), name: 'x' }];
    expect(retention(events, { period: 'week', periods: 3 })).toEqual([
      { cohort: '2026-10-26', users: 1, rates: [1, 0, 1] },
      { cohort: '2026-11-02', users: 1, rates: [1, 0, 0] },
    ]);
    expect(retention(events, { period: 'week', periods: 2, weekStartsOn: 0 })).toEqual([{ cohort: '2026-11-01', users: 2, rates: [1, 1] }]); // 日曜始まりだと 2 人とも翌週に戻っている
  });
});
