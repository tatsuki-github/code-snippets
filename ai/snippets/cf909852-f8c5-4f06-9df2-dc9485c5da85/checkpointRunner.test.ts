import { describe, expect, it } from 'vitest';
import { MemoryCheckpointStore, runWithCheckpoint } from './checkpointRunner';

const items = Array.from({ length: 10 }, (_, i) => ({ id: `i${i}` }));
const base = (store = new MemoryCheckpointStore()) => ({ id: (x: { id: string }) => x.id, store });

describe('checkpointRunner', () => {
  it('全件を処理して記録する。再実行は全部スキップ', async () => {
    const o = base();
    const seen: string[] = [];
    const r1 = await runWithCheckpoint(items, { ...o, process: async (x) => { seen.push(x.id); } });
    expect(r1).toMatchObject({ total: 10, succeeded: 10, skipped: 0, aborted: false });
    const r2 = await runWithCheckpoint(items, { ...o, process: async (x) => { seen.push(x.id); } });
    expect(r2).toMatchObject({ succeeded: 0, skipped: 10 });
    expect(seen).toHaveLength(10);
  });
  it('途中で失敗した項目だけ、再実行で処理される（他は止まらない）', async () => {
    const o = base();
    let failing = true;
    const process = async (x: { id: string }) => { if (failing && x.id === 'i3') throw new Error('一時障害'); };
    const r1 = await runWithCheckpoint(items, { ...o, process });
    expect(r1.succeeded).toBe(9);
    expect(r1.failed).toHaveLength(1);
    expect(r1.failed[0]!.item.id).toBe('i3');
    failing = false;
    const r2 = await runWithCheckpoint(items, { ...o, process });
    expect(r2).toMatchObject({ succeeded: 1, skipped: 9, failed: [] });
  });
  it('同時実行数を超えない', async () => {
    let cur = 0, max = 0;
    await runWithCheckpoint(items, { ...base(), concurrency: 3, process: async () => { cur++; max = Math.max(max, cur); await new Promise((r) => setTimeout(r, 5)); cur--; } });
    expect(max).toBe(3);
  });
  it('連続失敗が続いたら中断する（成功が挟まればリセット）', async () => {
    const r = await runWithCheckpoint(items, { ...base(), concurrency: 1, stopAfterConsecutiveFailures: 3, process: async () => { throw new Error('x'); } });
    expect(r.aborted).toBe(true);
    expect(r.failed).toHaveLength(3);
    const alt = await runWithCheckpoint(items, { ...base(), concurrency: 1, stopAfterConsecutiveFailures: 2, process: async (x) => { if (Number(x.id.slice(1)) % 2 === 0) throw new Error('x'); } });
    expect(alt.aborted).toBe(false);
    expect(alt.failed).toHaveLength(5);
  });
  it('AbortSignal で止められ、再開できる', async () => {
    const o = base();
    const ctl = new AbortController();
    let n = 0;
    const r1 = await runWithCheckpoint(items, { ...o, concurrency: 1, signal: ctl.signal, process: async () => { if (++n === 4) ctl.abort(); } });
    expect(r1.aborted).toBe(true);
    expect(r1.succeeded).toBe(4);
    const r2 = await runWithCheckpoint(items, { ...o, process: async () => {} });
    expect(r2).toMatchObject({ succeeded: 6, skipped: 4, aborted: false });
  });
  it('進捗の通知。id の重複は例外。空の入力', async () => {
    const prog: number[] = [];
    await runWithCheckpoint(items, { ...base(), concurrency: 1, process: async () => {}, onProgress: (p) => prog.push(p.done) });
    expect(prog).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    await expect(runWithCheckpoint([{ id: 'a' }, { id: 'a' }], { ...base(), process: async () => {} })).rejects.toThrow('重複');
    expect(await runWithCheckpoint([], { ...base(), process: async () => {} })).toMatchObject({ total: 0, succeeded: 0 });
  });
});
