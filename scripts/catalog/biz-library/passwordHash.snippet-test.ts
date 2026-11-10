
import { describe, expect, it } from 'vitest';
import { hashPassword, needsRehash, verifyPassword } from './passwordHash';

describe('passwordHash', () => {
  it('ハッシュと検証、ソルトの違い、誤パスワード', async () => {
    const a = await hashPassword('correct horse');
    const b = await hashPassword('correct horse');
    expect(a).not.toBe(b);
    expect(await verifyPassword('correct horse', a)).toBe(true);
    expect(await verifyPassword('correct horsE', a)).toBe(false);
    expect(await verifyPassword('', a)).toBe(false);
  });
  it('NFKC 正規化: 全角と半角の同じパスワードは一致する', async () => {
    expect(await verifyPassword('ＡＢＣＤ１２３４', await hashPassword('ABCD1234'))).toBe(true);
  });
  it('壊れた保存値・巨大パラメーター・長大入力は例外にせず false', async () => {
    for (const bad of ['', 'plain', 'scrypt$1$1$1$AAAA$AAAA', 'scrypt$1048577$8$1$AAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAA', 'scrypt$32768$8$1$!!$!!']) expect(await verifyPassword('x', bad)).toBe(false);
    expect(await verifyPassword('x'.repeat(5000), await hashPassword('x'))).toBe(false);
    await expect(hashPassword('x'.repeat(5000))).rejects.toThrow(RangeError);
  });
  it('needsRehash: 弱いパラメーターの旧ハッシュを検出する', async () => {
    const weak = await hashPassword('pw', { N: 2 ** 14 });
    expect(needsRehash(weak)).toBe(true);
    expect(needsRehash(await hashPassword('pw'))).toBe(false);
    expect(needsRehash('garbage')).toBe(true);
    expect(await verifyPassword('pw', weak)).toBe(true);
  });
});
