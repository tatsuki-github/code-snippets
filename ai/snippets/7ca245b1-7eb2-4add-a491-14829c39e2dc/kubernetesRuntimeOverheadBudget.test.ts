import { describe, expect, it } from 'vitest';
import { sandboxPodCapacity } from './kubernetesRuntimeOverheadBudget';

describe('kubernetesRuntimeOverheadBudget', () => {
  it('Pod の要求は、コンテナの合計に実行環境のオーバーヘッドを足し、空きから同時に動かせる数を求める', () => {
    const r = sandboxPodCapacity([{ millicpu: 250, memoryMiB: 256 }, { millicpu: 250, memoryMiB: 128 }], { millicpu: 100, memoryMiB: 128 }, { millicpu: 3000, memoryMiB: 4096, pods: 100 });
    expect(r).toEqual({ perPod: { millicpu: 600, memoryMiB: 512 }, parallel: 5 }); // CPU: 3000/600=5、メモリ: 4096/512=8
  });
  it('CPU・メモリ・Pod 数のうち最も厳しい制約で決まる（切り捨て）', () => {
    const c = [{ millicpu: 100, memoryMiB: 100 }];
    const o = { millicpu: 0, memoryMiB: 0 };
    expect(sandboxPodCapacity(c, o, { millicpu: 10_000, memoryMiB: 250, pods: 100 }).parallel).toBe(2);
    expect(sandboxPodCapacity(c, o, { millicpu: 10_000, memoryMiB: 10_000, pods: 3 }).parallel).toBe(3);
    expect(sandboxPodCapacity(c, o, { millicpu: 99, memoryMiB: 10_000, pods: 3 }).parallel).toBe(0);
  });
  it('オーバーヘッドを無視しない（無視すると過大に見積もる）', () => {
    const c = [{ millicpu: 500, memoryMiB: 500 }];
    const avail = { millicpu: 2000, memoryMiB: 2000, pods: 10 };
    expect(sandboxPodCapacity(c, { millicpu: 0, memoryMiB: 0 }, avail).parallel).toBe(4);
    expect(sandboxPodCapacity(c, { millicpu: 500, memoryMiB: 500 }, avail).parallel).toBe(2);
  });
  it('コンテナなし・負数や小数・合計が 0 の要求は拒否する', () => {
    const ok = { millicpu: 1, memoryMiB: 1, pods: 1 };
    expect(() => sandboxPodCapacity([], { millicpu: 1, memoryMiB: 1 }, ok)).toThrow(RangeError);
    expect(() => sandboxPodCapacity([{ millicpu: -1, memoryMiB: 1 }], { millicpu: 0, memoryMiB: 0 }, ok)).toThrow(RangeError);
    expect(() => sandboxPodCapacity([{ millicpu: 1.5, memoryMiB: 1 }], { millicpu: 0, memoryMiB: 0 }, ok)).toThrow(RangeError);
    expect(() => sandboxPodCapacity([{ millicpu: 0, memoryMiB: 5 }], { millicpu: 0, memoryMiB: 0 }, ok)).toThrow(RangeError);
    expect(() => sandboxPodCapacity([{ millicpu: 1, memoryMiB: 1 }], { millicpu: 0, memoryMiB: 0 }, { ...ok, pods: -1 })).toThrow(RangeError);
  });
});
