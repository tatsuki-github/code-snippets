import { describe, expect, it } from 'vitest';
import { emptyState, flush, process, windowStart, type Event, type State } from '../scripts/catalog/biz-library/windowAgg';

const o = { windowMs: 60_000, latenessMs: 30_000 };
const E = (id: string, mmss: string, value = 1, key = 'k'): Event => ({ id, at: `2026-11-09T10:${mmss}Z`, key, value });
const iso = (ms: number) => new Date(ms).toISOString().slice(11, 19);

describe('windowStart', () => {
  it('固定幅の窓。負の時刻・オフセット(日本時間の日)', () => {
    expect(windowStart(125_000, { windowMs: 60_000 })).toBe(120_000);
    expect(windowStart(-1, { windowMs: 60_000 })).toBe(-60_000);
    // 日本時間の 0 時区切り: UTC 2026-11-08T15:00:00Z が日本時間の 11/9 0:00
    const day = 86_400_000;
    const jst = { windowMs: day, offsetMs: 9 * 3_600_000 };
    expect(new Date(windowStart(Date.parse('2026-11-09T14:59:59Z'), jst)).toISOString()).toBe('2026-11-08T15:00:00.000Z');
    expect(new Date(windowStart(Date.parse('2026-11-09T15:00:00Z'), jst)).toISOString()).toBe('2026-11-09T15:00:00.000Z');
  });
});

describe('process', () => {
  it('窓は終わりがウォーターマーク(最大時刻 − 遅れ)以下で確定する。それまでは state に残る', () => {
    let r = process(emptyState(), [E('a', '00:10', 5), E('b', '00:50', 7)], o);
    expect(r.closed).toEqual([]);
    expect(Object.keys(r.state.open)).toHaveLength(1);
    r = process(r.state, [E('c', '01:29')], o); // ウォーターマーク 00:59 → まだ
    expect(r.closed).toEqual([]);
    r = process(r.state, [E('d', '01:30')], o); // ウォーターマーク 01:00 → 10:00 の窓が確定
    expect(r.closed).toEqual([{ key: 'k', start: Date.parse('2026-11-09T10:00:00Z'), end: Date.parse('2026-11-09T10:01:00Z'), count: 2, sum: 12, min: 5, max: 7 }]);
  });
  it('到着順が前後しても、遅れの許容の範囲なら正しい窓に入る', () => {
    const r = process(emptyState(), [E('b', '01:10'), E('a', '00:45'), E('c', '00:59')], o);
    const f = flush(r.state).closed.concat(r.closed);
    expect(f.map((c) => [iso(c.start), c.count]).sort()).toEqual([['10:00:00', 2], ['10:01:00', 1]]);
  });
  it('確定した窓のイベントは late として返す(捨てずに補正できる)。新しい窓は受ける', () => {
    let r = process(emptyState(), [E('a', '00:10'), E('z', '01:40')], o);
    expect(r.closed).toHaveLength(1);
    r = process(r.state, [E('late', '00:30'), E('ok', '01:50')], o);
    expect(r.late.map((e) => e.id)).toEqual(['late']);
    expect(r.closed).toEqual([]);
  });
  it('同じ id は 1 回だけ数える(未確定の窓の中)。別のキーは別に数える', () => {
    const r = process(emptyState(), [E('a', '00:10', 1, 'x'), E('a', '00:10', 1, 'x'), E('a', '00:10', 1, 'y')], o);
    expect(r.duplicates).toHaveLength(1);
    const f = flush(r.state).closed;
    expect(f.map((c) => [c.key, c.count])).toEqual([['x', 1], ['y', 1]]);
  });
  it('state を JSON にして保存し、バッチをまたいで続けても、1 回で処理した結果と同じ', () => {
    const events = Array.from({ length: 40 }, (_, i) => E(`e${i}`, `${String(Math.floor(i * 7 / 60)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}`, i));
    const once = process(emptyState(), events, o);
    let st: State = emptyState(); const closed = [] as ReturnType<typeof process>['closed'];
    for (let i = 0; i < events.length; i += 9) {
      const r = process(JSON.parse(JSON.stringify(st)) as State, events.slice(i, i + 9), o);
      st = r.state; closed.push(...r.closed);
    }
    expect(closed).toEqual(once.closed);
    expect(flush(st).closed).toEqual(flush(once.state).closed);
  });
  it('入力の state は書き換えない。不正なイベントは invalid に分ける(処理は続く)', () => {
    const s0 = process(emptyState(), [E('a', '00:10')], o).state;
    const copy = JSON.stringify(s0);
    const r = process(s0, [{ id: 'x', at: 'not-a-date', key: 'k', value: 1 }, { id: 'y', at: '2026-11-09T10:00:20', key: 'k', value: 1 }, { id: 'z', at: '2026-11-09T10:00:20Z', key: 'k', value: NaN }, E('ok', '00:20')], o);
    expect(JSON.stringify(s0)).toBe(copy);
    expect(r.invalid.map((i) => i.event.id)).toEqual(['x', 'y', 'z']);
    expect(Object.values(r.state.open)[0]!.count).toBe(2);
  });
  it('遅れ 0 なら、次の窓のイベントが来た時点で前の窓を確定。異常な設定は例外', () => {
    const r = process(emptyState(), [E('a', '00:10'), E('b', '01:00')], { windowMs: 60_000, latenessMs: 0 });
    expect(r.closed).toHaveLength(1);
    expect(() => process(emptyState(), [], { windowMs: 0, latenessMs: 0 })).toThrow(RangeError);
    expect(() => process(emptyState(), [], { windowMs: 1, latenessMs: -1 })).toThrow(RangeError);
    expect(() => process(emptyState(), [], { windowMs: 1, latenessMs: 0, offsetMs: 0.5 })).toThrow(RangeError);
  });
});

describe('flush', () => {
  it('未確定の窓をすべて確定する。窓・キーの順に並ぶ', () => {
    const r = process(emptyState(), [E('a', '01:10', 1, 'b'), E('b', '00:10', 1, 'b'), E('c', '00:20', 1, 'a')], o);
    const f = flush(r.state);
    expect(f.closed.map((c) => `${iso(c.start)}${c.key}`)).toEqual(['10:00:00a', '10:00:00b', '10:01:00b']);
    expect(f.state.open).toEqual({});
  });
});
