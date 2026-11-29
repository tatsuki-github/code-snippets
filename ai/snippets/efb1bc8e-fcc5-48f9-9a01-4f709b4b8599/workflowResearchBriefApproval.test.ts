import { describe, expect, it, vi } from 'vitest';
import { simulateResearchBrief } from './workflowResearchBriefApproval';

const base = (over = {}) => ({
  runId: 'r1', owner: 'alice', now: 100, deadline: 1000, claim: 'c1', target: 'blog', transientFailure: false,
  evidence: [{ claim: 'c1', source: 's1', publishedAt: 90, stance: 'supports' as const }],
  approvers: [{ id: 'bob', role: 'reviewer' }], ...over,
});
const draft = vi.fn(async (sources: readonly string[]) => '下書き: ' + sources.join(','));
const votes = (decision: 'approve' | 'reject' = 'approve', actor = 'bob', at = 99) => async (digest: string) => [{ actor, digest, decision, at }];

describe('workflowResearchBriefApproval', () => {
  it('根拠の確認 → 下書き → 承認 → 公開の順に進み、承認されれば公開計画（対象・本文・出典）を返す', async () => {
    const r = await simulateResearchBrief(base(), draft, votes());
    expect(r).toMatchObject({ state: 'succeeded', draftAttempts: 1, plan: { target: 'blog', body: '下書き: s1', sources: ['s1'] } });
  });
  it('根拠が足りない（裏付けなし・反証あり）なら、下書きも承認も進めず、調査のやり直しにする', async () => {
    const d = vi.fn(async (sources: readonly string[]) => 'x' + sources.length);
    const r = await simulateResearchBrief(base({ evidence: [] }), d, votes());
    expect(r).toMatchObject({ state: 'needs_research', finding: 'missing' });
    expect(d).not.toHaveBeenCalled();
    expect(await simulateResearchBrief(base({ evidence: [{ claim: 'c1', source: 's', publishedAt: 90, stance: 'contradicts' }] }), d, votes())).toMatchObject({ finding: 'contradicted' });
  });
  it('下書きの一時的な失敗は 1 回だけ再試行する（試行回数が 2 になる）', async () => {
    const r = await simulateResearchBrief(base({ transientFailure: true }), draft, votes());
    expect(r).toMatchObject({ state: 'succeeded', draftAttempts: 2 });
  });
  it('承認の票は、下書きの内容に紐づく指紋（SHA-256）に対して集める', async () => {
    const receive = vi.fn(votes());
    await simulateResearchBrief(base(), draft, receive);
    expect(receive.mock.calls[0]![0]).toMatch(/^[a-f0-9]{64}$/);
  });
  it('票がまだ無ければ承認待ち。内容の違う（古い）下書きへの票は数えない', async () => {
    expect(await simulateResearchBrief(base(), draft, async () => [])).toMatchObject({ state: 'waiting_approval', sources: ['s1'] });
    expect(await simulateResearchBrief(base(), draft, async () => [{ actor: 'bob', digest: 'old-digest', decision: 'approve', at: 99 }])).toMatchObject({ state: 'waiting_approval' });
  });
  it('却下されたら公開しない。期限を過ぎても承認が無ければ期限切れ', async () => {
    expect(await simulateResearchBrief(base(), draft, votes('reject'))).toMatchObject({ state: 'rejected' });
    expect(await simulateResearchBrief(base({ now: 1000, evidence: [{ claim: 'c1', source: 's1', publishedAt: 990, stance: 'supports' as const }] }), draft, async () => [])).toMatchObject({ state: 'expired' });
  });
  it('依頼者本人の票・承認者でない人の票は認めず、不正な入力は拒否する', async () => {
    await expect(simulateResearchBrief(base({ approvers: [{ id: 'alice', role: 'reviewer' }] }), draft, votes('approve', 'alice'))).rejects.toThrow('Unauthorized');
    await expect(simulateResearchBrief(base(), draft, votes('approve', 'mallory'))).rejects.toThrow('Unauthorized');
    await expect(simulateResearchBrief(base({ runId: '' }), draft, votes())).rejects.toThrow('Invalid research workflow input');
    await expect(simulateResearchBrief(base({ now: -1 }), draft, votes())).rejects.toThrow('Invalid research workflow input');
  });
});
