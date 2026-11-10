type Peer = { namespace: string; app: string; port: number };
const label = /^[a-z][a-z0-9-]{0,61}[a-z0-9]$|^[a-z]$/;

export function buildJobNetworkPolicy(namespace: string, job: string, peers: Peer[]) {
  if (!label.test(namespace) || !label.test(job) || peers.length > 10 || peers.some(({ namespace, app, port }) =>
    !label.test(namespace) || !label.test(app) || !Number.isSafeInteger(port) || port < 1 || port > 65535)) {
    throw new Error('Invalid job network scope');
  }
  return { apiVersion: 'networking.k8s.io/v1', kind: 'NetworkPolicy', metadata: { name: job, namespace },
    spec: { podSelector: { matchLabels: { 'isolated-job': job } }, policyTypes: ['Ingress', 'Egress'], ingress: [],
      egress: peers.map((peer) => ({
        to: [{ namespaceSelector: { matchLabels: { 'kubernetes.io/metadata.name': peer.namespace } },
          podSelector: { matchLabels: { app: peer.app } } }],
        ports: [{ protocol: 'TCP', port: peer.port }],
      })),
    },
  };
}
