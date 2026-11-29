import { describe, expect, it } from 'vitest';
import { decideAgentPermission } from './agentPermissionLayers';

const policy = (over = {}) => ({
  revision: 5,
  grants: [{ app: 'crm', actions: ['read', 'delete'] }],
  organization: [] as { app: string; action: string; effect: 'allow' | 'approval' | 'block' }[],
  user: [] as { app: string; action: string; effect: 'allow' | 'approval' | 'block' }[],
  ...over,
});
const act = (action: string, app = 'crm') => ({ revision: 5, app, action });

describe('agentPermissionLayers', () => {
  it('付与があり規則が無ければ許可', () => {
    expect(decideAgentPermission(policy(), act('read'))).toEqual({ effect: 'allow', reason: 'grant' });
  });
  it('付与の無いアプリ・操作は遮断', () => {
    expect(decideAgentPermission(policy(), act('update'))).toEqual({ effect: 'block', reason: 'missing_grant' });
    expect(decideAgentPermission(policy(), act('read', 'erp'))).toEqual({ effect: 'block', reason: 'missing_grant' });
  });
  it('組織の規則と利用者の規則は、厳しいほう（block > approval > allow）が勝つ', () => {
    const org = [{ app: 'crm', action: 'delete', effect: 'block' as const }];
    const usr = [{ app: 'crm', action: 'delete', effect: 'allow' as const }];
    expect(decideAgentPermission(policy({ organization: org, user: usr }), act('delete'))).toEqual({ effect: 'block', reason: 'policy' });
    expect(decideAgentPermission(policy({ organization: [{ app: 'crm', action: 'delete', effect: 'allow' as const }], user: [{ app: 'crm', action: 'delete', effect: 'approval' as const }] }), act('delete'))).toEqual({ effect: 'approval', reason: 'policy' });
  });
  it('利用者の allow で組織の approval を緩められない', () => {
    const r = decideAgentPermission(policy({ organization: [{ app: 'crm', action: 'read', effect: 'approval' as const }], user: [{ app: 'crm', action: 'read', effect: 'allow' as const }] }), act('read'));
    expect(r.effect).toBe('approval');
  });
  it('他の操作の規則は影響しない', () => {
    expect(decideAgentPermission(policy({ organization: [{ app: 'crm', action: 'delete', effect: 'block' as const }] }), act('read')).effect).toBe('allow');
  });
  it('方針の版が古い・未知の効果は例外', () => {
    expect(() => decideAgentPermission(policy({ revision: 4 }), act('read'))).toThrow('Stale');
    expect(() => decideAgentPermission(policy({ user: [{ app: 'crm', action: 'read', effect: 'maybe' as never }] }), act('read'))).toThrow('Unknown');
  });
});
