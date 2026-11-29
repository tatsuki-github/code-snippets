import { describe, expect, it } from 'vitest';
import { dispatchWorkflowReviews } from './workflowReviewerCapacity';

type Rv = Parameters<typeof dispatchWorkflowReviews>[1][number];
const rv = (id: string, o: Partial<Rv> = {}): Rv => ({ id, roles: ['legal'], capacity: 3, assigned: 0, online: true, ...o });
const review = (id: string, o: Partial<{ requester: string; role: string; due: number }> = {}) => ({ id, requester: 'req', role: 'legal', due: 100, ...o });

describe('dispatchWorkflowReviews（レビューの割り当て）', () => {
  it('担当が少ない人から順に割り当てる（負荷を均す）', () => {
    const r = dispatchWorkflowReviews([review('r1'), review('r2'), review('r3')], [rv('a'), rv('b')]);
    expect(r).toEqual([{ id: 'r1', reviewer: 'a' }, { id: 'r2', reviewer: 'b' }, { id: 'r3', reviewer: 'a' }]);
  });
  it('期限が早い順（同じなら id 順）に処理する。結果も処理順で返る', () => {
    const r = dispatchWorkflowReviews([review('late', { due: 300 }), review('soon', { due: 100 }), review('mid', { due: 200 })], [rv('a', { capacity: 1 }), rv('b', { capacity: 1 })]);
    expect(r.map((x) => [x.id, x.reviewer])).toEqual([['soon', 'a'], ['mid', 'b'], ['late', null]]); // 枠が足りないのは期限の遅いもの
  });
  it('申請者本人には割り当てない（自己承認の禁止）', () => {
    expect(dispatchWorkflowReviews([review('r1', { requester: 'a' })], [rv('a'), rv('b')])).toEqual([{ id: 'r1', reviewer: 'b' }]);
    expect(dispatchWorkflowReviews([review('r1', { requester: 'a' })], [rv('a')])).toEqual([{ id: 'r1', reviewer: null }]);
  });
  it('役割が合わない・オフライン・枠がいっぱいの人は除く。割り当てられなければ null', () => {
    const r = dispatchWorkflowReviews(
      [review('r1'), review('r2', { role: 'security' })],
      [rv('off', { online: false }), rv('full', { capacity: 2, assigned: 2 }), rv('sec', { roles: ['security'] }), rv('ok')],
    );
    expect(r).toEqual([{ id: 'r1', reviewer: 'ok' }, { id: 'r2', reviewer: 'sec' }]);
    expect(dispatchWorkflowReviews([review('r1')], [rv('off', { online: false })])).toEqual([{ id: 'r1', reviewer: null }]);
  });
  it('既存の担当数も加味する。入力は書き換えない', () => {
    const reviewers = [rv('busy', { assigned: 2 }), rv('free', { assigned: 0 })];
    const r = dispatchWorkflowReviews([review('r1'), review('r2'), review('r3')], reviewers);
    expect(r.map((x) => x.reviewer)).toEqual(['free', 'free', 'busy']); // free は 0→1→2。3 件目は busy(2) と同数になり、id 順で busy
    expect(reviewers.map((x) => x.assigned)).toEqual([2, 0]);
  });
  it('同数のときは id 順で決定的', () => {
    expect(dispatchWorkflowReviews([review('r1')], [rv('b'), rv('a')])).toEqual([{ id: 'r1', reviewer: 'a' }]);
  });
  it('重複 id・空の id・不正な枠（assigned > capacity）・非整数の期限は TypeError', () => {
    expect(() => dispatchWorkflowReviews([review('r1'), review('r1')], [rv('a')])).toThrow(TypeError);
    expect(() => dispatchWorkflowReviews([review('r1')], [rv('a'), rv('a')])).toThrow(TypeError);
    expect(() => dispatchWorkflowReviews([review('')], [rv('a')])).toThrow(TypeError);
    expect(() => dispatchWorkflowReviews([review('r1')], [rv('a', { capacity: 1, assigned: 2 })])).toThrow(TypeError);
    expect(() => dispatchWorkflowReviews([review('r1', { due: 1.5 })], [rv('a')])).toThrow(TypeError);
    expect(dispatchWorkflowReviews([], [])).toEqual([]);
  });
});
