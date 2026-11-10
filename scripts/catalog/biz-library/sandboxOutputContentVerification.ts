import { verifyOciBlob } from './ociBlobDescriptorVerify';

type Declaration = { job: string; key: string; mime: string; digest: string; size: number };
type Transfer = { job: string; key: string; mime: string; bytes: Uint8Array };

export async function validateSandboxArtifact(declared: Declaration, transfer: Transfer, limit: number) {
  if (!declared.job || !/^[a-z][a-z0-9_.-]{0,63}$/.test(declared.key) ||
      !declared.mime || declared.job !== transfer.job || declared.key !== transfer.key || declared.mime !== transfer.mime) {
    throw new Error('Sandbox artifact scope mismatch');
  }
  const digest = await verifyOciBlob(transfer.bytes, declared, limit);
  return { key: declared.key, digest, size: declared.size };
}
