import { readFile } from 'node:fs/promises';
import { diffMcpToolContracts } from './lib/mcpToolContractDiff';

export function run(s: { old: Parameters<typeof diffMcpToolContracts>[0]; next: Parameters<typeof diffMcpToolContracts>[1] }) {
  return diffMcpToolContracts(s.old, s.next);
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
