import { resolveAgentConnectorSecret } from './agentConnectorSecretBinding';

export function run(s: { bindings: Parameters<typeof resolveAgentConnectorSecret>[0]; request: Parameters<typeof resolveAgentConnectorSecret>[1]; now: number }) {
  const binding = resolveAgentConnectorSecret(s.bindings, s.request, s.now);
  return { origin: binding.origin, bound: binding.reference === 'fixture/readonly' };
}
