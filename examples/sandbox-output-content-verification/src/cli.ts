import { readFile } from 'node:fs/promises';
import { validateSandboxArtifact } from './lib/sandboxOutputContentVerification';

export async function run(s: { declared: Parameters<typeof validateSandboxArtifact>[0]; job: string; text: string }) {
  return validateSandboxArtifact(s.declared, { job: s.job, key: s.declared.key, mime: 'text/plain',
    bytes: new TextEncoder().encode(s.text) }, 1024);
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
