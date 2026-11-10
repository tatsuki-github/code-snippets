import { planDockerIsolatedJob } from './dockerIsolatedJobArgv';

export function run(s: { job: Parameters<typeof planDockerIsolatedJob>[0]; approved: string[] }) {
  return planDockerIsolatedJob(s.job, s.approved);
}
