import { selectAgentToolScope } from './agentToolScope';

export function run(s: { catalog: Parameters<typeof selectAgentToolScope>[0]; scopes: string[] }) {
  return selectAgentToolScope(s.catalog, { role: 'operator', scopes: new Set(s.scopes), allowWrites: true });
}
