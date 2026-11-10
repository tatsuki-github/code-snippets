import { readFile } from 'node:fs/promises';
import { runVerifiedContainer } from './lib/dockerVerifiedContainerRun';

export async function run(s: { job: Parameters<typeof runVerifiedContainer>[0]; inspect: Record<string, unknown> }) {
  const id = 'b'.repeat(64);
  const calls: string[] = [];
  try {
    const stdout = await runVerifiedContainer(s.job, [s.job.image], async ([operation]) => {
      calls.push(operation);
      if (operation === 'create') return id + '\n';
      if (operation === 'inspect') return JSON.stringify([{ ...s.inspect, Id: id }]);
      return operation === 'start' ? 'fixture output' : id;
    });
    return { stdout, calls };
  } catch (error) {
    if (calls.at(-1) !== 'rm') throw new Error('Docker cleanup was skipped');
    throw error;
  }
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
