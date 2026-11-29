import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifySriAsset } from './sriAssetIntegrity';

const data = new TextEncoder().encode('console.log("hello")');
const sri = (alg: string, d: Uint8Array = data) => `${alg}-${createHash(alg).update(d).digest('base64')}`;
const wrong = new TextEncoder().encode('other');

describe('sriAssetIntegrity', () => {
  it('Subresource Integrity の指定とファイルの内容が一致すれば matches', async () => {
    expect(await verifySriAsset(data, sri('sha384'))).toEqual({ algorithm: 'sha384', matches: true });
    expect(await verifySriAsset(data, sri('sha256', wrong))).toEqual({ algorithm: 'sha256', matches: false });
  });
  it('複数のアルゴリズムがあれば、最も強いもの（sha512 > sha384 > sha256）だけで判定する（弱い一致で通さない）', async () => {
    expect(await verifySriAsset(data, `${sri('sha256')} ${sri('sha512', wrong)}`)).toEqual({ algorithm: 'sha512', matches: false });
    expect(await verifySriAsset(data, `${sri('sha256', wrong)} ${sri('sha512')}`)).toEqual({ algorithm: 'sha512', matches: true });
  });
  it('同じアルゴリズムの候補が複数あれば、どれか 1 つの一致でよい（鍵の更新などで併記する場合）', async () => {
    expect((await verifySriAsset(data, `${sri('sha256', wrong)} ${sri('sha256')}`)).matches).toBe(true);
  });
  it('未対応のアルゴリズム（md5 など）は無視する。対応するものが 1 つも無ければ拒否する', async () => {
    expect((await verifySriAsset(data, `md5-AAAA ${sri('sha256')}`)).matches).toBe(true);
    await expect(verifySriAsset(data, 'md5-AAAA')).rejects.toThrow('No supported SRI hash');
    await expect(verifySriAsset(data, '')).rejects.toThrow('No supported SRI hash');
  });
  it('ダイジェストの長さが違う・Base64 が壊れている・指定が長すぎる場合は拒否する', async () => {
    await expect(verifySriAsset(data, 'sha256-AAAA')).rejects.toThrow('Invalid SRI digest length');
    await expect(verifySriAsset(data, 'sha256-@@@@')).rejects.toThrow(SyntaxError);
    await expect(verifySriAsset(data, 'x'.repeat(8193))).rejects.toThrow(RangeError);
  });
  it('部分ビュー（subarray）でも、そのビューの範囲だけを検証する', async () => {
    const big = new Uint8Array([9, ...data, 9]);
    expect((await verifySriAsset(big.subarray(1, 1 + data.length), sri('sha256'))).matches).toBe(true);
  });
});
