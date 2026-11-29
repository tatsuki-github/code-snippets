import { describe, expect, it } from 'vitest';
import { simulateBacnetPriorities } from './bacnetPrioritySimulation';

const empty = Array<number | null>(16).fill(null);

describe('bacnetPrioritySimulation', () => {
  it('番号の小さい（優先度の高い）スロットの値が有効になる', () => {
    const r = simulateBacnetPriorities(empty, 20, [{ priority: 8, value: 24 }, { priority: 10, value: 18 }, { priority: 3, value: 30 }]);
    expect(r).toEqual([{ priority: 8, value: 24 }, { priority: 8, value: 24 }, { priority: 3, value: 30 }]);
  });
  it('null で解放すると、次に優先度の高い値に戻り、全部空なら既定値になる', () => {
    const r = simulateBacnetPriorities(empty, 20, [{ priority: 8, value: 24 }, { priority: 10, value: 18 }, { priority: 8, value: null }, { priority: 10, value: null }]);
    expect(r.slice(2)).toEqual([{ priority: 10, value: 18 }, { priority: null, value: 20 }]);
  });
  it('初期状態のスロットも考慮し、入力の配列は変更しない', () => {
    const init = [...empty]; init[15] = 5;
    expect(simulateBacnetPriorities(init, 0, [])).toEqual([]);
    expect(simulateBacnetPriorities(init, 0, [{ priority: 1, value: 9 }])[0]).toEqual({ priority: 1, value: 9 });
    expect(init[0]).toBeNull();
  });
  it('0 は有効な値（null と区別する）', () => {
    expect(simulateBacnetPriorities(empty, 20, [{ priority: 5, value: 0 }])).toEqual([{ priority: 5, value: 0 }]);
  });
  it('優先度 6（最小オン・オフ）・範囲外・NaN・配列長の誤りは拒否する', () => {
    expect(() => simulateBacnetPriorities(empty, 20, [{ priority: 6, value: 1 }])).toThrow(TypeError);
    expect(() => simulateBacnetPriorities(empty, 20, [{ priority: 17, value: 1 }])).toThrow(TypeError);
    expect(() => simulateBacnetPriorities(empty, 20, [{ priority: 1, value: NaN }])).toThrow(TypeError);
    expect(() => simulateBacnetPriorities(empty.slice(1), 20, [])).toThrow(TypeError);
  });
});
