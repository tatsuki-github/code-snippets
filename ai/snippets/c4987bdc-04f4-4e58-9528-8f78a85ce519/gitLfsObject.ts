import { createHash } from 'node:crypto';

export async function verifyGitLfsObject(pointer: string, chunks: AsyncIterable<Uint8Array> | Iterable<Uint8Array>) {
  const match = /^version https:\/\/git-lfs\.github\.com\/spec\/v1\noid sha256:([a-f0-9]{64})\nsize (0|[1-9]\d*)\n$/.exec(pointer);
  if (pointer.length >= 1024 || !match) throw new SyntaxError('Invalid Git LFS pointer');
  const expectedSize = BigInt(match[2]);
  const hash = createHash('sha256');
  let size = 0n;
  for await (const chunk of chunks) {
    size += BigInt(chunk.byteLength);
    if (size > expectedSize) throw new RangeError('Git LFS object exceeds declared size');
    hash.update(chunk);
  }
  const oid = hash.digest('hex');
  return { size: size.toString(), oid, matched: size === expectedSize && oid === match[1] };
}
