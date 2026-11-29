import { describe, expect, it } from 'vitest';
import { planChatProviderFailover } from './chatProviderFailover';

describe('chatProviderFailover', () => {
  it('未受理で一時的な失敗なら、代替と時間があるときだけ切り替える', () => {
    expect(planChatProviderFailover({ accepted: 'no', emitted: 0, kind: 'transient' }, 5000, true)).toEqual({ kind: 'fallback' });
    expect(planChatProviderFailover({ accepted: 'no', emitted: 0, kind: 'rate-limit' }, 1000, true)).toEqual({ kind: 'fallback' });
    expect(planChatProviderFailover({ accepted: 'no', emitted: 0, kind: 'transient' }, 999, true)).toEqual({ kind: 'stop', reason: 'no-capacity' });
    expect(planChatProviderFailover({ accepted: 'no', emitted: 0, kind: 'transient' }, 5000, false)).toEqual({ kind: 'stop', reason: 'no-capacity' });
  });
  it('一部でも出力済みなら切り替えない（二重回答の防止）', () => {
    expect(planChatProviderFailover({ accepted: 'no', emitted: 1, kind: 'transient' }, 5000, true)).toEqual({ kind: 'stop', reason: 'partial-output' });
  });
  it('受理済み・状態不明なら切り替えない（二重実行の防止）', () => {
    for (const accepted of ['yes', 'unknown'] as const)
      expect(planChatProviderFailover({ accepted, emitted: 0, kind: 'transient' }, 5000, true)).toEqual({ kind: 'stop', reason: 'request-state-unknown-or-accepted' });
  });
  it('認証・ポリシーの失敗は別の提供元に回さない', () => {
    expect(planChatProviderFailover({ accepted: 'no', emitted: 0, kind: 'auth' }, 5000, true)).toEqual({ kind: 'stop', reason: 'auth' });
    expect(planChatProviderFailover({ accepted: 'no', emitted: 0, kind: 'policy' }, 5000, true)).toEqual({ kind: 'stop', reason: 'policy' });
  });
  it('不正な入力は拒否する', () => {
    expect(() => planChatProviderFailover({ accepted: 'no', emitted: -1, kind: 'transient' }, 5000, true)).toThrow(TypeError);
    expect(() => planChatProviderFailover({ accepted: 'no', emitted: 0, kind: 'transient' }, 1.5, true)).toThrow(TypeError);
    expect(() => planChatProviderFailover({ accepted: 'maybe' as never, emitted: 0, kind: 'transient' }, 5000, true)).toThrow(TypeError);
  });
});
