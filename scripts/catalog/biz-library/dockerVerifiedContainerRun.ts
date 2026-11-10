import { planDockerIsolatedJob } from './dockerIsolatedJobArgv';
import { inspectDockerIsolation } from './dockerJobRuntimeInspection';

export async function runVerifiedContainer(
  job: Parameters<typeof planDockerIsolatedJob>[0], approved: readonly string[],
  docker: (argv: string[]) => Promise<string>,
) {
  const id = (await docker(planDockerIsolatedJob(job, approved))).trim();
  if (!/^[a-f0-9]{64}$/.test(id)) throw new Error('Unexpected Docker container ID');
  let failed = false;
  let failure: unknown;
  try {
    const reports = JSON.parse(await docker(['inspect', '--type=container', id]));
    if (!Array.isArray(reports) || reports.length !== 1 || reports[0]?.Id !== id) throw new Error('Unexpected Docker inspection identity');
    const issues = inspectDockerIsolation(reports[0]);
    if (issues.length) throw new Error('Docker isolation check failed: ' + issues.join(', '));
    return await docker(['start', '--attach', id]);
  } catch (error) {
    failed = true;
    failure = error;
    throw error;
  } finally {
    try {
      await docker(['rm', '--force', '--volumes', id]);
    } catch (error) {
      if (failed) throw new AggregateError([failure, error], 'Docker run and cleanup both failed');
      throw error;
    }
  }
}
