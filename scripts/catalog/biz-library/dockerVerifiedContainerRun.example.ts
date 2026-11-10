import { runVerifiedContainer } from './dockerVerifiedContainerRun';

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
