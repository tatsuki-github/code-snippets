import { readFile } from 'node:fs/promises';
import { fingerprintSshEd25519 } from './lib/sshEd25519Fingerprint';

export async function run(s: { line: string }) {
  return { fingerprint: await fingerprintSshEd25519(s.line) };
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
