import { prepareBlindLlmReview } from './llmBlindReview';

export async function run(s: { pair: Parameters<typeof prepareBlindLlmReview>[2] }) {
  const result = await prepareBlindLlmReview('judge-1', 'case-1', s.pair, 'fixture-review-salt');
  return result.review;
}
