import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyGitLfsObject } from './gitLfsObject';

const bytes = new TextEncoder().encode('hello lfs object');
const oid = createHash('sha256').update(bytes).digest('hex');
const pointer = (o: string, size: number | string) => `version https://git-lfs.github.com/spec/v1\noid sha256:${o}\nsize ${size}\n`;

describe('gitLfsObject', () => {
  it('ポインタの oid・サイズと実体が一致する（チャンク分割・非同期でも）', async () => {
    const r = await verifyGitLfsObject(pointer(oid, bytes.length), [bytes.slice(0, 5), bytes.slice(5)]);
    expect(r).toEqual({ size: String(bytes.length), oid, matched: true });
    async function* gen() { yield bytes.slice(0, 3); yield bytes.slice(3); }
    expect((await verifyGitLfsObject(pointer(oid, bytes.length), gen())).matched).toBe(true);
  });
  it('内容が違う・足りないときは matched=false', async () => {
    expect((await verifyGitLfsObject(pointer(oid, bytes.length), [new TextEncoder().encode('tampered lfs obj')])).matched).toBe(false);
    expect((await verifyGitLfsObject(pointer(oid, bytes.length), [bytes.slice(0, 4)])).matched).toBe(false);
  });
  it('宣言サイズを超えた時点で打ち切る（巨大ファイルを読み切らない）', async () => {
    await expect(verifyGitLfsObject(pointer(oid, 4), [bytes])).rejects.toThrow(RangeError);
  });
  it('ポインタの形式が違えば拒否する', async () => {
    await expect(verifyGitLfsObject('version x\n', [])).rejects.toThrow(SyntaxError);
    await expect(verifyGitLfsObject(pointer(oid.toUpperCase(), 3), [])).rejects.toThrow(SyntaxError);
    await expect(verifyGitLfsObject(pointer(oid, '007'), [])).rejects.toThrow(SyntaxError);
    await expect(verifyGitLfsObject(pointer(oid, 3).trimEnd(), [])).rejects.toThrow(SyntaxError);
  });
});
