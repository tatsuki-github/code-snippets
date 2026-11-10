export async function verifyOciBlob(bytes: Uint8Array, descriptor: { digest: string; size: number }, limit: number) {
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(descriptor.size) || descriptor.size < 0 ||
      !/^sha256:[a-f0-9]{64}$/.test(descriptor.digest)) throw new TypeError('Invalid OCI descriptor');
  if (bytes.byteLength > limit || bytes.byteLength !== descriptor.size) throw new Error('OCI blob size mismatch');
  const result = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)));
  const digest = 'sha256:' + [...result].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  if (digest !== descriptor.digest) throw new Error('OCI blob digest mismatch');
  return digest;
}
