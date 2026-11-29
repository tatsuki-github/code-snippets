import { describe, expect, it } from 'vitest';
import { planAgentDependencyRefresh } from './agentReplanDependencies';

const chain = [{ id: 'a', needs: [] }, { id: 'b', needs: ['a'] }, { id: 'c', needs: ['b'] }];

describe('agentReplanDependencies', () => {
  it('変わった手順とその下流をやり直し、影響のない完了済みの手順は再利用する', () => {
    expect(planAgentDependencyRefresh(chain, ['b'], ['a', 'b'])).toEqual({ invalidate: ['b'], reuse: ['a'], refresh: ['b', 'c'] });
  });
  it('最初の手順が変われば、完了済みの下流もすべて無効にする', () => {
    expect(planAgentDependencyRefresh(chain, ['a'], ['a', 'b', 'c'])).toEqual({ invalidate: ['a', 'b', 'c'], reuse: [], refresh: ['a', 'b', 'c'] });
  });
  it('枝分かれ: 影響しない別の枝の完了済みの手順は再利用する', () => {
    const steps = [{ id: 'a', needs: [] }, { id: 'b', needs: ['a'] }, { id: 'x', needs: ['a'] }, { id: 'c', needs: ['b', 'x'] }];
    const r = planAgentDependencyRefresh(steps, ['b'], ['a', 'b', 'x', 'c']);
    expect([...r.reuse].sort()).toEqual(['a', 'x']);
    expect([...r.invalidate].sort()).toEqual(['b', 'c']);
    expect([...r.refresh].sort()).toEqual(['b', 'c']);
  });
  it('未完了の手順は無効化の対象にならない（まだ実行していない）', () => {
    expect(planAgentDependencyRefresh(chain, ['a'], ['a'])).toEqual({ invalidate: ['a'], reuse: [], refresh: ['a', 'b', 'c'] });
  });
  it('依存元が未完了なのに完了している手順（結果が矛盾）は拒否する', () => {
    expect(() => planAgentDependencyRefresh(chain, ['c'], ['b'])).toThrow('Incomplete agent result dependencies');
  });
  it('存在しない手順・変更が空・重複した指定は拒否する', () => {
    expect(() => planAgentDependencyRefresh(chain, ['zzz'], [])).toThrow('Invalid agent plan revision');
    expect(() => planAgentDependencyRefresh(chain, [], ['a'])).toThrow('Invalid agent plan revision');
    expect(() => planAgentDependencyRefresh(chain, ['a', 'a'], [])).toThrow('Invalid agent plan revision');
    expect(() => planAgentDependencyRefresh(chain, ['a'], ['a', 'a'])).toThrow('Invalid agent plan revision');
    expect(() => planAgentDependencyRefresh(chain, ['a'], ['nope'])).toThrow('Invalid agent plan revision');
  });
});
