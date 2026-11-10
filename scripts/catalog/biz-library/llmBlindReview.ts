import { signWebhookHmac } from './webhookSignature';

type Candidate = { id: string; text: string };

export async function prepareBlindLlmReview(
  reviewer: string, caseId: string, pair: readonly [Candidate, Candidate], key: string,
) {
  if (!reviewer || !caseId || pair.length !== 2 || pair[0].id === pair[1].id ||
      pair.some(({ id, text }) => !id || typeof text !== 'string' || !text.trim() || text.length > 30_000)) {
    throw new TypeError('Invalid blind review pair');
  }
  const hash = await signWebhookHmac(JSON.stringify([reviewer, caseId]), key);
  const swap = parseInt(hash.slice(-1), 16) % 2 === 1;
  const [a, b] = swap ? [pair[1], pair[0]] : pair;
  return { review: { caseId, A: a.text, B: b.text }, assignment: { A: a.id, B: b.id } };
}
