import { describe, expect, it } from 'vitest';
import { listAgentActivity } from './agentActivityView';

const ev = (run: string, generation: number, seq: number, phase: 'waiting_approval' | 'running' | 'succeeded' | 'failed', owner = 'u1') => ({ owner, run, generation, seq, phase });

describe('agentActivityView', () => {
  it('実行ごとに最新の状態だけを、新しい順に返す。承認待ちだけ確認できる', () => {
    const r = listAgentActivity('u1', [ev('a', 1, 1, 'running'), ev('a', 1, 2, 'waiting_approval'), ev('b', 1, 3, 'succeeded')]);
    expect(r).toEqual([{ run: 'b', generation: 1, phase: 'succeeded', canReview: false }, { run: 'a', generation: 1, phase: 'waiting_approval', canReview: true }]);
  });
  it('世代（再実行）が新しいほうを優先し、同じ世代では連番が大きいほう。古い通知が後から届いても戻らない', () => {
    expect(listAgentActivity('u1', [ev('a', 2, 1, 'running'), ev('a', 1, 9, 'failed')])[0]).toMatchObject({ generation: 2, phase: 'running' });
    expect(listAgentActivity('u1', [ev('a', 1, 5, 'succeeded'), ev('a', 1, 3, 'running')])[0]!.phase).toBe('succeeded');
  });
  it('他の利用者の実行は含めない', () => {
    expect(listAgentActivity('u1', [ev('x', 1, 1, 'running', 'u2')])).toEqual([]);
  });
  it('同じ世代・連番で状態が食い違えば拒否する（同じ内容の重複は可）', () => {
    expect(() => listAgentActivity('u1', [ev('a', 1, 1, 'running'), ev('a', 1, 1, 'failed')])).toThrow('Conflicting');
    expect(listAgentActivity('u1', [ev('a', 1, 1, 'running'), ev('a', 1, 1, 'running')])).toHaveLength(1);
  });
  it('不正な入力（所有者なし・世代 0・未知の状態）は拒否する', () => {
    expect(() => listAgentActivity('', [])).toThrow();
    expect(() => listAgentActivity('u1', [ev('a', 0, 1, 'running')])).toThrow('Invalid activity event');
    expect(() => listAgentActivity('u1', [ev('a', 1, 1, 'paused' as never)])).toThrow('Invalid activity event');
  });
});
