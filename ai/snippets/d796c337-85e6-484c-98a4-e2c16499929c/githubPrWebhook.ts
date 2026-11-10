import { verifyHmacSha256 } from './webhookSignature';

export type GitHubPrReviewJob = { repository: string; number: number; baseRef: string; headSha: string; deliveryId: string };
const REVIEW_ACTIONS = new Set(['opened', 'reopened', 'synchronize', 'ready_for_review']);

/** 署名済みの PR Webhook から、同一リポジトリ・許可済み対象ブランチのレビュー候補を抽出する。 */
export async function readGitHubPrReview(rawBody: Uint8Array, headers: Headers, o: {
  secret: string; repository: string; baseRefs: readonly string[];
}): Promise<GitHubPrReviewJob | null> {
  const signature = /^sha256=([a-f0-9]{64})$/.exec(headers.get('x-hub-signature-256') ?? '');
  if (!signature || !await verifyHmacSha256(rawBody, o.secret, signature[1])) throw new Error('invalid GitHub signature');
  if (headers.get('x-github-event') !== 'pull_request') return null;
  const deliveryId = headers.get('x-github-delivery') ?? '';
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(deliveryId)) throw new TypeError('invalid GitHub delivery ID');
  const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rawBody));
  const repository = body?.repository?.full_name;
  if (typeof repository !== 'string' || repository.toLowerCase() !== o.repository.toLowerCase()) throw new Error('unexpected GitHub repository');
  if (!REVIEW_ACTIONS.has(body.action)) return null;
  const pr = body.pull_request;
  const { number } = body;
  const baseRef = pr?.base?.ref;
  const headSha = pr?.head?.sha;
  if (!Number.isSafeInteger(number) || number <= 0 || typeof pr?.draft !== 'boolean'
    || typeof baseRef !== 'string' || !baseRef || typeof headSha !== 'string' || !/^[a-f0-9]{40}$/.test(headSha)) {
    throw new TypeError('invalid GitHub pull request');
  }
  if (pr.draft || !o.baseRefs.includes(baseRef) || pr.head?.repo?.full_name?.toLowerCase() !== repository.toLowerCase()) return null;
  return { repository, number, baseRef, headSha, deliveryId };
}
