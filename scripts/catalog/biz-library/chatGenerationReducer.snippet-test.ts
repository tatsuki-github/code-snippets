import { describe, expect, it } from 'vitest';
import { reduceChatGeneration, type ChatEvent, type ChatView } from './chatGenerationReducer';

const run = (events: ChatEvent[]) => events.reduce<ChatView | null>(reduceChatGeneration, null);
const start = (generation: string): ChatEvent => ({ type: 'start', generation });
const delta = (generation: string, seq: number, text: string): ChatEvent => ({ type: 'delta', generation, seq, text });

describe('reduceChatGeneration（生成中の応答の画面状態）', () => {
  it('start → delta → done で本文がつながり complete になる', () => {
    expect(run([start('g1'), delta('g1', 1, 'こん'), delta('g1', 2, 'にちは'), { type: 'done', generation: 'g1', seq: 3 }])).toEqual({ generation: 'g1', seq: 3, status: 'complete', text: 'こんにちは' });
  });
  it('再送された古い連番は無視（二重に付けない）。同じ generation の start の再送も無視', () => {
    const v = run([start('g1'), delta('g1', 1, 'A'), delta('g1', 1, 'A'), start('g1'), delta('g1', 2, 'B')]);
    expect(v).toMatchObject({ seq: 2, text: 'AB' });
  });
  it('連番に欠けがあれば TypeError（本文が欠けたまま進めない）', () => {
    expect(() => run([start('g1'), delta('g1', 2, 'B')])).toThrow(TypeError);
    expect(() => run([start('g1'), delta('g1', 1, 'A'), delta('g1', 3, 'C')])).toThrow(TypeError);
  });
  it('別の generation（古い応答・キャンセル済み）のイベントは無視し、新しい start で切り替わる', () => {
    const v = run([start('g1'), delta('g1', 1, 'A'), start('g2'), delta('g1', 2, 'late'), delta('g2', 1, 'X')]);
    expect(v).toEqual({ generation: 'g2', seq: 1, status: 'running', text: 'X' });
  });
  it('cancel で cancelled になり、その後の delta・done は無視。完了後の cancel も無視', () => {
    const c = run([start('g1'), delta('g1', 1, 'A'), { type: 'cancel', generation: 'g1' }, delta('g1', 2, 'B'), { type: 'done', generation: 'g1', seq: 3 }]);
    expect(c).toMatchObject({ status: 'cancelled', text: 'A', seq: 1 });
    const d = run([start('g1'), { type: 'done', generation: 'g1', seq: 1 }, { type: 'cancel', generation: 'g1' }]);
    expect(d!.status).toBe('complete');
  });
  it('start の前のイベント・状態なしへの cancel は null のまま', () => {
    expect(reduceChatGeneration(null, delta('g1', 1, 'A'))).toBeNull();
    expect(reduceChatGeneration(null, { type: 'cancel', generation: 'g1' })).toBeNull();
  });
  it('入力の状態を書き換えない（純粋関数）', () => {
    const v: ChatView = { generation: 'g1', seq: 1, status: 'running', text: 'A' };
    const copy = { ...v };
    reduceChatGeneration(v, delta('g1', 2, 'B'));
    expect(v).toEqual(copy);
  });
  it('generation なし・不正な連番・不正な本文・長すぎる本文は TypeError', () => {
    expect(() => reduceChatGeneration(null, { type: 'start', generation: '' })).toThrow(TypeError);
    expect(() => run([start('g1'), delta('g1', 0, 'A')])).toThrow(TypeError);
    expect(() => run([start('g1'), delta('g1', 1.5, 'A')])).toThrow(TypeError);
    expect(() => run([start('g1'), { type: 'delta', generation: 'g1', seq: 1, text: 5 as unknown as string }])).toThrow(TypeError);
    expect(() => run([start('g1'), delta('g1', 1, 'x'.repeat(50_001))])).toThrow(TypeError);
  });
});
