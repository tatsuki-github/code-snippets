type Job = { name: string; image: string; entrypoint: string; args: string[]; memoryMiB: number; cpus: number; pids: number };

export function planDockerIsolatedJob(job: Job, approvedImages: readonly string[]) {
  if (!/^[a-z][a-z0-9-]{0,62}$/.test(job.name) ||
      !/^[a-z0-9]+[a-z0-9./_:-]*@sha256:[a-f0-9]{64}$/.test(job.image) || !approvedImages.includes(job.image)) {
    throw new Error('Docker job or image not approved');
  }
  if (!/^\/(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(job.entrypoint) ||
      !Array.isArray(job.args) || job.args.length > 32 ||
      job.args.some((arg) => typeof arg !== 'string' || arg.length > 4096 || arg.includes('\0'))) {
    throw new TypeError('Invalid container command');
  }
  if (!Number.isSafeInteger(job.memoryMiB) || job.memoryMiB < 32 || job.memoryMiB > 4096 ||
      !Number.isFinite(job.cpus) || job.cpus < 0.1 || job.cpus > 4 ||
      !Number.isSafeInteger(job.pids) || job.pids < 8 || job.pids > 256) {
    throw new RangeError('Invalid container resource limits');
  }
  return ['create', '--name', job.name, '--pull=never', '--network=none',
    '--read-only', '--tmpfs', '/tmp:rw,noexec,nosuid,nodev,size=16m', '--user=65532:65532',
    '--no-healthcheck', '--cap-drop=ALL', '--security-opt=no-new-privileges=true', '--init',
    '--memory=' + job.memoryMiB + 'm', '--memory-swap=' + job.memoryMiB + 'm',
    '--cpus=' + job.cpus.toFixed(2), '--pids-limit=' + job.pids,
    '--entrypoint', job.entrypoint, job.image, ...job.args];
}
