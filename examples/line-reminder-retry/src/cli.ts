import { readFile } from 'node:fs/promises';
import { sendLinePushWithRetry } from './lib/linePushRetry';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  const requests: string[] = [];
  const delays: number[] = [];
  const result = await sendLinePushWithRetry(input.job, 'fixture-token', {
    now: () => input.job.firstAttemptAt,
    sleep: async (ms) => { delays.push(ms); },
    fetchImpl: async (url, init) => {
      requests.push(JSON.stringify([url, init]));
      const status = input.statuses[requests.length - 1];
      if (!status) throw new Error('unexpected additional LINE request');
      return new Response('{}', {
        status,
        headers: status === 409 ? { 'x-line-accepted-request-id': 'original-request' } : undefined,
      });
    },
  });
  return { ...result, sameRequest: new Set(requests).size === 1, delays };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
