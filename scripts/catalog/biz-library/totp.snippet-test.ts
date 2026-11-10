
import { describe, expect, it } from 'vitest';
import { base32Decode, base32Encode, hotp, otpauthUri, totp, verifyTotp } from './totp';

describe('totp', () => {
  const secret = new TextEncoder().encode('12345678901234567890');
  it('RFC 4226 の HOTP テストベクトル', async () => {
    const expected = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
    for (let i = 0; i < 10; i++) expect(await hotp(secret, i)).toBe(expected[i]);
  });
  it('RFC 6238 の TOTP テストベクトル（SHA-1, 8桁）', async () => {
    const b32 = base32Encode(secret);
    for (const [t, code] of [[59, '94287082'], [1111111109, '07081804'], [1234567890, '89005924'], [2000000000, '69279037']] as const) expect(await totp(b32, { now: t * 1000, digits: 8 })).toBe(code);
  });
  it('base32 往復と不正文字の拒否', () => {
    for (const len of [0, 1, 2, 3, 4, 5, 10, 20]) {
      const bytes = Uint8Array.from({ length: len }, (_, i) => (i * 37 + 11) & 255);
      expect([...base32Decode(base32Encode(bytes))]).toEqual([...bytes]);
    }
    expect(base32Encode(new TextEncoder().encode('foobar'))).toBe('MZXW6YTBOI');
    expect(() => base32Decode('A1')).toThrow();
  });
  it('verifyTotp: 許容窓・形式不正・counter を返す', async () => {
    const b32 = base32Encode(secret);
    const now = 1_700_000_000_000;
    const code = await totp(b32, { now });
    expect(await verifyTotp(b32, code, { now })).toBe(Math.floor(now / 30000));
    expect(await verifyTotp(b32, code, { now: now + 30_000 })).toBe(Math.floor(now / 30000)); // 1 ステップ遅れは許容
    expect(await verifyTotp(b32, code, { now: now + 90_000 })).toBeNull();
    expect(await verifyTotp(b32, '12345', { now })).toBeNull();
    expect(await verifyTotp(b32, 'abcdef', { now })).toBeNull();
    expect(await verifyTotp(b32, code.slice(0, 3) + ' ' + code.slice(3), { now })).not.toBeNull();
  });
  it('otpauth URI', () => {
    const u = new URL(otpauthUri({ secret: 'ABC', account: 'a@b.com', issuer: 'My App' }));
    expect(u.protocol).toBe('otpauth:');
    expect(u.searchParams.get('secret')).toBe('ABC');
    expect(decodeURIComponent(u.pathname)).toContain('My App:a@b.com');
  });
});
