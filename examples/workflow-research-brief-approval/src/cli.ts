import { readFile } from 'node:fs/promises';
import { simulateResearchBrief } from './lib/workflowResearchBriefApproval';

export function run(s: Parameters<typeof simulateResearchBrief>[0] & { votes: { actor: string; decision: 'approve' | 'reject'; at: number }[] }) {
  return simulateResearchBrief(s, async (sources) => '調査結果 ' + sources.join(', '),
    async (digest) => s.votes.map((vote) => ({ ...vote, digest })));
}

async function main() {
  const path = process.argv[2] ?? 'samples/scenario.json';
  const result = await run(JSON.parse(await readFile(path, 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
