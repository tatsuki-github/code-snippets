import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { readGitHubPrReview } from './lib/githubPrWebhook';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  const secret = 'fixture-webhook-secret';
  const receive = (body: object, id: string) => {
    const raw = Buffer.from(JSON.stringify(body));
    return readGitHubPrReview(raw, new Headers({
      'x-github-event': 'pull_request', 'x-github-delivery': id,
      'x-hub-signature-256': 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex'),
    }), { secret, repository: input.repository, baseRefs: ['main'] });
  };
  const fork = { ...input.pr, pull_request: {
    ...input.pr.pull_request, head: { ...input.pr.pull_request.head, repo: { full_name: 'someone/fork' } },
  } };
  const candidates = await Promise.all([
    receive(input.pr, input.deliveryId), receive(input.pr, input.deliveryId),
    receive(fork, 'f1111111-b222-4333-8444-555555555555'),
  ]);
  const jobs = new Map();
  let duplicate = 0;
  let ignored = 0;
  for (const candidate of candidates) {
    if (!candidate) ignored++;
    else if (jobs.has(candidate.deliveryId)) duplicate++;
    else jobs.set(candidate.deliveryId, candidate);
  }
  return { jobs: [...jobs.values()], duplicate, ignored };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
