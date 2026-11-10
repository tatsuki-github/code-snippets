import { selectLlmBudgetRoute } from './llmBudgetRoute';

export function run(s: { models: Parameters<typeof selectLlmBudgetRoute>[0]; request: Parameters<typeof selectLlmBudgetRoute>[1] }) {
  return selectLlmBudgetRoute(s.models, s.request);
}
