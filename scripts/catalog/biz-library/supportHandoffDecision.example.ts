import { decideSupportHandoff } from './supportHandoffDecision';

export function run(s: { cases: Parameters<typeof decideSupportHandoff>[0][] }) {
  return s.cases.map(decideSupportHandoff);
}
