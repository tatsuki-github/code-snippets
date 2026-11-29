import { describe, expect, it } from 'vitest';
import { buildKubernetesSandboxJob } from './kubernetesSandboxJobManifest';

const image = 'registry.example.com/app@sha256:' + 'a'.repeat(64);
const job = (over = {}) => ({ name: 'job-1', image, runtime: 'gvisor', seconds: 60, memoryMiB: 256, ...over });
const policy = { images: [image], runtimes: ['gvisor'] };

describe('kubernetesSandboxJobManifest', () => {
  it('期限・再試行なし・終了後の自動削除・隔離用のラベルを持つ Job を作る', () => {
    const m = buildKubernetesSandboxJob(job(), policy);
    expect(m).toMatchObject({ apiVersion: 'batch/v1', kind: 'Job', metadata: { name: 'job-1' } });
    expect(m.spec).toMatchObject({ backoffLimit: 0, activeDeadlineSeconds: 60, ttlSecondsAfterFinished: 600 });
    expect(m.spec.template.metadata.labels).toEqual({ 'isolated-job': 'job-1' });
  });
  it('権限を絞る: 非 root・特権昇格なし・読み取り専用ルート・全 capability 削除・サービスアカウントのトークンなし・指定の実行環境', () => {
    const pod = buildKubernetesSandboxJob(job(), policy).spec.template.spec;
    expect(pod).toMatchObject({ runtimeClassName: 'gvisor', automountServiceAccountToken: false, restartPolicy: 'Never', securityContext: { runAsNonRoot: true, runAsUser: 65532, seccompProfile: { type: 'RuntimeDefault' } } });
    expect(pod.containers[0]!.securityContext).toEqual({ allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ['ALL'] } });
    expect(pod.containers[0]!.image).toBe(image);
  });
  it('資源は要求と上限を同じ値にし（メモリは指定どおり）、書き込み先は容量制限つきの /tmp だけ', () => {
    const c = buildKubernetesSandboxJob(job({ memoryMiB: 512 }), policy).spec.template.spec.containers[0]!;
    expect(c.resources.requests).toEqual(c.resources.limits);
    expect(c.resources.limits.memory).toBe('512Mi');
    expect(c.volumeMounts).toEqual([{ name: 'scratch', mountPath: '/tmp' }]);
  });
  it('承認されていないイメージ・タグだけのイメージ・承認されていない実行環境は拒否する', () => {
    expect(() => buildKubernetesSandboxJob(job(), { images: [], runtimes: ['gvisor'] })).toThrow('Invalid sandbox Job');
    expect(() => buildKubernetesSandboxJob(job({ image: 'app:latest' }), { images: ['app:latest'], runtimes: ['gvisor'] })).toThrow('Invalid sandbox Job');
    expect(() => buildKubernetesSandboxJob(job({ runtime: 'runc' }), policy)).toThrow('Invalid sandbox Job');
  });
  it('名前・実行時間（1〜1800 秒）・メモリ（32〜4096 MiB）の範囲外は拒否する', () => {
    for (const bad of [{ name: 'Job_1' }, { name: '-a' }, { seconds: 0 }, { seconds: 1801 }, { seconds: 1.5 }, { memoryMiB: 16 }, { memoryMiB: 5000 }])
      expect(() => buildKubernetesSandboxJob(job(bad), policy), JSON.stringify(bad)).toThrow('Invalid sandbox Job');
    expect(buildKubernetesSandboxJob(job({ seconds: 1800, memoryMiB: 4096 }), policy).spec.activeDeadlineSeconds).toBe(1800);
  });
});
