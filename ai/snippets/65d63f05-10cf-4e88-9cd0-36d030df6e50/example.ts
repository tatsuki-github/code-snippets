import { classifyDockerJob } from './dockerJobExitOutcome';

export function run(s: { states: Parameters<typeof classifyDockerJob>[] }) {
  return s.states.map(([state, cancelled]) => classifyDockerJob(state, cancelled));
}
