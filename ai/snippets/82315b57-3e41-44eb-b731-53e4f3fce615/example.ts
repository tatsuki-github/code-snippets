import { gateLlmEvalSlices } from './llmEvalSliceGate';

export function run(s: { rows: Parameters<typeof gateLlmEvalSlices>[0]; rules: Parameters<typeof gateLlmEvalSlices>[1] }) {
  return gateLlmEvalSlices(s.rows, s.rules);
}
