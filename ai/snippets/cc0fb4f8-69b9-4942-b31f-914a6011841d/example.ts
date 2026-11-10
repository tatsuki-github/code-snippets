import { inspectDockerIsolation } from './dockerJobRuntimeInspection';

export function run(s: Parameters<typeof inspectDockerIsolation>[0]) {
  return inspectDockerIsolation(s);
}
