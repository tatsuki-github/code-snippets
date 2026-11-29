import { describe, expect, it } from 'vitest';
import { decideSandboxRetry } from './sandboxJobRetryBoundary';

const led = (state: 'not_started' | 'unknown' | 'committed', operation = 'op-1') => ({ state, operation });

describe('decideSandboxRetry（外への副作用を二重に起こさない再試行の判断）', () => {
  it('まだ何も始まっていない（not_started）なら、一時的な失敗は次の試行で再試行する（同じ操作 ID のまま）', () => {
    for (const failure of ['image_unavailable', 'infrastructure', 'timeout'] as const) {
      expect(decideSandboxRetry(failure, led('not_started'), 1, 3), failure).toEqual({ action: 'retry', nextAttempt: 2, operation: 'op-1' });
    }
  });
  it('すでに確定済み（committed）なら再実行せず、記録（レシート）を使う。失敗の種類に関わらない', () => {
    expect(decideSandboxRetry('timeout', led('committed'), 1, 3)).toEqual({ action: 'use_receipt' });
    expect(decideSandboxRetry('infrastructure', led('committed'), 3, 3)).toEqual({ action: 'use_receipt' });
  });
  it('外部で実行されたかどうか不明（unknown）なら、再試行せず、まず状態を照合（reconcile）する', () => {
    expect(decideSandboxRetry('timeout', led('unknown', 'op-9'), 1, 3)).toEqual({ action: 'reconcile', operation: 'op-9' });
  });
  it('アプリのエラー・ポリシー違反は再試行しても同じなので stop。試行回数が上限に達しても stop', () => {
    expect(decideSandboxRetry('application', led('not_started'), 1, 3)).toEqual({ action: 'stop' });
    expect(decideSandboxRetry('policy', led('not_started'), 1, 3)).toEqual({ action: 'stop' });
    expect(decideSandboxRetry('timeout', led('not_started'), 3, 3)).toEqual({ action: 'stop' });
    expect(decideSandboxRetry('timeout', led('not_started'), 2, 3)).toMatchObject({ action: 'retry', nextAttempt: 3 });
  });
  it('優先順位: 確定済み・不明の判断は、アプリのエラーや試行上限より先に行う', () => {
    expect(decideSandboxRetry('application', led('committed'), 3, 3)).toEqual({ action: 'use_receipt' });
    expect(decideSandboxRetry('policy', led('unknown'), 3, 3)).toMatchObject({ action: 'reconcile' });
  });
  it('不正な入力（未知の失敗・状態・操作 ID なし・試行回数が 0・上限より大きい・非整数）は Error', () => {
    expect(() => decideSandboxRetry('weird' as never, led('not_started'), 1, 3)).toThrow();
    expect(() => decideSandboxRetry('timeout', led('half' as never), 1, 3)).toThrow();
    expect(() => decideSandboxRetry('timeout', led('not_started', ''), 1, 3)).toThrow();
    expect(() => decideSandboxRetry('timeout', led('not_started'), 0, 3)).toThrow();
    expect(() => decideSandboxRetry('timeout', led('not_started'), 4, 3)).toThrow();
    expect(() => decideSandboxRetry('timeout', led('not_started'), 1.5, 3)).toThrow();
  });
});
