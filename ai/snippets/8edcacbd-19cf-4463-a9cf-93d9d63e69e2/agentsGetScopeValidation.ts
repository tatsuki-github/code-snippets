export type AgentsGetScopeValidationFailure = { ok: false; status: 400; error: string };
export type AgentsGetScopeValidationSuccess = { ok: true };

export function validateAgentsGetScope(
  groupId: string | undefined,
  agentId: string | undefined,
): AgentsGetScopeValidationSuccess | AgentsGetScopeValidationFailure {
  const hasGroup = typeof groupId === 'string' && groupId.trim() !== '';
  const hasAgent = typeof agentId === 'string' && agentId.trim() !== '';
  if (!hasGroup && !hasAgent) {
    return {
      ok: false,
      status: 400,
      error: 'groupIdまたはagentIdを指定してください。',
    };
  }
  return { ok: true };
}
