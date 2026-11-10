type Model = { id: string; features: string[]; context: number; inputNano: number; outputNano: number };
type Request = { features: string[]; inputTokens: number; maxOutputTokens: number; maxNano: number };

export function selectLlmBudgetRoute(models: readonly Model[], request: Request) {
  const valid = (n: number) => Number.isSafeInteger(n) && n >= 0;
  if (![request.inputTokens, request.maxOutputTokens, request.maxNano].every(valid) || request.maxOutputTokens === 0) {
    throw new TypeError('Invalid model route budget');
  }
  const seen = new Set<string>();
  let best: { id: string; cost: bigint } | undefined;
  for (const model of models) {
    if (!model.id || seen.has(model.id) || ![model.context, model.inputNano, model.outputNano].every(valid)) {
      throw new TypeError('Invalid or duplicate model route');
    }
    seen.add(model.id);
    if (request.inputTokens > model.context - request.maxOutputTokens ||
        !request.features.every((feature) => model.features.includes(feature))) continue;
    const cost = BigInt(model.inputNano) * BigInt(request.inputTokens) + BigInt(model.outputNano) * BigInt(request.maxOutputTokens);
    if (cost <= BigInt(request.maxNano) && (!best || cost < best.cost || (cost === best.cost && model.id < best.id))) {
      best = { id: model.id, cost };
    }
  }
  return best ? { id: best.id, estimateNano: best.cost.toString() } : null;
}
