import { describe, expect, it } from 'vitest';
import { fingerprintAgentDraft, planApprovedDraft } from './agentDraftApprovalBinding';

const draft = (over = {}) => ({ id: 'd1', owner: 'alice', account: 'acct1', to: ['a@example.com', 'b@example.com'], subject: '請求書の件', body: '本文です', ...over });

describe('agentDraftApprovalBinding', () => {
  it('下書きの内容から、64 桁の指紋を作る。同じ内容なら同じ、1 文字でも違えば別', async () => {
    const f = await fingerprintAgentDraft(draft());
    expect(f).toMatch(/^[a-f0-9]{64}$/);
    expect(await fingerprintAgentDraft(draft())).toBe(f);
    expect(await fingerprintAgentDraft(draft({ body: '本文です。' }))).not.toBe(f);
    expect(await fingerprintAgentDraft(draft({ to: ['a@example.com'] }))).not.toBe(f);
    expect(await fingerprintAgentDraft(draft({ account: 'acct2' }))).not.toBe(f);
  });
  it('承認した内容のままで期限内なら、送信計画（配信 ID は指紋）を返す', async () => {
    const fingerprint = await fingerprintAgentDraft(draft());
    expect(await planApprovedDraft(draft(), { owner: 'alice', fingerprint, expiresAt: 2000 }, 1999)).toEqual({ draftId: 'd1', deliveryId: fingerprint, recipients: 2 });
  });
  it('承認後に本文・宛先が書き換わっていたら拒否する（承認と送信内容のすり替え防止）', async () => {
    const fingerprint = await fingerprintAgentDraft(draft());
    const approval = { owner: 'alice', fingerprint, expiresAt: 2000 };
    await expect(planApprovedDraft(draft({ body: '改ざん' }), approval, 1000)).rejects.toThrow('approval mismatch');
    await expect(planApprovedDraft(draft({ to: ['evil@example.com'] }), approval, 1000)).rejects.toThrow('approval mismatch');
  });
  it('期限切れ（ちょうどを含む）・別の持ち主の承認は拒否する', async () => {
    const fingerprint = await fingerprintAgentDraft(draft());
    await expect(planApprovedDraft(draft(), { owner: 'alice', fingerprint, expiresAt: 2000 }, 2000)).rejects.toThrow('approval mismatch');
    await expect(planApprovedDraft(draft(), { owner: 'bob', fingerprint, expiresAt: 2000 }, 1000)).rejects.toThrow('approval mismatch');
  });
  it('宛先の形式違い・件名の改行（ヘッダー注入）・宛先なしは、指紋を作る前に拒否する', async () => {
    await expect(fingerprintAgentDraft(draft({ to: ['a@example.com,b@example.com'] }))).rejects.toThrow('Invalid draft envelope');
    await expect(fingerprintAgentDraft(draft({ to: ['no-at-sign'] }))).rejects.toThrow('Invalid draft envelope');
    await expect(fingerprintAgentDraft(draft({ subject: '件名\nBcc: x@example.com' }))).rejects.toThrow('Invalid draft envelope');
    await expect(fingerprintAgentDraft(draft({ to: [] }))).rejects.toThrow('Invalid draft envelope');
  });
});
