import { describe, expect, it } from 'vitest';
import { bucketKey, planOlderThan, planRetention, RetentionError, selectRetention, type RetentionItem } from './fsRetention';

const day = 86_400_000;
const T = (s: string) => Date.parse(s);
const item = (s: string): RetentionItem => ({ path: `b-${s}.gz`, time: T(`${s}T03:00:00Z`) });
const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => item(new Date(T(from) + i * day).toISOString().slice(0, 10)));
const paths = (xs: { path: string }[]) => xs.map((x) => x.path.slice(2, -3));

describe('bucketKey', () => {
  it('日・月・年・ISO 週（年をまたぐ週・53 週の年）', () => {
    expect(bucketKey('daily', T('2026-03-05T10:00:00Z'))).toBe('2026-03-05');
    expect(bucketKey('monthly', T('2026-03-31T23:59:59Z'))).toBe('2026-03');
    expect(bucketKey('yearly', T('2026-12-31T23:59:59Z'))).toBe('2026');
    expect(bucketKey('weekly', T('2021-01-03T00:00:00Z'))).toBe('2020-W53'); // 日曜は前の週
    expect(bucketKey('weekly', T('2021-01-04T00:00:00Z'))).toBe('2021-W01');
    expect(bucketKey('weekly', T('2020-12-31T12:00:00Z'))).toBe('2020-W53');
    expect(bucketKey('weekly', T('2024-12-30T00:00:00Z'))).toBe('2025-W01'); // 12/30 は翌年の第 1 週
    expect(bucketKey('weekly', T('2026-03-02T00:00:00Z'))).toBe(bucketKey('weekly', T('2026-03-08T23:59:59Z'))); // 月曜〜日曜は同じ週
    expect(bucketKey('weekly', T('2026-03-02T00:00:00Z'))).not.toBe(bucketKey('weekly', T('2026-03-01T23:59:59Z')));
  });
  it('時差: 日本時間（+540 分）では日付が先に進む', () => {
    const t = T('2026-01-31T15:30:00Z'); // 日本では 2/1 0:30
    expect(bucketKey('daily', t, 540)).toBe('2026-02-01');
    expect(bucketKey('monthly', t, 540)).toBe('2026-02');
    expect(bucketKey('daily', t, 0)).toBe('2026-01-31');
  });
});

