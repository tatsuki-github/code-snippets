type Job = { name: string; image: string; runtime: string; seconds: number; memoryMiB: number };
const dnsLabel = /^[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function buildKubernetesSandboxJob(job: Job, policy: { images: string[]; runtimes: string[] }) {
  if (!dnsLabel.test(job.name) || !dnsLabel.test(job.runtime) || !policy.runtimes.includes(job.runtime) ||
      !/^[a-z0-9]+[a-z0-9./_:-]*@sha256:[a-f0-9]{64}$/.test(job.image) || !policy.images.includes(job.image) ||
      !Number.isSafeInteger(job.seconds) || job.seconds < 1 || job.seconds > 1800 ||
      !Number.isSafeInteger(job.memoryMiB) || job.memoryMiB < 32 || job.memoryMiB > 4096) {
    throw new Error('Invalid sandbox Job specification');
  }
  const resources = { cpu: '500m', memory: job.memoryMiB + 'Mi', 'ephemeral-storage': '128Mi' };
  return {
    apiVersion: 'batch/v1', kind: 'Job', metadata: { name: job.name },
    spec: { backoffLimit: 0, activeDeadlineSeconds: job.seconds, ttlSecondsAfterFinished: 600,
      template: { metadata: { labels: { 'isolated-job': job.name } }, spec: {
        runtimeClassName: job.runtime, automountServiceAccountToken: false, restartPolicy: 'Never',
        securityContext: { runAsNonRoot: true, runAsUser: 65532, runAsGroup: 65532, seccompProfile: { type: 'RuntimeDefault' } },
        containers: [{ name: 'worker', image: job.image, resources: { requests: resources, limits: resources },
          securityContext: { allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ['ALL'] } },
          volumeMounts: [{ name: 'scratch', mountPath: '/tmp' }] }],
        volumes: [{ name: 'scratch', emptyDir: { sizeLimit: '16Mi' } }],
      } },
    },
  };
}
