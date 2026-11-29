import { describe, expect, it } from 'vitest';
import { sandboxPreviewReady } from './microvmPreviewReadinessSession';

const p = (seq: number, ok = true, session = 's1') => ({ session, seq, ok });

describe('microvmPreviewReadinessSession', () => {
  it('連続した番号で成功が必要回数続けば ready', () => {
    expect(sandboxPreviewReady('s1', [p(1), p(2), p(3)], 3)).toEqual({ ready: true, consecutive: 3 });
    expect(sandboxPreviewReady('s1', [p(1), p(2)], 3)).toEqual({ ready: false, consecutive: 2 });
  });
  it('途中の失敗で連続はやり直し。末尾が失敗なら 0', () => {
    expect(sandboxPreviewReady('s1', [p(1), p(2, false), p(3), p(4)], 3)).toEqual({ ready: false, consecutive: 2 });
    expect(sandboxPreviewReady('s1', [p(1), p(2), p(3), p(4, false)], 3)).toEqual({ ready: false, consecutive: 0 });
  });
  it('番号が飛んでいたら（確認が抜けている）連続とは数えない', () => {
    expect(sandboxPreviewReady('s1', [p(1), p(2), p(4)], 3)).toEqual({ ready: false, consecutive: 1 });
  });
  it('入力の順に依らず番号順に評価する。同じ番号の同じ結果の重複は 1 つとして扱う', () => {
    expect(sandboxPreviewReady('s1', [p(3), p(1), p(2), p(2)], 3).ready).toBe(true);
  });
  it('別のセッションの結果は無視する（再作成前のプレビューの結果で ready にしない）', () => {
    expect(sandboxPreviewReady('s2', [p(1), p(2), p(3)], 1)).toEqual({ ready: false, consecutive: 0 });
    expect(sandboxPreviewReady('s1', [p(1, true, 'old'), p(2, true, 'old'), p(3)], 2).ready).toBe(false);
  });
  it('同じ番号で結果が食い違う・不正な番号や閾値は拒否する', () => {
    expect(() => sandboxPreviewReady('s1', [p(1, true), p(1, false)], 1)).toThrow('Conflicting');
    expect(() => sandboxPreviewReady('s1', [p(0)], 1)).toThrow('Invalid readiness probe');
    expect(() => sandboxPreviewReady('s1', [], 0)).toThrow('Invalid readiness threshold');
    expect(() => sandboxPreviewReady('', [], 1)).toThrow();
  });
});
