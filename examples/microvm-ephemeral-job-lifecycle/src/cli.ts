import { readFile } from 'node:fs/promises';
import { runEphemeralSandbox } from './lib/microvmEphemeralJobLifecycle';

export async function run(s: { code: number; stopFails: boolean }) {
  const events: string[] = [];
  const result = await runEphemeralSandbox(async (options) => {
    events.push(options.networkPolicy);
    return {
      runCommand: async (bin) => { events.push(bin); return { exitCode: s.code }; },
      stop: async () => { events.push('stopped'); if (s.stopFails) throw new Error('stop failed'); },
    };
  }, { bin: '/usr/bin/checker', args: [], timeout: 5000 });
  return { code: result.exitCode, events };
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
