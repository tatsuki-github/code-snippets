import { signAgentAction, verifyAgentAction } from './agentActionGrant';

export async function run(s: { action: Parameters<typeof signAgentAction>[0]; now: number }) {
  const secret = 'fixture-only-approval-key';
  const signature = await signAgentAction(s.action, secret, s.now);
  return {
    approved: await verifyAgentAction(s.action, signature, secret, s.now),
    changed: await verifyAgentAction({ ...s.action, args: { id: 'other' } }, signature, secret, s.now),
    expired: await verifyAgentAction(s.action, signature, secret, s.action.expiresAt),
  };
}
