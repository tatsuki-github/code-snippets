import { describe, expect, it } from 'vitest';
import { pickSandboxCleanup } from './sandboxScratchCleanupSelection';

const w = (id: string, expiresAt: number, over = {}) => ({ id, generation: 1, managedBy: 'ctl', expiresAt, active: false, ...over });

describe('sandboxScratchCleanupSelection', () => {
  it('期限切れで非アクティブなものを、期限の古い順に limit 件まで選ぶ', () => {
    const r = pickSandboxCleanup([w('c', 30), w('a', 10), w('b', 20), w('z', 999)], 'ctl', 100, 2);
    expect(r).toEqual([{ id: 'a', generation: 1 }, { id: 'b', generation: 1 }]);
  });
  it('使用中・期限内・他の管理者のものは選ばない（期限ちょうどは対象）', () => {
    const items = [w('active', 1, { active: true }), w('future', 101), w('other', 1, { managedBy: 'someone' }), w('edge', 100)];
    expect(pickSandboxCleanup(items, 'ctl', 100, 10)).toEqual([{ id: 'edge', generation: 1 }]);
  });
  it('期限が同じなら id 順で安定させ、世代を返す', () => {
    expect(pickSandboxCleanup([w('b', 5, { generation: 3 }), w('a', 5)], 'ctl', 10, 5)).toEqual([{ id: 'a', generation: 1 }, { id: 'b', generation: 3 }]);
  });
  it('他の管理者の壊れた行は無視するが、自分の壊れた行・id の重複は拒否する', () => {
    expect(pickSandboxCleanup([{ id: '', generation: 0, managedBy: 'x', expiresAt: 1, active: false }], 'ctl', 10, 1)).toEqual([]);
    expect(() => pickSandboxCleanup([w('a', 1, { generation: 0 })], 'ctl', 10, 1)).toThrow();
    expect(() => pickSandboxCleanup([w('a', 1), w('a', 2)], 'ctl', 10, 1)).toThrow();
    expect(() => pickSandboxCleanup([], '', 10, 1)).toThrow();
    expect(() => pickSandboxCleanup([], 'ctl', 10, 0)).toThrow();
  });
});
