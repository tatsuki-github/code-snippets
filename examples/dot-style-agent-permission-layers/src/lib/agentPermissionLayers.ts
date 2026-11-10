type Effect = 'allow' | 'approval' | 'block';
type Rule = { app: string; action: string; effect: Effect };
type Policy = { revision: number; grants: { app: string; actions: string[] }[]; organization: Rule[]; user: Rule[] };

export function decideAgentPermission(policy: Policy, action: { revision: number; app: string; action: string }) {
  if (!Number.isSafeInteger(policy.revision) || policy.revision < 1 || policy.revision !== action.revision) {
    throw new Error('Stale permission policy revision');
  }
  const granted = policy.grants.some((grant) => grant.app === action.app && grant.actions.includes(action.action));
  if (!granted || !action.app || !action.action) return { effect: 'block', reason: 'missing_grant' };
  const rules = [...policy.organization, ...policy.user].filter((rule) => rule.app === action.app && rule.action === action.action);
  if (rules.some((rule) => !['allow', 'approval', 'block'].includes(rule.effect))) throw new Error('Unknown permission effect');
  if (rules.some((rule) => rule.effect === 'block')) return { effect: 'block', reason: 'policy' };
  if (rules.some((rule) => rule.effect === 'approval')) return { effect: 'approval', reason: 'policy' };
  return { effect: 'allow', reason: 'grant' };
}
