import { bytesFromBase64 } from './protocolBytes';

const widths = { sha256: 32, sha384: 48, sha512: 64 } as const;
type Hash = keyof typeof widths;

export async function verifySriAsset(data: Uint8Array, metadata: string) {
  const hashes = new Map<Hash, Uint8Array[]>();
  if (metadata.length > 8192) throw new RangeError('SRI metadata limit exceeded');
  for (const token of metadata.trim().split(/\s+/)) {
    const separator = token.indexOf('-');
    const name = token.slice(0, separator);
    if (separator < 0 || !Object.hasOwn(widths, name)) continue;
    const algorithm = name as Hash;
    const value = token.slice(separator + 1).replace(/-/g, '+').replace(/_/g, '/');
    const bytes = bytesFromBase64(value, 64);
    if (bytes.length !== widths[algorithm]) throw new SyntaxError('Invalid SRI digest length');
    hashes.set(algorithm, [...(hashes.get(algorithm) ?? []), bytes]);
  }
  const algorithm = (['sha512', 'sha384', 'sha256'] as const).find((name) => hashes.has(name));
  if (!algorithm) throw new SyntaxError('No supported SRI hash');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-' + algorithm.slice(3), new Uint8Array(data)));
  return { algorithm, matches: hashes.get(algorithm)!.some((hash) => hash.every((byte, i) => byte === digest[i])) };
}
