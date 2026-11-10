import { readFile } from 'node:fs/promises';
import { applyWorkflowHumanCorrection } from './lib/workflowHumanCorrection';

export function run(s: { draft: Parameters<typeof applyWorkflowHumanCorrection>[0]; revision: number; patch: Record<string, string | null> }) {
  return applyWorkflowHumanCorrection(s.draft, s.revision, s.patch, new Set(['company', 'note']));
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
