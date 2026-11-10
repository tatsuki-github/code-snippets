
import { describe, expect, it } from 'vitest';
import { clearCookie, parseCookies, serializeCookie, signValue, unsignValue } from './cookies';

describe('cookies', () => {
  it('parse: 複数・クォート・エンコード・同名は先勝ち・prototype 汚染なし', () => {
    const c = parseCookies('a=1; b="x y"; c=%E3%81%82; a=2; __proto__=evil');
    expect(c.a).toBe('1');
    expect(c.b).toBe('x y');
    expect(c.c).toBe('あ');
    expect(({} as Record<string, unknown>).evil).toBeUndefined();
    expect(parseCookies(null)).toEqual({});
  });
  it('serialize: 既定は HttpOnly; Secure; SameSite=Lax; Path=/', () => {
    const s = serializeCookie('sid', 'v a;l', { maxAgeSec: 60 });
    expect(s).toBe('sid=v%20a%3Bl; Path=/; Max-Age=60; HttpOnly; Secure; SameSite=Lax');
  });
  it('不正な名前・属性インジェクション・SameSite=None 単独・__Host- 違反を拒否', () => {
    expect(() => serializeCookie('bad name', 'v')).toThrow();
    expect(() => serializeCookie('a', 'v', { path: '/; Domain=evil' })).toThrow();
    expect(() => serializeCookie('a', 'v', { sameSite: 'None', secure: false })).toThrow();
    expect(() => serializeCookie('__Host-a', 'v', { domain: 'example.com' })).toThrow();
    expect(() => serializeCookie('__Host-a', 'v', { path: '/x' })).toThrow();
    expect(serializeCookie('__Host-a', 'v')).toContain('Secure');
  });
  it('clearCookie は即時失効する', () => expect(clearCookie('sid')).toMatch(/Max-Age=0.*Expires=Thu, 01 Jan 1970/));
  it('署名: 往復と改ざん検出（値・署名・別の鍵・形式違反）', async () => {
    const signed = await signValue('sess_1', 'k1');
    expect(await unsignValue(signed, 'k1')).toBe('sess_1');
    expect(await unsignValue(signed, 'k2')).toBeNull();
    expect(await unsignValue(signed.replace('sess_1', 'sess_2'), 'k1')).toBeNull();
    expect(await unsignValue(signed.slice(0, -1) + (signed.endsWith('0') ? '1' : '0'), 'k1')).toBeNull();
    expect(await unsignValue('nosig', 'k1')).toBeNull();
    expect(await unsignValue('v.zzzz', 'k1')).toBeNull();
    expect(await unsignValue(await signValue('a.b.c', 'k'), 'k')).toBe('a.b.c');
  });
});
