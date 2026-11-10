import { readFile } from 'node:fs/promises';
import { selectA2ASkillEndpoint } from './lib/a2aSkillEndpoint';

export function run(s: { card: Parameters<typeof selectA2ASkillEndpoint>[0] }) {
  return { url: selectA2ASkillEndpoint(s.card, { agent: 'docs', skill: 'extract', binding: 'JSONRPC', origins: new Set(['https://agents.example']) }) };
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
