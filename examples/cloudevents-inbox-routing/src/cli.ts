import { readFile } from 'node:fs/promises';
import { routeCloudEvent } from './lib/cloudEventRoute';

export function run(s: { events: unknown[] }) {
  const allowed = new Map([
    ['/warehouse', new Set(['item.checked'])],
    ['/dispatch', new Set(['item.checked'])],
  ]);
  return s.events.map((event) => routeCloudEvent(event, allowed));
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
