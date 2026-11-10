type Run = { operation: 'chat' | 'embeddings'; provider: string; model: string; inputTokens?: number; outputTokens?: number; durationMs: number };

export function buildGenAiTelemetry(run: Run) {
  const id = /^[A-Za-z0-9._/-]{1,120}$/;
  const valid = (n: number | undefined) => n === undefined || (Number.isSafeInteger(n) && n >= 0);
  if (!['chat', 'embeddings'].includes(run.operation) || typeof run.provider !== 'string' || !id.test(run.provider) ||
      typeof run.model !== 'string' || !id.test(run.model) || !valid(run.inputTokens) || !valid(run.outputTokens) ||
      !Number.isFinite(run.durationMs) || run.durationMs < 0 ||
      (run.operation === 'embeddings' && run.outputTokens !== undefined)) throw new TypeError('Invalid GenAI telemetry');
  return {
    attributes: {
      'gen_ai.operation.name': run.operation, 'gen_ai.provider.name': run.provider, 'gen_ai.request.model': run.model,
      ...(run.inputTokens === undefined ? {} : { 'gen_ai.usage.input_tokens': run.inputTokens }),
      ...(run.outputTokens === undefined ? {} : { 'gen_ai.usage.output_tokens': run.outputTokens }),
    },
    durationSeconds: run.durationMs / 1000,
  };
}
