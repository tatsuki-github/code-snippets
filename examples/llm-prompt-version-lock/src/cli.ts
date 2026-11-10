import { readFile } from 'node:fs/promises';
import { lockLlmPromptRevision } from './lib/llmPromptRevisionLock';

export function run(s: { bundle: Parameters<typeof lockLlmPromptRevision>[0]; published: [string, string][] }) {
  const known = new Map(s.published);
  const first = lockLlmPromptRevision(s.bundle, known);
  const retry = lockLlmPromptRevision(s.bundle, new Map([[first.key, first.digest]]));
  return { key: first.key, first: first.reused, retry: retry.reused };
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
