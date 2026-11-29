import { describe, expect, it } from 'vitest';
import { buildJobNetworkPolicy } from './kubernetesJobNetworkPolicy';

describe('kubernetesJobNetworkPolicy', () => {
  it('Job の Pod を対象に、受信はすべて拒否、送信は許可した相手と TCP ポートだけにする', () => {
    const p = buildJobNetworkPolicy('sandbox', 'job-1', [{ namespace: 'data', app: 'db', port: 5432 }]);
    expect(p).toEqual({
      apiVersion: 'networking.k8s.io/v1', kind: 'NetworkPolicy', metadata: { name: 'job-1', namespace: 'sandbox' },
      spec: {
        podSelector: { matchLabels: { 'isolated-job': 'job-1' } }, policyTypes: ['Ingress', 'Egress'], ingress: [],
        egress: [{ to: [{ namespaceSelector: { matchLabels: { 'kubernetes.io/metadata.name': 'data' } }, podSelector: { matchLabels: { app: 'db' } } }], ports: [{ protocol: 'TCP', port: 5432 }] }],
      },
    });
  });
  it('相手を指定しなければ、送信も全拒否（egress が空）', () => {
    const p = buildJobNetworkPolicy('sandbox', 'job-1', []);
    expect(p.spec.egress).toEqual([]);
    expect(p.spec.policyTypes).toEqual(['Ingress', 'Egress']);
  });
  it('相手ごとに 1 つのルール。10 件まで', () => {
    const peers = Array.from({ length: 10 }, (_, i) => ({ namespace: 'ns', app: 'a' + i, port: 8000 + i }));
    expect(buildJobNetworkPolicy('s', 'j', peers).spec.egress).toHaveLength(10);
    expect(() => buildJobNetworkPolicy('s', 'j', [...peers, peers[0]!])).toThrow('Invalid job network scope');
  });
  it('名前（ラベル）の形式違い・ポートの範囲外は拒否する', () => {
    const peer = { namespace: 'ns', app: 'a', port: 80 };
    for (const bad of ['Sandbox', '-x', 'x-', 'a_b', '', 'a'.repeat(64)]) expect(() => buildJobNetworkPolicy(bad, 'j', []), bad).toThrow();
    expect(() => buildJobNetworkPolicy('s', 'Bad Job', [])).toThrow();
    expect(() => buildJobNetworkPolicy('s', 'j', [{ ...peer, port: 0 }])).toThrow();
    expect(() => buildJobNetworkPolicy('s', 'j', [{ ...peer, port: 65536 }])).toThrow();
    expect(() => buildJobNetworkPolicy('s', 'j', [{ ...peer, app: 'A' }])).toThrow();
    expect(buildJobNetworkPolicy('s', 'j', [{ ...peer, port: 65535 }]).spec.egress).toHaveLength(1);
    expect(buildJobNetworkPolicy('a', 'b', []).metadata.name).toBe('b');
  });
});
