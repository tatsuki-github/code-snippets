import { readFile } from 'node:fs/promises';
import { decideGrokPrompt } from './lib/grokHookPromptPolicy';

export function run(s: { frame: Parameters<typeof decideGrokPrompt>[0]; marker: string; limit: number }) {
  return decideGrokPrompt(s.frame, s.marker, s.limit);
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
