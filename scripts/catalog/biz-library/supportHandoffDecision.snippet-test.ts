import { describe, expect, it } from 'vitest';
import { decideSupportHandoff } from './supportHandoffDecision';

const base = { humanRequested: false, sensitiveAction: false, evidence: true, confidence: 0.9, failedAttempts: 0 };

describe('supportHandoffDecision', () => {
  it('根拠があり確信度が高ければボットが対応する', () => {
    expect(decideSupportHandoff(base)).toEqual({ route: 'bot', priority: 'normal', reason: 'evidence' });
    expect(decideSupportHandoff({ ...base, confidence: 0.8 }).route).toBe('bot');
  });
  it('機微な操作は最優先で人へ（人の希望より先に判定）', () => {
    expect(decideSupportHandoff({ ...base, sensitiveAction: true, humanRequested: true })).toEqual({ route: 'human', priority: 'high', reason: 'sensitive-action' });
  });
  it('人を希望・2 回失敗で人へ', () => {
    expect(decideSupportHandoff({ ...base, humanRequested: true }).reason).toBe('requested');
    expect(decideSupportHandoff({ ...base, failedAttempts: 1 }).route).toBe('bot');
    expect(decideSupportHandoff({ ...base, failedAttempts: 2 })).toEqual({ route: 'human', priority: 'normal', reason: 'repeated-failure' });
  });
  it('根拠なし・確信度 0.8 未満は確認の質問に回す', () => {
    expect(decideSupportHandoff({ ...base, evidence: false }).route).toBe('clarify');
    expect(decideSupportHandoff({ ...base, confidence: 0.79 }).route).toBe('clarify');
  });
  it('不正な入力は拒否する', () => {
    expect(() => decideSupportHandoff({ ...base, confidence: 1.1 })).toThrow(TypeError);
    expect(() => decideSupportHandoff({ ...base, confidence: NaN })).toThrow(TypeError);
    expect(() => decideSupportHandoff({ ...base, failedAttempts: -1 })).toThrow(TypeError);
    expect(() => decideSupportHandoff({ ...base, evidence: 'yes' as never })).toThrow(TypeError);
  });
});
