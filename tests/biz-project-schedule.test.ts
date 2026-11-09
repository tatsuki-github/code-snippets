import { describe, expect, it } from 'vitest';
import { addWorkdays, calendar, delayImpact, schedule, type Task } from '../scripts/catalog/biz-library/projectSchedule';

const make = (closed: string[] = []) => (d: string) => { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); return w !== 0 && w !== 6 && !closed.includes(d); };
const wd = make();

describe('calendar / addWorkdays', () => {
  it('土日を飛ばす。n=0 は当日が休みなら次の稼働日', () => {
    expect(addWorkdays('2026-11-13', 1, wd)).toBe('2026-11-16'); // 金 + 1 稼働日 = 月
    expect(addWorkdays('2026-11-14', 0, wd)).toBe('2026-11-16'); // 土 → 月
    expect(calendar('2026-11-09', wd).indexOnOrAfter('2026-11-14')).toBe(5); // 月火水木金 = 0..4。土の次の稼働日は 5 番目(月)
    expect(calendar('2026-11-09', wd).indexOnOrBefore('2026-11-14')).toBe(4);
    expect(calendar('2026-11-09', wd).indexOnOrBefore('2026-11-01')).toBe(-1);
  });
  it('休工日が続きすぎて稼働日が見つからなければ例外(無限ループしない)', () => {
    expect(() => addWorkdays('2026-11-09', 0, () => false)).toThrow(/稼働日が見つかりません/);
  });
});

describe('schedule', () => {
  const tasks: Task[] = [
    { id: 'A', days: 5 }, { id: 'B', days: 3, needs: ['A'] }, { id: 'C', days: 4, needs: ['A'] },
    { id: 'D', days: 1, needs: ['B', 'C'] },
  ];
  it('前進計算・後退計算: 長いほうの経路がクリティカル、短いほうに余裕', () => {
    const p = schedule(tasks, { start: '2026-11-09', isWorkday: wd });
    const by = Object.fromEntries(p.tasks.map((t) => [t.id, t]));
    expect(by.A).toMatchObject({ start: '2026-11-09', end: '2026-11-13', float: 0, critical: true });
    expect(by.C).toMatchObject({ start: '2026-11-16', end: '2026-11-19', float: 0, critical: true });
    expect(by.B).toMatchObject({ start: '2026-11-16', end: '2026-11-18', float: 1, critical: false });
    expect(by.D).toMatchObject({ start: '2026-11-20', end: '2026-11-20' });
    expect(p).toMatchObject({ start: '2026-11-09', end: '2026-11-20' });
    expect(p.criticalPath).toEqual(['A', 'C', 'D']);
  });
  it('休工日(祝日・雨天)は稼働日に数えない。lag は先行の終了の後に空ける。マイルストーンは日数 0', () => {
    const p = schedule([{ id: 'A', days: 2 }, { id: 'M', days: 0, needs: [{ id: 'A', lag: 3 }] }], { start: '2026-11-19', isWorkday: make(['2026-11-23']) });
    expect(p.tasks[0]).toMatchObject({ start: '2026-11-19', end: '2026-11-20' });
    // 11/20 の後 3 稼働日あける: 11/24(火)・25・26 → 11/27 が着手日。11/23 は祝日
    expect(p.tasks[1]).toMatchObject({ start: '2026-11-27', end: '2026-11-27', days: 0 });
  });
  it('notBefore より前には着手しない(資材の納入日)。開始日が休みでも最初の稼働日へ', () => {
    const p = schedule([{ id: 'A', days: 1, notBefore: '2026-11-14' }], { start: '2026-11-09', isWorkday: wd });
    expect(p.tasks[0]!.start).toBe('2026-11-16');
  });
  it('期限があれば余裕は期限に対して。期限を過ぎる計画は lateBy が正で、余裕が負になる', () => {
    const ok = schedule(tasks, { start: '2026-11-09', isWorkday: wd, deadline: '2026-11-27' });
    expect(ok.lateBy).toBe(-5); // 11/20 完了で、期限 11/27 まで稼働日 5 日の余裕
    expect(ok.tasks.find((t) => t.id === 'A')!.float).toBe(5);
    const late = schedule(tasks, { start: '2026-11-09', isWorkday: wd, deadline: '2026-11-18' });
    expect(late.lateBy).toBe(2);
    expect(late.tasks.find((t) => t.id === 'A')!.float).toBe(-2);
    expect(late.criticalPath).toEqual(['A', 'C', 'D']);
  });
  it('入力の誤りは例外: 循環(経路つき)・未定義の先行・重複・自己依存・不正な日数・空', () => {
    const o = { start: '2026-11-09', isWorkday: wd };
    expect(() => schedule([{ id: 'A', days: 1, needs: ['B'] }, { id: 'B', days: 1, needs: ['A'] }], o)).toThrow(/A → B → A|B → A → B/);
    expect(() => schedule([{ id: 'A', days: 1, needs: ['Z'] }], o)).toThrow(/未定義/);
    expect(() => schedule([{ id: 'A', days: 1 }, { id: 'A', days: 1 }], o)).toThrow(/重複/);
    expect(() => schedule([{ id: 'A', days: 1, needs: ['A'] }], o)).toThrow(/自分自身/);
    expect(() => schedule([{ id: 'A', days: 1.5 }], o)).toThrow();
    expect(() => schedule([{ id: 'A', days: -1 }], o)).toThrow();
    expect(() => schedule([], o)).toThrow();
    expect(() => schedule([{ id: 'A', days: 1 }], { ...o, start: '2026-02-30' })).toThrow(/invalid date/);
  });
});

describe('delayImpact', () => {
  const tasks: Task[] = [{ id: 'A', days: 5 }, { id: 'B', days: 3, needs: ['A'] }, { id: 'C', days: 4, needs: ['A'] }, { id: 'D', days: 1, needs: ['B', 'C'] }];
  const o = { start: '2026-11-09', isWorkday: wd };
  it('余裕の範囲の遅れは全体に影響しない。余裕を超えると全体が遅れ、クリティカルが入れ替わる', () => {
    const small = delayImpact(tasks, o, 'B', 1);
    expect(small).toMatchObject({ endBefore: '2026-11-20', endAfter: '2026-11-20', slipWorkdays: 0 });
    expect(small.newlyCritical).toEqual(['B']); // 余裕を使い切って B もクリティカルに
    const big = delayImpact(tasks, o, 'B', 3); // B は 6 日で 11/23 に終わる。余裕 1 日を引いて全体は 2 日遅れ
    expect(big).toMatchObject({ endAfter: '2026-11-24', slipWorkdays: 2 });
    expect(big.moved).toContain('D');
    expect(() => delayImpact(tasks, o, 'Z', 1)).toThrow();
  });
});
