import { readFile } from 'node:fs/promises';
import { chooseSandboxTool } from './lib/microvmApprovedToolCommand';

export function run(s: { tools: Parameters<typeof chooseSandboxTool>[0]; request: Parameters<typeof chooseSandboxTool>[1] }) {
  return chooseSandboxTool(s.tools, s.request);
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
