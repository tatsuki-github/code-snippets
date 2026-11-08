import { describe, expect, it } from 'vitest';
import { defineMachine, TransitionError } from '../scripts/catalog/biz-library/stateMachine';

type S = 'draft' | 'submitted' | 'approved' | 'rejected';
type E = 'submit' | 'approve' | 'reject' | 'withdraw';
type C = { role: 'a' | 'b'; amount: number };
const mk = () => defineMachine<S, E, C>({
  initial: 'draft', final: ['approved', 'rejected'],
  transitions: [
    { from: 'draft', event: 'submit', to: 'submitted', guard: (c) => (c.amount > 0 ? true : '金額が必要です') },
    { from: 'submitted', event: 'approve', to: 'approved', guard: (c) => (c.role === 'b' ? true : '承認者のみ') },
    { from: 'submitted', event: 'reject', to: 'rejected', guard: (c) => (c.role === 'b' ? true : '承認者のみ') },
    { from: 'submitted', event: 'withdraw', to: 'draft' },
  ],
});
const err = (f: () => unknown): TransitionError => { try { f(); } catch (e) { return e as TransitionError; } throw new Error('no error'); };

describe('stateMachine', () => {
  it('許可された遷移とガード', () => {
    const m = mk();
    expect(m.next('draft', 'submit', { role: 'a', amount: 10 })).toBe('submitted');
    expect(m.next('submitted', 'approve', { role: 'b', amount: 10 })).toBe('approved');
    expect(m.next('submitted', 'withdraw')).toBe('draft'); // ガード無しは ctx 不要
    expect(m.can('draft', 'submit', { role: 'a', amount: 0 })).toEqual({ ok: false, code: 'guard_failed', reason: '金額が必要です' });
  });
  it('拒否: 許可されない遷移・終了状態・未定義の操作(理由コードと元の状態を持つ)', () => {
    const m = mk();
    expect(err(() => m.next('draft', 'approve', { role: 'b', amount: 1 }))).toMatchObject({ code: 'not_allowed', from: 'draft', event: 'approve' });
    expect(err(() => m.next('approved', 'withdraw'))).toMatchObject({ code: 'final_state' });
    expect(err(() => m.next('draft', 'explode' as E))).toMatchObject({ code: 'unknown_event' });
    expect(err(() => m.next('submitted', 'approve', { role: 'a', amount: 1 }))).toMatchObject({ code: 'guard_failed', message: '承認者のみ' });
    expect(err(() => m.next('draft', 'constructor' as E)).code).toBe('unknown_event'); // プロトタイプのキーを操作として扱わない
    expect(err(() => m.next('draft', '__proto__' as E)).code).toBe('unknown_event');
    expect(m.can('draft', 'x'.repeat(200) as E)).toMatchObject({ ok: false });
    expect((m.can('draft', 'x'.repeat(200) as E) as { reason: string }).reason.length).toBeLessThan(80);
  });
  it('実行できる操作の一覧(ガードを評価する)と終了状態', () => {
    const m = mk();
    expect(m.allowedEvents('submitted', { role: 'a', amount: 1 })).toEqual(['withdraw']);
    expect(m.allowedEvents('submitted', { role: 'b', amount: 1 })).toEqual(['approve', 'reject', 'withdraw']);
    expect(m.allowedEvents('approved')).toEqual([]);
    expect(m.allowedEvents('draft', { role: 'a', amount: 0 })).toEqual([]);
    expect([m.isFinal('approved'), m.isFinal('draft')]).toEqual([true, false]);
  });
  it('複数の from をまとめて書ける', () => {
    const m = defineMachine<'a' | 'b' | 'c' | 'x', 'cancel' | 'go', undefined>({ initial: 'a', final: ['x'], transitions: [{ from: 'a', event: 'go', to: 'b' }, { from: 'b', event: 'go', to: 'c' }, { from: ['a', 'b', 'c'], event: 'cancel', to: 'x' }] });
    expect(m.validate()).toEqual([]);
    expect(m.next('b', 'cancel')).toBe('x');
    expect(m.allowedEvents('c')).toEqual(['cancel']);
  });
  it('定義の検査: 正常な定義は空、誤りは理由つきで検出', () => {
    expect(mk().validate()).toEqual([]);
    const bad = defineMachine<'a' | 'b' | 'island' | 'dead', 'go', undefined>({ initial: 'a', final: ['b'], transitions: [{ from: 'a', event: 'go', to: 'b' }, { from: 'a', event: 'go', to: 'dead' }, { from: 'b', event: 'go', to: 'a' }, { from: 'island', event: 'go', to: 'a' }] });
    const e = bad.validate().join('\n');
    expect(e).toContain('重複した遷移');
    expect(e).toContain('終了状態 b から遷移');
    expect(e).toContain('到達できない状態です: island');
    expect(e).toContain('行き止まりの状態です(終了状態に指定していない): dead');
  });
  it('Mermaid 図', () => {
    const d = mk().toMermaid();
    expect(d.split('\n')[0]).toBe('stateDiagram-v2');
    expect(d).toContain('[*] --> draft');
    expect(d).toContain('submitted --> approved: approve');
    expect(d).toContain('approved --> [*]');
  });
});
