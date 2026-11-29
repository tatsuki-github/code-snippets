import { describe, expect, it } from 'vitest';
import { reconcileBotReply } from './botOutboxReconcile';

const pending = { id: 'r1', thread: 't1', digest: 'd1' };
const posted = (platformId: string, over = {}) => ({ clientRef: 'r1', thread: 't1', digest: 'd1', platformId, ...over });

describe('botOutboxReconcile', () => {
  it('投稿済みの証拠が 1 件あれば確定する', () => {
    expect(reconcileBotReply(pending, [posted('p1')], false)).toEqual({ kind: 'confirm', platformId: 'p1' });
  });
  it('同じ platformId の重複した観測は 1 件として扱う', () => {
    expect(reconcileBotReply(pending, [posted('p1'), posted('p1')], true)).toEqual({ kind: 'confirm', platformId: 'p1' });
  });
  it('別の投稿が複数あれば二重投稿として人の確認に回す', () => {
    expect(reconcileBotReply(pending, [posted('p2'), posted('p1')], true)).toEqual({ kind: 'review', duplicates: ['p1', 'p2'] });
  });
  it('証拠が無いとき、観測が網羅的なら再送、そうでなければ保留', () => {
    expect(reconcileBotReply(pending, [], true)).toEqual({ kind: 'retry' });
    expect(reconcileBotReply(pending, [], false)).toEqual({ kind: 'hold' });
    expect(reconcileBotReply(pending, [posted('p9', { clientRef: 'other' }), posted('p8', { thread: 't2' })], true)).toEqual({ kind: 'retry' });
  });
  it('内容（digest）が食い違う証拠・投稿 ID の無い証拠は拒否する', () => {
    expect(() => reconcileBotReply(pending, [posted('p1', { digest: 'x' })], true)).toThrow(TypeError);
    expect(() => reconcileBotReply(pending, [posted('')], true)).toThrow(TypeError);
    expect(() => reconcileBotReply({ ...pending, id: '' }, [], true)).toThrow(TypeError);
  });
});
