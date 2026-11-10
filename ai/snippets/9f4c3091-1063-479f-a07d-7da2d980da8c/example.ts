import { scopeA2ADelegation } from './a2aDelegationScope';

export function run(s: { path: string[]; data: Record<string, unknown> }) {
  return scopeA2ADelegation(s.path, s.data, { target: 'reporter', fields: ['topic', 'period'], maxHops: 3 });
}
