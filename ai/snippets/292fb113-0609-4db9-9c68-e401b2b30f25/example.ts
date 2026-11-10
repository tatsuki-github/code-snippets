import { measureRagRetrieval } from './ragRetrievalMetrics';

export function run(s: { cases: Parameters<typeof measureRagRetrieval>[0]; k: number }) {
  return measureRagRetrieval(s.cases, s.k);
}
