import { readFile } from 'node:fs/promises';
import { planAgentViewportClick } from './lib/agentBrowserViewportGuard';

export function run(s: { observed: Parameters<typeof planAgentViewportClick>[0]; current: Parameters<typeof planAgentViewportClick>[1]; point: Parameters<typeof planAgentViewportClick>[2] }) {
  return planAgentViewportClick(s.observed, s.current, s.point);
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
