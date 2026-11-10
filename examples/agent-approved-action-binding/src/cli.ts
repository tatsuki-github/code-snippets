import { readFile } from 'node:fs/promises';
import { signAgentAction, verifyAgentAction } from './lib/agentActionGrant';

export async function run(s: { action: Parameters<typeof signAgentAction>[0]; now: number }) {
  const secret = 'fixture-only-approval-key';
  const signature = await signAgentAction(s.action, secret, s.now);
  return {
    approved: await verifyAgentAction(s.action, signature, secret, s.now),
    changed: await verifyAgentAction({ ...s.action, args: { id: 'other' } }, signature, secret, s.now),
    expired: await verifyAgentAction(s.action, signature, secret, s.action.expiresAt),
  };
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
