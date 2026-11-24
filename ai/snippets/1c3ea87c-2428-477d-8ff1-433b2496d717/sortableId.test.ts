import { describe, expect, it } from 'vitest';
import { ulidGenerator, ulidTime, uuidv7Generator, uuidv7Time } from './sortableId';

const fixedRandom = (fill: number) => (b: Uint8Array) => b.fill(fill);

describe('uuidv7', () => {
  it('RFC 9562 の形式（version 7・variant 10）で、時刻を取り出せる', () => {
    const gen = uuidv7Generator({ now: () => 0x017f22e279b0 });
    const id = gen();
    expect(id).toMatch(/^017f22e2-79b0-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(uuidv7Time(id)).toBe(0x017f22e279b0);
    expect(uuidv7Time('550e8400-e29b-41d4-a716-446655440000')).toBeNull(); // v4
  });

  it('同じミリ秒・時計の巻き戻り・カウンタのあふれでも厳密に増加する', () => {
    let t = 1_700_000_000_000;
    const gen = uuidv7Generator({ now: () => t, random: fixedRandom(0xff) });
    const ids: string[] = [];
    for (let i = 0; i < 5000; i++) ids.push(gen()); // 4096 個を超える
    t -= 10_000; // 時計が戻る
    for (let i = 0; i < 10; i++) ids.push(gen());
    for (let i = 1; i < ids.length; i++) expect(ids[i - 1]! < ids[i]!).toBe(true);
    expect(uuidv7Time(ids[ids.length - 1]!)).toBeGreaterThanOrEqual(1_700_000_000_000);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('ulid', () => {
  it('仕様の例の時刻を符号化し、26 文字の Crockford Base32 になる', () => {
    const gen = ulidGenerator({ now: () => 1469918176385, random: fixedRandom(0) });
    const id = gen();
    expect(id).toBe('01ARYZ6S41' + '0'.repeat(16));
    expect(ulidTime(id)).toBe(1469918176385);
    expect(ulidTime(id.toLowerCase().replace(/0/g, 'o'))).toBe(1469918176385); // 小文字・O を 0 と読む
    expect(ulidTime('8ZZZZZZZZZZZZZZZZZZZZZZZZZ')).toBeNull(); // 48 bit を超える
    expect(ulidTime('short')).toBeNull();
  });

  it('同じミリ秒は乱数部を +1、あふれたら時刻を進めて単調増加を保つ', () => {
    const gen = ulidGenerator({ now: () => 1000, random: fixedRandom(31) }); // 乱数部が最大値から始まる
    const a = gen();
    const b = gen();
    expect(a.slice(10)).toBe('Z'.repeat(16));
    expect(ulidTime(b)).toBe(1001);
    expect(a < b).toBe(true);
    const g2 = ulidGenerator({ now: () => 5, random: fixedRandom(0) });
    expect(g2().slice(-2)).toBe('00');
    expect(g2().slice(-2)).toBe('01');
    expect(() => ulidGenerator({ now: () => 2 ** 48 })()).toThrow(RangeError);
  });
});
