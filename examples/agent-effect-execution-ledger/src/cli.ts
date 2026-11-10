import { readFile } from 'node:fs/promises';
import { transitionAgentEffect } from './lib/agentEffectLedger';

export function run(s: { commands: Parameters<typeof transitionAgentEffect>[1][] }) {
  let state: Parameters<typeof transitionAgentEffect>[0] = null;
  return s.commands.map((command) => {
    const result: ReturnType<typeof transitionAgentEffect> = transitionAgentEffect(state, command);
    state = result.state;
    return result.decision;
  });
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
