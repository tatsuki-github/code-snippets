import { describe, expect, it } from 'vitest';
import { buildGenAiTelemetry } from './genAiTelemetry';

describe('genAiTelemetry', () => {
  it('GenAI のセマンティック規約の属性名で出し、ミリ秒を秒に直す', () => {
    expect(buildGenAiTelemetry({ operation: 'chat', provider: 'anthropic', model: 'claude-sonnet-5-5', inputTokens: 120, outputTokens: 40, durationMs: 1500 })).toEqual({
      attributes: {
        'gen_ai.operation.name': 'chat', 'gen_ai.provider.name': 'anthropic', 'gen_ai.request.model': 'claude-sonnet-5-5',
        'gen_ai.usage.input_tokens': 120, 'gen_ai.usage.output_tokens': 40,
      },
      durationSeconds: 1.5,
    });
  });
  it('トークン数が未指定なら属性を出さない（0 は出す）', () => {
    const a = buildGenAiTelemetry({ operation: 'chat', provider: 'p', model: 'm', durationMs: 0 }).attributes;
    expect(Object.keys(a)).toEqual(['gen_ai.operation.name', 'gen_ai.provider.name', 'gen_ai.request.model']);
    expect(buildGenAiTelemetry({ operation: 'chat', provider: 'p', model: 'm', inputTokens: 0, durationMs: 1 }).attributes['gen_ai.usage.input_tokens']).toBe(0);
  });
  it('埋め込みには出力トークンを付けられない', () => {
    expect(() => buildGenAiTelemetry({ operation: 'embeddings', provider: 'p', model: 'm', outputTokens: 1, durationMs: 1 })).toThrow(TypeError);
    expect(buildGenAiTelemetry({ operation: 'embeddings', provider: 'p', model: 'm', inputTokens: 8, durationMs: 1 }).attributes['gen_ai.usage.input_tokens']).toBe(8);
  });
  it('不正な値（未知の操作・記号入りの名前・負数・非有限）は拒否する', () => {
    const ok = { operation: 'chat' as const, provider: 'p', model: 'm', durationMs: 1 };
    expect(() => buildGenAiTelemetry({ ...ok, operation: 'image' as never })).toThrow(TypeError);
    expect(() => buildGenAiTelemetry({ ...ok, model: 'bad model;drop' })).toThrow(TypeError);
    expect(() => buildGenAiTelemetry({ ...ok, inputTokens: -1 })).toThrow(TypeError);
    expect(() => buildGenAiTelemetry({ ...ok, inputTokens: 1.5 })).toThrow(TypeError);
    expect(() => buildGenAiTelemetry({ ...ok, durationMs: NaN })).toThrow(TypeError);
  });
});
