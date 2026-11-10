import { planDockerInputBind } from './dockerWorkspaceBindApproval';

export function run(s: { root: string; input: string }) {
  return planDockerInputBind(s.root, s.input);
}
