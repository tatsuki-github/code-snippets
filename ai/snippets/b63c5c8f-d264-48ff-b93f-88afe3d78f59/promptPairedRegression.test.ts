import { describe, expect, it } from 'vitest';
import { comparePromptRevisions } from './promptPairedRegression';

const r = (id: string, passed: boolean) => ({ id, passed });

describe('promptPairedRegression', () => {
  it('同じ評価ケースで、新しく通った・通らなくなったものを比べる。改善が悪化以上で重要ケースが通れば ok', () => {
    const out = comparePromptRevisions([r('a', true), r('b', false), r('c', true)], [r('a', false), r('b', true), r('c', true)], new Set(['c']));
    expect(out).toEqual({ gained: ['b'], regressed: ['a'], criticalFailures: [], ok: true });
  });
  it('悪化のほうが多ければ ng（平均の合格率が似ていても通さない）', () => {
    const out = comparePromptRevisions([r('a', true), r('b', true), r('c', false)], [r('a', false), r('b', false), r('c', true)], new Set());
    expect(out).toMatchObject({ gained: ['c'], regressed: ['a', 'b'], ok: false });
  });
  it('重要なケースが 1 つでも落ちたら、改善が多くても ng。以前から落ちている重要ケースも失敗として挙げる', () => {
    const out = comparePromptRevisions([r('a', false), r('b', false), r('c', true)], [r('a', true), r('b', true), r('c', false)], new Set(['c']));
    expect(out).toMatchObject({ criticalFailures: ['c'], ok: false });
    expect(comparePromptRevisions([r('x', false)], [r('x', false)], new Set(['x']))).toMatchObject({ criticalFailures: ['x'], ok: false });
  });
  it('変化がなければ ok', () => {
    expect(comparePromptRevisions([r('a', true)], [r('a', true)], new Set())).toEqual({ gained: [], regressed: [], criticalFailures: [], ok: true });
  });
  it('ケースの集合が違う・重要ケースが存在しない・空・重複・不正な結果は拒否する', () => {
    expect(() => comparePromptRevisions([r('a', true)], [r('b', true)], new Set())).toThrow('case sets differ');
    expect(() => comparePromptRevisions([r('a', true), r('b', true)], [r('a', true)], new Set())).toThrow('case sets differ');
    expect(() => comparePromptRevisions([r('a', true)], [r('a', true)], new Set(['zzz']))).toThrow('case sets differ');
    expect(() => comparePromptRevisions([], [], new Set())).toThrow('case sets differ');
    expect(() => comparePromptRevisions([r('a', true), r('a', true)], [r('a', true)], new Set())).toThrow('Invalid prompt eval result');
    expect(() => comparePromptRevisions([{ id: 'a', passed: 1 as never }], [r('a', true)], new Set())).toThrow(TypeError);
  });
});
