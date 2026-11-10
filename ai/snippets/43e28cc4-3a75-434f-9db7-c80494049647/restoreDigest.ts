import { sha256Hex } from './canonicalJson';

export type BackupDigest = { path: string; sha256: string };
export type RestoredFile = { path: string; bytes: Uint8Array };
export type RestoreCheck = {
  ok: boolean;
  matched: number;
  missing: string[];
  unexpected: string[];
  mismatch: { path: string; expected: string; actual: string }[];
};

function filePath(path: string): string {
  if (typeof path !== 'string' || /[\\:\u0000-\u001f]/.test(path) || path.split('/').some((part) => !part || part === '.' || part === '..')) {
    throw new TypeError('正規化済みの相対パスが必要です');
  }
  return path;
}

/** 信頼できる SHA-256 マニフェストに照らして、呼び出し側で読み取った復元済みバイト列を照合する。 */
export function verifyRestoredFiles(manifest: readonly BackupDigest[], restored: Iterable<RestoredFile>): RestoreCheck {
  if (!Array.isArray(manifest) || manifest.length === 0) throw new TypeError('マニフェストが 1 件以上必要です');
  const pending = new Map<string, string>();
  for (const entry of manifest) {
    const path = filePath(entry?.path);
    if (pending.has(path) || typeof entry.sha256 !== 'string' || !/^[\da-f]{64}$/i.test(entry.sha256)) {
      throw new TypeError(`マニフェストの SHA-256 が不正またはパスが重複しています: ${path}`);
    }
    pending.set(path, entry.sha256.toLowerCase());
  }
  const seen = new Set<string>();
  const unexpected: string[] = [];
  const mismatch: RestoreCheck['mismatch'] = [];
  let matched = 0;
  for (const file of restored) {
    const path = filePath(file?.path);
    if (seen.has(path) || !(file.bytes instanceof Uint8Array)) throw new TypeError(`復元ファイルが不正または重複しています: ${path}`);
    seen.add(path);
    const expected = pending.get(path);
    if (expected === undefined) {
      unexpected.push(path);
      continue;
    }
    pending.delete(path);
    const actual = sha256Hex(file.bytes);
    if (actual === expected) matched++;
    else mismatch.push({ path, expected, actual });
  }
  const missing = [...pending.keys()];
  return { ok: missing.length === 0 && unexpected.length === 0 && mismatch.length === 0, matched, missing, unexpected, mismatch };
}
