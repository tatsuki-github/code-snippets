import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { blindIndex, createFieldCipher, FieldCryptoError, maskTail } from '../scripts/catalog/biz-library/fieldCrypto';

const k1 = randomBytes(32).toString('base64');
const k2 = randomBytes(32).toString('base64');
describe('fieldCrypto', () => {
  it('暗号化→復号（日本語・空文字・長文）。同じ平文でも毎回違う暗号文で、平文を含まない', () => {
    const c = createFieldCipher([{ id: 'a', key: k1 }], 'a');
    for (const p of ['', '0123456789', '山田 太郎 😀', 'x'.repeat(10_000)]) expect(c.decrypt(c.encrypt(p, 'r:1'), 'r:1')).toBe(p);
    const [x, y] = [c.encrypt('0123456789'), c.encrypt('0123456789')];
    expect(x).not.toBe(y);
    expect(x).not.toContain('0123456789');
  });
  it('改ざん・別の行への貼り替え（aad 不一致）・別の鍵は auth_failed、形式不正は malformed', () => {
    const c = createFieldCipher([{ id: 'a', key: k1 }], 'a');
    const t = c.encrypt('secret', 'r:1');
    expect(() => c.decrypt(t, 'r:2')).toThrow(expect.objectContaining({ code: 'auth_failed' }));
    const parts = t.split('.');
    const flipped = Buffer.from(parts[3]!, 'base64url'); flipped[0] = flipped[0]! ^ 1;
    expect(() => c.decrypt([...parts.slice(0, 3), flipped.toString('base64url')].join('.'), 'r:1')).toThrow(FieldCryptoError);
    expect(() => createFieldCipher([{ id: 'a', key: k2 }], 'a').decrypt(t, 'r:1')).toThrow(expect.objectContaining({ code: 'auth_failed' }));
    for (const bad of ['', 'v1.a.x', 'v2.a.AAAA.AAAA', 'v1.a.AAAA.AAAA']) expect(() => c.decrypt(bad)).toThrow(FieldCryptoError);
  });
  it('鍵のローテーション: 古い鍵のデータも読め、新しい書き込みは新しい鍵。未知の鍵 ID は unknown_key', () => {
    const old = createFieldCipher([{ id: 'a', key: k1 }], 'a');
    const t = old.encrypt('v');
    const next = createFieldCipher([{ id: 'a', key: k1 }, { id: 'b', key: k2 }], 'b');
    expect(next.decrypt(t)).toBe('v');
    expect(next.needsRotation(t)).toBe(true);
    const t2 = next.encrypt('v');
    expect(next.needsRotation(t2)).toBe(false);
    expect(t2.split('.')[1]).toBe('b');
    expect(() => createFieldCipher([{ id: 'b', key: k2 }], 'b').decrypt(t)).toThrow(expect.objectContaining({ code: 'unknown_key' }));
  });
  it('鍵の検証: 32 バイト以外・重複 ID・activeId なし・不正な ID を拒否', () => {
    expect(() => createFieldCipher([{ id: 'a', key: 'c2hvcnQ=' }], 'a')).toThrow(RangeError);
    expect(() => createFieldCipher([{ id: 'a', key: k1 }, { id: 'a', key: k2 }], 'a')).toThrow(RangeError);
    expect(() => createFieldCipher([{ id: 'a', key: k1 }], 'z')).toThrow(RangeError);
    expect(() => createFieldCipher([{ id: 'a.b', key: k1 }], 'a.b')).toThrow(RangeError);
  });
  it('blindIndex: 同じ値は同じ、全角半角は同一視、秘密が違えば別、短い秘密は拒否', () => {
    const s = 'index-secret-index-secret';
    expect(blindIndex(s, '0123456789')).toBe(blindIndex(s, '０１２３４５６７８９'));
    expect(blindIndex(s, '0123456789')).not.toBe(blindIndex(s, '0123456780'));
    expect(blindIndex(s, 'a')).not.toBe(blindIndex('other-secret-other-secret', 'a'));
    expect(() => blindIndex('short', 'a')).toThrow(RangeError);
  });
  it('maskTail', () => {
    expect(maskTail('0123456789')).toBe('******6789');
    expect(maskTail('123')).toBe('***');
    expect(maskTail('山田太郎さん', 2)).toBe('****さん');
  });
});
