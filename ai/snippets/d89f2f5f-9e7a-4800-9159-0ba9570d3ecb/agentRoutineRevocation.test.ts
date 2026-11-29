import { describe, expect, it } from 'vitest';
import { resolveAgentRoutineAccess } from './agentRoutineRevocation';

const need = [{ app: 'gmail', account: 'a@x.com', revision: 2 }, { app: 'crm', account: 'org1', revision: 1 }];
const conn = (app: string, account: string, revision: number, active = true) => ({ app, account, revision, active });

describe('agentRoutineRevocation', () => {
  it('必要な接続がすべて有効で、アカウントと版が一致すれば ready', () => {
    expect(resolveAgentRoutineAccess(need, [conn('gmail', 'a@x.com', 2), conn('crm', 'org1', 1)])).toEqual({ state: 'ready', issues: [] });
  });
  it('無効化・未接続は revoked で停止', () => {
    expect(resolveAgentRoutineAccess(need, [conn('gmail', 'a@x.com', 2, false)])).toEqual({
      state: 'paused', issues: [{ app: 'gmail', reason: 'revoked' }, { app: 'crm', reason: 'revoked' }],
    });
  });
  it('アカウントや権限の版が変わっていたら、再確認が必要として停止', () => {
    const r = resolveAgentRoutineAccess(need, [conn('gmail', 'b@x.com', 2), conn('crm', 'org1', 3)]);
    expect(r.issues).toEqual([{ app: 'gmail', reason: 'review_required' }, { app: 'crm', reason: 'review_required' }]);
    expect(r.state).toBe('paused');
  });
  it('余分な接続は無視し、必要な接続が無ければ ready', () => {
    expect(resolveAgentRoutineAccess([], [conn('x', 'y', 1)])).toEqual({ state: 'ready', issues: [] });
  });
  it('接続の一覧が壊れていれば拒否する', () => {
    expect(() => resolveAgentRoutineAccess(need, [conn('gmail', 'a', 1), conn('gmail', 'b', 1)])).toThrow('Invalid connection snapshot');
    expect(() => resolveAgentRoutineAccess(need, [conn('', 'a', 1)])).toThrow();
    expect(() => resolveAgentRoutineAccess(need, [conn('gmail', 'a', 1.5)])).toThrow();
  });
});
