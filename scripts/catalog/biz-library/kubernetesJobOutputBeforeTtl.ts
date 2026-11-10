type Job = { uid: string; finishedAt: number; ttlSeconds: number };
type Receipt = { uid: string; digest: string };

export function decideKubernetesOutput(job: Job, expectedUid: string, receipt: Receipt | null, now: number, reserveMs: number) {
  const expiresAt = job.finishedAt + job.ttlSeconds * 1000;
  if (!job.uid || job.uid !== expectedUid || ![job.finishedAt, job.ttlSeconds, now, reserveMs, expiresAt].every(Number.isSafeInteger) ||
      job.finishedAt > now || job.ttlSeconds < 0 || reserveMs < 0) throw new Error('Invalid output collection scope');
  if (receipt?.uid === job.uid && /^sha256:[a-f0-9]{64}$/.test(receipt.digest)) return { state: 'committed', digest: receipt.digest };
  if (expiresAt - now <= reserveMs) return { state: 'ttl_risk', expiresAt };
  return { state: 'collect', expiresAt };
}
