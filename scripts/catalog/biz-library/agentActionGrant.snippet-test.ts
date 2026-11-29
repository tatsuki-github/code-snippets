import { describe, expect, it } from 'vitest';
import { signAgentAction, verifyAgentAction } from './agentActionGrant';

const KEY = 'grant-signing-key';
const action = (over = {}) => ({ tenant: 't1', actor: 'agent-1', grantId: 'g1', tool: 'send_email', args: { to: 'a@example.com', subject: '件名' }, expiresAt: 10_000, ...over });
const NOW = 5_000;

describe('agentActionGrant', () => {
  it('承認した操作（テナント・実行者・許可 ID・ツール・引数・期限）に署名し、同じ内容なら検証に通る', async () => {
    const sig = await signAgentAction(action(), KEY, NOW);
    expect(sig).toMatch(/^[a-f0-9]{64}$/);
    expect(await verifyAgentAction(action(), sig, KEY, NOW)).toBe(true);
  });
  it('引数の項目の並び順が違うだけなら同じ署名（正規化して署名する）', async () => {
    const sig = await signAgentAction(action(), KEY, NOW);
    expect(await verifyAgentAction(action({ args: { subject: '件名', to: 'a@example.com' } }), sig, KEY, NOW)).toBe(true);
  });
  it('引数・ツール・テナント・実行者・許可 ID・期限のどれが変わっても、検証に通らない（承認と実行のすり替え防止）', async () => {
    const sig = await signAgentAction(action(), KEY, NOW);
    for (const change of [{ args: { to: 'evil@example.com', subject: '件名' } }, { tool: 'delete_all' }, { tenant: 't2' }, { actor: 'agent-2' }, { grantId: 'g2' }, { expiresAt: 10_001 }])
      expect(await verifyAgentAction(action(change), sig, KEY, NOW), JSON.stringify(change)).toBe(false);
  });
  it('鍵が違う・署名が壊れている場合は検証に通らない', async () => {
    const sig = await signAgentAction(action(), KEY, NOW);
    expect(await verifyAgentAction(action(), sig, 'other-key', NOW)).toBe(false);
    expect(await verifyAgentAction(action(), sig.replace(/.$/, sig.endsWith('0') ? '1' : '0'), KEY, NOW)).toBe(false);
    expect(await verifyAgentAction(action(), 'zz', KEY, NOW)).toBe(false);
  });
  it('期限切れ（ちょうどを含む）・有効期間が 15 分を超える許可は、検証に通らない', async () => {
    const sig = await signAgentAction(action(), KEY, NOW);
    expect(await verifyAgentAction(action(), sig, KEY, 10_000)).toBe(false);
    expect(await verifyAgentAction(action(), sig, KEY, 9_999)).toBe(true);
    expect(await verifyAgentAction(action({ expiresAt: NOW + 900_001 }), sig, KEY, NOW)).toBe(false);
  });
  it('署名できるのは、期限が未来で 15 分以内の許可だけ。識別子の形式違いは拒否する', async () => {
    await expect(signAgentAction(action({ expiresAt: NOW }), KEY, NOW)).rejects.toThrow(RangeError);
    await expect(signAgentAction(action({ expiresAt: NOW + 900_001 }), KEY, NOW)).rejects.toThrow(RangeError);
    await expect(signAgentAction(action({ expiresAt: NOW + 900_000 }), KEY, NOW)).resolves.toMatch(/^[a-f0-9]{64}$/);
    await expect(signAgentAction(action({ tenant: 'has space' }), KEY, NOW)).rejects.toThrow('Invalid agent grant identity');
    await expect(signAgentAction(action({ tool: '' }), KEY, NOW)).rejects.toThrow(TypeError);
  });
});
