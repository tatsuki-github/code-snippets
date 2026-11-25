import { describe, expect, it } from 'vitest';
import { normalizeSnapshot } from './snapshotNormalize';

const parse = (v: unknown, o?: Parameters<typeof normalizeSnapshot>[1]) => JSON.parse(normalizeSnapshot(v, o));

describe('normalizeSnapshot', () => {
  it('毎回変わる値を名前へ。同じ値は同じ名前（大文字小文字の違う UUID も同じ）', () => {
    const id = '0190f3a8-5c2e-7a11-9b3e-2f6d8c1a4e70';
    const out = parse({
      id,
      parent: id.toUpperCase(),
      other: '6f1c2a90-1b2c-4d3e-8f40-123456789abc',
      url: `http://localhost:53117/x/${id}?t=2026-04-01T09:30:00.123+09:00`,
      ulid: '01HZY5QK8E3W5N7G2T6R9VXBCD',
      hash: 'a'.repeat(40),
      jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJlLXZhbHVl',
    });
    expect(out).toEqual({
      hash: '<HEX-1>',
      id: '<UUID-1>',
      jwt: '<JWT-1>',
      other: '<UUID-2>',
      parent: '<UUID-1>',
      ulid: '<ULID-1>',
      url: 'http://localhost:<PORT-1>/x/<UUID-1>?t=<DATE-1>',
    });
  });
  it('名前の番号は出てきた順なので、値が変わってもスナップショットは同じ', () => {
    const make = () => ({
      a: crypto.randomUUID(),
      at: new Date(),
      b: crypto.randomUUID(),
      createdAt: Date.now(),
    });
    expect(normalizeSnapshot(make())).toBe(normalizeSnapshot(make()));
  });
  it('キーを並べ替え、変わらない値は残す', () => {
    expect(normalizeSnapshot({ b: 1, a: { d: 'x', c: '2026-04-01' } }, { indent: 0 })).toBe('{"a":{"c":"2026-04-01","d":"x"},"b":1}');
  });
  it('JSON にできない値も文字にする', () => {
    const self: Record<string, unknown> = { name: 'loop' };
    self.me = self;
    const shared = { k: 1 };
    const out = parse({
      u: undefined,
      big: 10n,
      f: function hello() {},
      inf: Infinity,
      nan: NaN,
      neg0: -0,
      m: new Map<unknown, unknown>([
        ['z', 1],
        ['a', 2],
      ]),
      s: new Set([3, 1, 2]),
      self,
      twice: [shared, shared],
      e: new TypeError('bad 6f1c2a90-1b2c-4d3e-8f40-123456789abc'),
      bad: new Date('x'),
      bytes: new Uint8Array([1, 2]),
    });
    expect(out).toMatchObject({
      u: '[undefined]',
      big: '10n',
      f: '[Function hello]',
      inf: '[Infinity]',
      nan: '[NaN]',
      neg0: 0,
      m: {
        '[Map]': [
          ['a', 2],
          ['z', 1],
        ],
      },
      s: { '[Set]': [1, 2, 3] },
      self: { me: '[Circular]', name: 'loop' },
      twice: [{ k: 1 }, { k: 1 }],
      e: { '[Error]': 'TypeError', message: 'bad <UUID-1>' },
      bad: '[Invalid Date]',
      bytes: '[Uint8Array 1,2]',
    });
  });
  it('小数の揺れをそろえる・時刻らしいキーの数値を名前へ', () => {
    expect(parse({ p: 0.1 + 0.2, q: 1 / 3 }, { precision: 4 })).toEqual({
      p: 0.3,
      q: 0.3333,
    });
    expect(parse({ p: 0.1 + 0.2 }, { precision: null }).p).toBe(0.30000000000000004);
    expect(
      parse({
        updatedAt: 1775000000000,
        count: 1775000000000,
        created_at: 1775000000000,
      }),
    ).toEqual({
      count: 1775000000000,
      created_at: '<TS-1>',
      updatedAt: '<TS-1>',
    });
  });
  it('maskKeys・dropKeys', () => {
    const rows = [
      { seq: 101, userId: 7, name: 'a' },
      { seq: 102, userId: 7, name: 'b', debug: 'x' },
    ];
    expect(parse(rows, { maskKeys: ['seq', /Id$/], dropKeys: ['debug'] })).toEqual([
      { name: 'a', seq: '<SEQ-1>', userId: '<USERID-1>' },
      { name: 'b', seq: '<SEQ-2>', userId: '<USERID-1>' },
    ]);
  });
  it('文字列をそのまま渡すと置き換えだけ（ログ・HTML のスナップショット向け）', () => {
    expect(normalizeSnapshot('req 0190f3a8-5c2e-7a11-9b3e-2f6d8c1a4e70 at 2026-04-01T00:00:00Z')).toBe('req <UUID-1> at <DATE-1>');
  });
});
