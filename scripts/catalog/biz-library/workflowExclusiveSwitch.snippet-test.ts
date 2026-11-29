import { describe, expect, it } from 'vitest';
import { chooseWorkflowBranch } from './workflowExclusiveSwitch';

const doc = { order: { status: 'paid', amount: 1200, express: true, coupon: null }, tags: ['a', 'b'] };

describe('chooseWorkflowBranch（条件に合う分岐を 1 つだけ選ぶ）', () => {
  it('JSON ポインタの値が等しい分岐へ。どれにも合わなければ fallback', () => {
    expect(chooseWorkflowBranch(doc, [{ to: 'ship', pointer: '/order/status', equals: 'paid' }], 'review')).toEqual({ to: 'ship', matched: true });
    expect(chooseWorkflowBranch(doc, [{ to: 'ship', pointer: '/order/status', equals: 'unpaid' }], 'review')).toEqual({ to: 'review', matched: false });
    expect(chooseWorkflowBranch(doc, [], 'review')).toEqual({ to: 'review', matched: false });
  });
  it('文字列・数値・真偽値・null との比較。型が違えば合わない（"1200" ≠ 1200、true ≠ "true"）', () => {
    const pick = (pointer: string, equals: string | number | boolean | null) => chooseWorkflowBranch(doc, [{ to: 'hit', pointer, equals }], 'miss').to;
    expect(pick('/order/amount', 1200)).toBe('hit');
    expect(pick('/order/amount', '1200')).toBe('miss');
    expect(pick('/order/express', true)).toBe('hit');
    expect(pick('/order/express', 'true' as never)).toBe('miss');
    expect(pick('/order/coupon', null)).toBe('hit');
  });
  it('存在しない場所は null ではなく「見つからない」扱い（null との比較に合わない）', () => {
    expect(chooseWorkflowBranch(doc, [{ to: 'hit', pointer: '/order/missing', equals: null }], 'miss').to).toBe('miss');
  });
  it('配列の要素を指せる。複数の分岐が同時に合えば曖昧として TypeError（どちらへ進むか暗黙に決めない）', () => {
    expect(chooseWorkflowBranch(doc, [{ to: 'hit', pointer: '/tags/1', equals: 'b' }], 'miss').to).toBe('hit');
    expect(() => chooseWorkflowBranch(doc, [{ to: 'a', pointer: '/order/status', equals: 'paid' }, { to: 'b', pointer: '/order/express', equals: true }], 'review')).toThrow(TypeError);
  });
  it('合わない分岐が混ざっていても、合うのが 1 つならそれを選ぶ', () => {
    const r = chooseWorkflowBranch(doc, [{ to: 'a', pointer: '/order/status', equals: 'x' }, { to: 'b', pointer: '/order/express', equals: true }, { to: 'c', pointer: '/order/amount', equals: 0 }], 'review');
    expect(r).toEqual({ to: 'b', matched: true });
  });
  it('行き先の名前が不正（数字始まり・記号・長すぎ・空）・NaN の比較値・分岐が多すぎる場合は TypeError', () => {
    for (const to of ['1a', 'a b', '', 'a'.repeat(62), '../x']) expect(() => chooseWorkflowBranch(doc, [{ to, pointer: '/order/status', equals: 'paid' }], 'review'), to).toThrow(TypeError);
    expect(() => chooseWorkflowBranch(doc, [], '1bad')).toThrow(TypeError);
    expect(() => chooseWorkflowBranch(doc, [{ to: 'a', pointer: '/order/amount', equals: Number.NaN }], 'review')).toThrow(TypeError);
    expect(() => chooseWorkflowBranch(doc, Array.from({ length: 101 }, (_, i) => ({ to: `b${i}`, pointer: '/x', equals: i })), 'review')).toThrow(TypeError);
  });
});
