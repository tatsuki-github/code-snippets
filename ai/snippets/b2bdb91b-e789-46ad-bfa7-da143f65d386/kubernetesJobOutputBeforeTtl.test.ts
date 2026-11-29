import { describe, expect, it } from 'vitest';
import { decideKubernetesOutput } from './kubernetesJobOutputBeforeTtl';

const job = { uid: 'u1', finishedAt: 1_000_000, ttlSeconds: 600 }; // 消える時刻 = 1_600_000
const digest = 'sha256:' + 'a'.repeat(64);

describe('kubernetesJobOutputBeforeTtl', () => {
  it('TTL までに余裕があれば、出力を回収する', () => {
    expect(decideKubernetesOutput(job, 'u1', null, 1_100_000, 60_000)).toEqual({ state: 'collect', expiresAt: 1_600_000 });
  });
  it('残りが予備時間以下になったら ttl_risk（ちょうども含む）', () => {
    expect(decideKubernetesOutput(job, 'u1', null, 1_540_000, 60_000)).toEqual({ state: 'ttl_risk', expiresAt: 1_600_000 });
    expect(decideKubernetesOutput(job, 'u1', null, 1_539_999, 60_000).state).toBe('collect');
    expect(decideKubernetesOutput(job, 'u1', null, 1_700_000, 60_000).state).toBe('ttl_risk');
  });
  it('同じ Job の受領記録（ダイジェスト）があれば、期限に関係なく committed', () => {
    expect(decideKubernetesOutput(job, 'u1', { uid: 'u1', digest }, 1_700_000, 60_000)).toEqual({ state: 'committed', digest });
  });
  it('別の Job の受領記録・形式の違うダイジェストは受領とみなさない', () => {
    expect(decideKubernetesOutput(job, 'u1', { uid: 'u2', digest }, 1_100_000, 60_000).state).toBe('collect');
    expect(decideKubernetesOutput(job, 'u1', { uid: 'u1', digest: 'sha256:short' }, 1_100_000, 60_000).state).toBe('collect');
  });
  it('Job の UID が期待と違う（作り直された）・時刻や値が不正なら拒否する', () => {
    expect(() => decideKubernetesOutput(job, 'other', null, 1_100_000, 0)).toThrow('Invalid output collection scope');
    expect(() => decideKubernetesOutput(job, 'u1', null, 999_999, 0)).toThrow(); // 終了前の時刻
    expect(() => decideKubernetesOutput({ ...job, ttlSeconds: -1 }, 'u1', null, 1_100_000, 0)).toThrow();
    expect(() => decideKubernetesOutput(job, 'u1', null, 1_100_000, -1)).toThrow();
  });
});
