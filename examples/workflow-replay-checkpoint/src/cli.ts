import { readFile } from 'node:fs/promises';
import { resumeWorkflowCheckpoint } from './lib/workflowReplayCheckpoint';

export async function run(s: { steps: Parameters<typeof resumeWorkflowCheckpoint>[0]; saved: Parameters<typeof resumeWorkflowCheckpoint>[2]; artifacts: Record<string, string> }) {
  const verified = new Map<string, string>();
  for (const [id, content] of Object.entries(s.artifacts)) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content));
    const hex = [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    verified.set(id, 'sha256:' + hex);
  }
  return resumeWorkflowCheckpoint(s.steps, 'v1', s.saved, verified);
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
