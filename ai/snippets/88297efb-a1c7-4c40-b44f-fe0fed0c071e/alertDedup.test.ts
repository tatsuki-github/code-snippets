import { describe, expect, it } from 'vitest';
import { AlertDeduper, fingerprintOf } from './alertDedup';

describe('alertDedup', () => {
  it('最初は通知、同じ指紋は抑制して回数を数える。別の指紋は別', () => {
    const d = new AlertDeduper();
    expect(d.receive({ fingerprint: 'a', at: 0 }).action).toBe('notify');
    const r = d.receive({ fingerprint: 'a', at: 1000 });
    expect(r.action).toBe('suppress');
    expect(r.state.count).toBe(2);
    expect(d.receive({ fingerprint: 'b', at: 1000 }).action).toBe('notify');
    expect(d.openAlerts()).toHaveLength(2);
  });
  it('続いている間は renotifyEvery ごとに再通知する（0 なら再通知しない）', () => {
    const d = new AlertDeduper({ renotifyEveryMs: 60_000, resolveAfterMs: 10 * 60_000 });
    d.receive({ fingerprint: 'a', at: 0 });
    expect(d.receive({ fingerprint: 'a', at: 59_999 }).action).toBe('suppress');
    expect(d.receive({ fingerprint: 'a', at: 60_000 }).action).toBe('notify');
    expect(d.receive({ fingerprint: 'a', at: 100_000 }).action).toBe('suppress');
    const never = new AlertDeduper({ renotifyEveryMs: 0 });
    never.receive({ fingerprint: 'a', at: 0 });
    expect(never.receive({ fingerprint: 'a', at: 10 * 3_600_000 }).action).toBe('reopen'); // 30 分以上空いたので別件
  });
  it('静かになったら解決。そのあと同じ指紋が来たら reopen', () => {
    const d = new AlertDeduper({ resolveAfterMs: 600_000 });
    d.receive({ fingerprint: 'a', at: 0 });
    expect(d.sweep(599_999)).toEqual([]);
    const done = d.sweep(600_000);
    expect(done.map((s) => s.fingerprint)).toEqual(['a']);
    expect(d.openAlerts()).toEqual([]);
    expect(d.receive({ fingerprint: 'a', at: 700_000 }).action).toBe('notify');
    expect(d.receive({ fingerprint: 'a', at: 700_000 + 600_000 }).action).toBe('reopen');
  });
  it('回数が escalateAtCount に達したら一度だけ escalate', () => {
    const d = new AlertDeduper({ escalateAtCount: 3, renotifyEveryMs: 0 });
    const actions = [0, 1, 2, 3, 4].map((i) => d.receive({ fingerprint: 'a', at: i * 1000 }).action);
    expect(actions).toEqual(['notify', 'suppress', 'escalate', 'suppress', 'suppress']);
  });
  it('深刻度が上がったら、抑制中でも escalate。下がっても何もしない', () => {
    const d = new AlertDeduper({ renotifyEveryMs: 0 });
    d.receive({ fingerprint: 'a', at: 0, severity: 'warning' });
    expect(d.receive({ fingerprint: 'a', at: 1, severity: 'warning' }).action).toBe('suppress');
    const up = d.receive({ fingerprint: 'a', at: 2, severity: 'critical' });
    expect(up.action).toBe('escalate');
    expect(up.state.severity).toBe('critical');
    expect(d.receive({ fingerprint: 'a', at: 3, severity: 'info' }).action).toBe('suppress');
  });
  it('指紋の作り方: キー順に依らず同じ。4 桁以上の数字と UUID は同一視し、ステータスコードは区別する', () => {
    expect(fingerprintOf({ b: 'x', a: 'y' })).toBe(fingerprintOf({ a: 'y', b: 'x' }));
    expect(fingerprintOf({ error: 'timeout after 30000ms' })).toBe(fingerprintOf({ error: 'timeout after 29871ms' }));
    expect(fingerprintOf({ error: 'user 12345 not found' })).toBe(fingerprintOf({ error: 'user 99999 not found' }));
    expect(fingerprintOf({ e: 'order 3f2b8c1e-1111-4222-8333-444455556666 failed' })).toBe(fingerprintOf({ e: 'order aaaaaaaa-1111-4222-8333-444455556666 failed' }));
    expect(fingerprintOf({ error: 'status 500' })).not.toBe(fingerprintOf({ error: 'status 404' }));
    expect(fingerprintOf({ a: undefined, b: 'x' })).toBe('b=x');
  });
});
