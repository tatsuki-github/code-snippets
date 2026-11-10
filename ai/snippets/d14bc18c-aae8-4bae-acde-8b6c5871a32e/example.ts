import { decideSandboxRetry } from './sandboxJobRetryBoundary';

export function run(s: { cases: Parameters<typeof decideSandboxRetry>[] }) {
  return s.cases.map((args) => decideSandboxRetry(...args));
}