describe('selectRetention', () => {
  const now = T('2026-04-10T12:00:00Z');
  it('直近 N 個', () => {
    const r = selectRetention(days('2026-04-01', 10), { keepLast: 3 }, { now });
    expect(paths(r.keep.map((k) => k.item))).toEqual(['2026-04-10', '2026-04-09', '2026-04-08']);
    expect(r.remove).toHaveLength(7);
    expect(r.keep[0]!.reasons).toContain('直近 3 個');
  });
  it('日ごと: 日ごとの最新を N 日分（1 日に複数あれば最新の 1 つ）', () => {
    const items = [...days('2026-04-05', 6), { path: 'b-2026-04-10-late.gz', time: T('2026-04-10T20:00:00Z') }];
    const r = selectRetention(items, { daily: 3 }, { now: T('2026-04-11T00:00:00Z') });
    expect(r.keep.map((k) => k.item.path)).toEqual(['b-2026-04-10-late.gz', 'b-2026-04-09.gz', 'b-2026-04-08.gz']);
    expect(r.keep[0]!.reasons).toContain('日ごとの最新（2026-04-10）');
  });
  it('バックアップのない日は数えない（バックアップのある N 日分）', () => {
    const r = selectRetention([item('2026-04-10'), item('2026-04-01'), item('2026-03-20'), item('2026-03-01')], { daily: 3 }, { now });
    expect(paths(r.keep.map((k) => k.item))).toEqual(['2026-04-10', '2026-04-01', '2026-03-20']);
  });
  it('週・月・年ごと。1 つが複数の理由で残るときは理由がすべて付く', () => {
    const r = selectRetention(days('2025-01-01', 465), { daily: 7, weekly: 4, monthly: 6, yearly: 2 }, { now: T('2026-04-10T12:00:00Z') });
    const kept = paths(r.keep.map((k) => k.item));
    expect(kept.slice(0, 7)).toEqual(['2026-04-10', '2026-04-09', '2026-04-08', '2026-04-07', '2026-04-06', '2026-04-05', '2026-04-04']);
    expect(kept).toContain('2026-03-29'); // 3 月の最新ではなく、週の最新（日曜）
    expect(kept).toContain('2026-03-31'); // 3 月の最新
    expect(kept).toContain('2025-12-31'); // 2025 年の最新（年ごと）
    expect(kept).toContain('2025-11-30');
    expect(kept).not.toContain('2025-06-15');
    expect(r.keep.find((k) => k.item.path === 'b-2026-04-10.gz')!.reasons.length).toBeGreaterThanOrEqual(3); // 日・週・月・年のどれにも当たる
    expect(r.keep.length + r.remove.length).toBe(465);
    expect(new Set(r.keep.map((k) => k.item.path)).size).toBe(r.keep.length); // 重複して数えない
  });
  it('保持期間（keepWithinMs）・minKeep・何もかも古い場合でも最新は残る', () => {
    const old = [item('2020-01-01'), item('2020-01-02'), item('2020-01-03')];
    expect(paths(selectRetention(old, { keepWithinMs: 7 * day }, { now }).keep.map((k) => k.item))).toEqual(['2020-01-03']); // 最新 1 個は常に残る
    expect(selectRetention(old, { keepWithinMs: 7 * day, minKeep: 2 }, { now }).keep).toHaveLength(2);
    expect(selectRetention(old, { keepWithinMs: 7 * day, minKeep: 0 }, { now }).keep).toHaveLength(0);
    expect(paths(selectRetention(days('2026-04-01', 10), { keepWithinMs: 2.5 * day }, { now }).keep.map((k) => k.item))).toEqual(['2026-04-10', '2026-04-09', '2026-04-08']);
  });
  it('未来の時刻のもの（時計のずれ）は消さない', () => {
    const r = selectRetention([item('2026-04-01'), item('2026-04-02'), item('2030-01-01')], { keepLast: 1 }, { now });
    expect(paths(r.keep.map((k) => k.item)).sort()).toEqual(['2026-04-02', '2030-01-01']); // 未来のものは「直近 1 個」の枠を使わない
    expect(r.keep.find((k) => k.item.path === 'b-2030-01-01.gz')!.reasons[0]).toContain('未来');
  });
  it('時差で日の区切りが変わる（日本時間では 15:00 UTC 以降は翌日）', () => {
    const items = [{ path: 'a', time: T('2026-04-01T14:00:00Z') }, { path: 'b', time: T('2026-04-01T16:00:00Z') }];
    expect(selectRetention(items, { daily: 5 }, { now, tzOffsetMinutes: 540 }).keep.map((k) => k.item.path)).toEqual(['b', 'a']); // 日本では 4/1 と 4/2
    expect(selectRetention(items, { daily: 5, minKeep: 0 }, { now }).keep.map((k) => k.item.path)).toEqual(['b']); // UTC では同じ日 → 最新だけ
  });
  it('入力の順序に依存しない（同時刻はパスの昇順で決まる）・入力を変更しない', () => {
    const items = [item('2026-04-03'), item('2026-04-01'), { path: 'z', time: T('2026-04-03T03:00:00Z') }, item('2026-04-02')];
    const copy = JSON.stringify(items);
    const a = selectRetention(items, { keepLast: 2 }, { now });
    const b = selectRetention([...items].reverse(), { keepLast: 2 }, { now });
    expect(a.keep.map((k) => k.item.path)).toEqual(b.keep.map((k) => k.item.path));
    expect(a.keep.map((k) => k.item.path)).toEqual(['b-2026-04-03.gz', 'z']);
    expect(JSON.stringify(items)).toBe(copy);
  });
  it('不正な方針: 何も指定しない・負の数・数値でない', () => {
    expect(() => selectRetention([item('2026-04-01')], {})).toThrow(RetentionError);
    expect(() => selectRetention([item('2026-04-01')], { minKeep: 3 })).toThrow(/方針が 1 つもありません/);
    expect(() => selectRetention([item('2026-04-01')], { daily: 0 })).toThrow(RetentionError);
    expect(() => selectRetention([item('2026-04-01')], { daily: -1 })).toThrow(/0 以上/);
    expect(() => selectRetention([item('2026-04-01')], { daily: NaN })).toThrow(/0 以上/);
    expect(() => selectRetention([item('2026-04-01')], { daily: '7' as never })).toThrow(/0 以上/);
  });
  it('空の入力は空の結果', () => {
    expect(selectRetention([], { keepLast: 3 })).toEqual({ keep: [], remove: [] });
  });
});

describe('planRetention / planOlderThan', () => {
  const now = T('2026-04-10T12:00:00Z');
  it('消すものを delete にする', () => {
    const p = planRetention(days('2026-04-01', 10), { keepLast: 8 }, { now });
    expect(p.ops).toEqual([{ op: 'delete', from: 'b-2026-04-02.gz' }, { op: 'delete', from: 'b-2026-04-01.gz' }]);
  });
  it('古いファイルの整理: 期間より古いものだけ。minKeep で最新を残す', () => {
    const items = days('2026-01-01', 100);
    const p = planOlderThan(items, 30 * day, { now });
    expect(p.remove.every((i) => i.time < now - 30 * day)).toBe(true);
    expect(p.remove).toHaveLength(items.filter((i) => i.time < now - 30 * day).length);
    expect(p.ops[0]).toEqual({ op: 'delete', from: p.remove[0]!.path });
    const all = planOlderThan([item('2020-01-01'), item('2020-01-02')], day, { now, minKeep: 1 });
    expect(all.remove.map((i) => i.path)).toEqual(['b-2020-01-01.gz']); // 最新の 1 個は、古くても残す
    expect(planOlderThan([item('2026-04-10')], day, { now }).ops).toEqual([]);
    expect(() => planOlderThan([], 0)).toThrow(/0 より大きい/);
    expect(() => planOlderThan([], -5)).toThrow(RetentionError);
  });
});
