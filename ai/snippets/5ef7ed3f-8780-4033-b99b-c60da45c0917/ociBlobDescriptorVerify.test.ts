import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyOciBlob } from './ociBlobDescriptorVerify';

const bytes = new TextEncoder().encode('layer-content');
const digest = 'sha256:' + createHash('sha256').update(bytes).digest('hex');

describe('ociBlobDescriptorVerify', () => {
  it('サイズとダイジェストが記述子と一致すれば、ダイジェストを返す', async () => {
    expect(await verifyOciBlob(bytes, { digest, size: bytes.length }, 1000)).toBe(digest);
  });
  it('サイズの不一致・上限超過は、ダイジェストの計算前に拒否する', async () => {
    await expect(verifyOciBlob(bytes, { digest, size: bytes.length + 1 }, 1000)).rejects.toThrow('size mismatch');
    await expect(verifyOciBlob(bytes, { digest, size: bytes.length }, bytes.length - 1)).rejects.toThrow('size mismatch');
    expect(await verifyOciBlob(bytes, { digest, size: bytes.length }, bytes.length)).toBe(digest);
  });
  it('内容が改ざんされていれば（同じ長さでも）ダイジェストの不一致', async () => {
    const tampered = new TextEncoder().encode('layer-contenX');
    await expect(verifyOciBlob(tampered, { digest, size: tampered.length }, 1000)).rejects.toThrow('digest mismatch');
  });
  it('空の blob も検証できる。記述子の形式違い（大文字・別アルゴリズム・桁違い）・不正な上限は拒否する', async () => {
    const empty = 'sha256:' + createHash('sha256').update('').digest('hex');
    expect(await verifyOciBlob(new Uint8Array(0), { digest: empty, size: 0 }, 1)).toBe(empty);
    for (const bad of [digest.toUpperCase(), 'sha512:' + 'a'.repeat(64), 'sha256:abc', digest.replace('sha256:', '')])
      await expect(verifyOciBlob(bytes, { digest: bad, size: bytes.length }, 1000), bad).rejects.toThrow(TypeError);
    await expect(verifyOciBlob(bytes, { digest, size: -1 }, 1000)).rejects.toThrow(TypeError);
    await expect(verifyOciBlob(bytes, { digest, size: bytes.length }, 0)).rejects.toThrow(TypeError);
  });
  it('部分ビュー（subarray）でも、そのビューの範囲だけを検証する', async () => {
    const big = new Uint8Array([9, 9, ...bytes, 9]);
    expect(await verifyOciBlob(big.subarray(2, 2 + bytes.length), { digest, size: bytes.length }, 1000)).toBe(digest);
  });
});
