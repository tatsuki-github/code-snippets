import { readFile } from 'node:fs/promises';
import { routeSlackAiThread } from './lib/slackAiThreadRoute';

export function run(s: { events: Parameters<typeof routeSlackAiThread>[1][] }) {
  const config = { team: 'T1', botUser: 'BOT', channels: new Set(['C1']), threads: new Set(['["T1","C1","100.000001"]']) };
  return s.events.map((event) => routeSlackAiThread('T1', event, config));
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
