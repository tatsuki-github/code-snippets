import { describe, expect, it } from 'vitest';
import { runSaga, type SagaStep } from './sagaRunner';

type Ctx = { log: string[]; id?: string };
const step = (name: string, o: { fail?: boolean; compFail?: boolean; out?: Partial<Ctx>; log?: string[] } = {}): SagaStep<Ctx> => ({
  name,
  run: async (c) => { c.log.push(`run:${name}`); if (o.fail) throw new Error(`${name} failed`); return o.out; },
  compensate: async (c) => { c.log.push(`undo:${name}`); if (o.compFail) throw new Error(`${name} undo failed`); },
});

describe('sagaRunner', () => {
  it('全ステップ成功: 補償は呼ばれず、値が次へ渡る', async () => {
    const log: string[] = [];
    const r = await runSaga<Ctx>([step('a', { out: { id: 'x' } }), { name: 'b', run: async (c) => { c.log.push(`saw:${c.id}`); } }], { log });
    expect(r).toMatchObject({ ok: true, completed: ['a', 'b'] });
    expect(log).toEqual(['run:a', 'saw:x']);
  });
  it('途中で失敗: 完了済みを逆順に補償し、失敗したステップ自体は補償しない', async () => {
    const log: string[] = [];
    const r = await runSaga<Ctx>([step('a'), step('b'), step('c', { fail: true }), step('d')], { log });
    expect(r).toMatchObject({ ok: false, failedStep: 'c', completed: ['a', 'b'], compensated: ['b', 'a'] });
    expect(log).toEqual(['run:a', 'run:b', 'run:c', 'undo:b', 'undo:a']); // d は実行されない
  });
  it('補償が失敗しても残りの補償を続け、失敗を記録する', async () => {
    const log: string[] = [];
    const r = await runSaga<Ctx>([step('a'), step('b', { compFail: true }), step('c', { fail: true })], { log });
    if (r.ok) throw new Error('unreachable');
    expect(r.compensated).toEqual(['a']);
    expect(r.compensationErrors.map((e) => e.step)).toEqual(['b']);
    expect(log).toEqual(['run:a', 'run:b', 'run:c', 'undo:b', 'undo:a']);
  });
  it('再試行: 一時的な失敗は attempts 回まで。成功すれば先へ、尽きれば補償へ', async () => {
    let n = 0;
    const flaky: SagaStep<Ctx> = { name: 'flaky', attempts: 3, run: async () => { if (++n < 3) throw new Error('temp'); } };
    expect((await runSaga<Ctx>([flaky], { log: [] })).ok).toBe(true);
    expect(n).toBe(3);
    n = -10;
    const r = await runSaga<Ctx>([step('a'), flaky], { log: [] });
    expect(r).toMatchObject({ ok: false, failedStep: 'flaky', compensated: ['a'] });
  });
  it('補償を持たないステップは飛ばす。中断シグナルで補償へ', async () => {
    const log: string[] = [];
    const plain: SagaStep<Ctx> = { name: 'plain', run: async () => {} };
    const ctl = new AbortController();
    const abort: SagaStep<Ctx> = { name: 'stop', run: async () => { ctl.abort(); } };
    const r = await runSaga<Ctx>([step('a'), plain, abort, step('z')], { log }, { signal: ctl.signal });
    expect(r).toMatchObject({ ok: false, failedStep: 'z', compensated: ['a'] });
    expect(log).not.toContain('run:z');
  });
  it('元の入力オブジェクトは書き換えない', async () => {
    const init = { log: [] as string[], id: 'orig' };
    await runSaga<Ctx>([step('a', { out: { id: 'changed' } })], init);
    expect(init.id).toBe('orig');
  });
});
