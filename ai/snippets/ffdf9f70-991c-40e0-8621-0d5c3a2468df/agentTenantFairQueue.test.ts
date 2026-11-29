import { describe, expect, it } from 'vitest';
import { pickAgentJobs } from './agentTenantFairQueue';

const t = (id: string, running = 0, limit = 2) => ({ id, running, limit });
const j = (tenant: string, id: string, expiresAt = 1000) => ({ id, tenant, expiresAt });

describe('pickAgentJobs（テナントごとに公平にジョブを選ぶ）', () => {
  it('テナントを順番に 1 件ずつ選ぶ（ラウンドロビン）。1 つのテナントが独占しない', () => {
    const jobs = [j('a', 'a1'), j('a', 'a2'), j('a', 'a3'), j('b', 'b1'), j('c', 'c1')];
    const r = pickAgentJobs([t('a', 0, 5), t('b', 0, 5), t('c', 0, 5)], jobs, null, 4, 0);
    expect(r.selected).toEqual([{ tenant: 'a', job: 'a1' }, { tenant: 'b', job: 'b1' }, { tenant: 'c', job: 'c1' }, { tenant: 'a', job: 'a2' }]);
  });
  it('テナントごとの同時実行の上限（limit - running）を超えて選ばない', () => {
    const jobs = [j('a', 'a1'), j('a', 'a2'), j('a', 'a3'), j('b', 'b1')];
    const r = pickAgentJobs([t('a', 1, 2), t('b', 0, 5)], jobs, null, 10, 0); // a は残り 1 枠
    expect(r.selected.filter((x) => x.tenant === 'a')).toHaveLength(1);
    expect(r.selected.map((x) => x.job)).toEqual(['a1', 'b1']);
  });
  it('全体の容量（capacity）で打ち切る。0 なら何も選ばず、カーソルはそのまま', () => {
    const jobs = [j('a', 'a1'), j('b', 'b1')];
    expect(pickAgentJobs([t('a'), t('b')], jobs, null, 1, 0).selected).toHaveLength(1);
    expect(pickAgentJobs([t('a'), t('b')], jobs, 'x', 0, 0)).toEqual({ selected: [], cursor: 'x' });
  });
  it('カーソルの次のテナントから始める（前回の最後のテナントの次）。最後まで行ったら先頭へ戻る', () => {
    const jobs = [j('a', 'a1'), j('b', 'b1'), j('c', 'c1')];
    const ts = [t('a'), t('b'), t('c')];
    expect(pickAgentJobs(ts, jobs, 'a', 2, 0).selected.map((x) => x.tenant)).toEqual(['b', 'c']);
    expect(pickAgentJobs(ts, jobs, 'c', 2, 0).selected.map((x) => x.tenant)).toEqual(['a', 'b']);
    expect(pickAgentJobs(ts, jobs, 'b', 3, 0).selected.map((x) => x.tenant)).toEqual(['c', 'a', 'b']);
  });
  it('返すカーソルは最後に選んだテナント。次回はその次から公平に続く', () => {
    const jobs = [j('a', 'a1'), j('a', 'a2'), j('b', 'b1'), j('b', 'b2')];
    const ts = [t('a', 0, 9), t('b', 0, 9)];
    const first = pickAgentJobs(ts, jobs, null, 1, 0);
    expect(first.cursor).toBe('a');
    expect(pickAgentJobs(ts, jobs, first.cursor, 1, 0).selected[0]!.tenant).toBe('b');
  });
  it('期限切れ（expiresAt <= now）のジョブは選ばない。ちょうどは期限切れ', () => {
    const jobs = [j('a', 'old', 100), j('a', 'ok', 101)];
    expect(pickAgentJobs([t('a')], jobs, null, 5, 100).selected).toEqual([{ tenant: 'a', job: 'ok' }]);
  });
  it('ジョブのないテナント・枠のないテナントは飛ばす。何もなければ空でカーソルはそのまま', () => {
    expect(pickAgentJobs([t('a', 2, 2), t('b')], [j('a', 'a1')], null, 5, 0)).toEqual({ selected: [], cursor: null });
  });
  it('不正な入力（未知のテナントのジョブ・重複・負の値）はエラー。容量が不正なら RangeError', () => {
    expect(() => pickAgentJobs([t('a')], [j('zzz', 'x')], null, 1, 0)).toThrow();
    expect(() => pickAgentJobs([t('a'), t('a')], [], null, 1, 0)).toThrow();
    expect(() => pickAgentJobs([t('a', -1, 1)], [], null, 1, 0)).toThrow();
    expect(() => pickAgentJobs([t('a')], [j('a', 'x'), j('a', 'x')], null, 1, 0)).toThrow();
    expect(() => pickAgentJobs([t('a')], [], null, -1, 0)).toThrow(RangeError);
    expect(() => pickAgentJobs([t('a')], [], null, 1, 1.5)).toThrow(RangeError);
  });
});
