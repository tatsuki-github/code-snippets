import { describe, expect, it } from 'vitest';
import {
  assertContract,
  ContractError,
  decimal,
  eachLike,
  integer,
  iso8601,
  like,
  matchContract,
  nullable,
  oneOf,
  optional,
  regex,
  reify,
  strict,
  uuid,
  verifyProvider,
} from './contractMatch';

const contract = {
  id: uuid(),
  status: oneOf('pending', 'paid'),
  total: integer(100),
  rate: decimal(0.1),
  at: iso8601(),
  note: nullable(like('x')),
  coupon: optional(regex(/[A-Z]{3}-\d{3}/, 'ABC-123')),
  items: eachLike({ sku: like('A'), qty: integer() }, { min: 1 }),
  meta: like({ tags: ['t'], flags: { a: true } }),
  version: 2,
};
const good = {
  id: '0190f3a8-5c2e-7a11-9b3e-2f6d8c1a4e70',
  status: 'paid',
  total: 5,
  rate: 3,
  at: '2026-04-01',
  note: null,
  items: [
    { sku: 'Z', qty: 1, extra: 'ok' },
    { sku: 'Y', qty: 9 },
  ],
  meta: { tags: ['a', 'b', 'c'], flags: { a: false }, more: 1 },
  version: 2,
  added: 'ok',
};

describe('contractMatch', () => {
  it('形が合えば合格（値の違い・追加の項目・like の中の配列の件数は問わない）', () => {
    expect(matchContract(contract, good)).toEqual([]);
  });
  it('違いを JSON のパスつきで全部返す', () => {
    const bad = {
      ...good,
      id: 'nope',
      status: 'void',
      total: 1.5,
      at: '2026-02-30T25:00:00Z',
      note: 3,
      coupon: 'abc-123',
      items: [],
      meta: { tags: [1], flags: {} },
      version: 3,
    };
    delete (bad as Record<string, unknown>).rate;
    const paths = matchContract(contract, bad).map((m) => m.path);
    expect(paths).toEqual(['$.id', '$.status', '$.total', '$.rate', '$.at', '$.note', '$.coupon', '$.items', '$.meta.tags[0]', '$.meta.flags.a', '$.version']);
  });
  it('存在しない日付は ISO 8601 の形でも不合格', () => {
    expect(matchContract({ d: iso8601() }, { d: '2026-02-30' })).toHaveLength(1);
    expect(matchContract({ d: iso8601() }, { d: '2028-02-29T23:59:59.5+09:00' })).toEqual([]);
    expect(matchContract({ d: iso8601() }, { d: '2026-13-01' })).toHaveLength(1);
    expect(matchContract({ d: iso8601() }, { d: '2026-04-01 10:00' })).toHaveLength(1);
  });
  it('eachLike の件数と配列以外', () => {
    expect(matchContract({ a: eachLike(1, { min: 2 }) }, { a: [1] })[0]).toEqual({ path: '$.a', expected: '2 件以上', actual: '1 件' });
    expect(matchContract({ a: eachLike(1) }, { a: 'x' })[0]!.expected).toBe('array');
    expect(matchContract({ a: eachLike(1) }, { a: [1, 'x'] })[0]!.path).toBe('$.a[1]');
  });
  it('like の外のリテラルは値まで一致が必要。配列は件数も', () => {
    expect(matchContract({ a: [1, 2] }, { a: [1, 2, 3] })).toHaveLength(1);
    expect(matchContract({ kind: 'order' }, { kind: 'Order' })).toHaveLength(1);
  });
  it('strict の中だけ余分な項目を不合格にする', () => {
    const c = {
      user: strict({ id: integer(), name: like('n') }),
      other: like({ a: 1 }),
    };
    const m = matchContract(c, {
      user: { id: 1, name: 'x', password: 'secret' },
      other: { a: 2, b: 3 },
    });
    expect(m).toEqual([
      {
        path: '$.user.password',
        expected: '項目無し（strict）',
        actual: '"secret"',
      },
    ]);
  });
  it('regex は全体一致。例が合わない定義はすぐ止める', () => {
    expect(matchContract({ c: regex(/\d{3}/, '123') }, { c: 'x1234' })).toHaveLength(1);
    expect(() => regex(/\d+/, 'abc')).toThrow(/regex の例/);
  });
  it('reify は例の値を組み立てる', () => {
    expect(reify(contract)).toEqual({
      id: '00000000-0000-4000-8000-000000000000',
      status: 'pending',
      total: 100,
      rate: 0.1,
      at: '2026-04-01T09:00:00Z',
      note: 'x',
      coupon: 'ABC-123',
      items: [{ sku: 'A', qty: 1 }],
      meta: { tags: ['t'], flags: { a: true } },
      version: 2,
    });
    expect(matchContract(contract, reify(contract))).toEqual([]);
  });
  it('assertContract は理由つきで投げる', () => {
    try {
      assertContract({ a: integer() }, { a: 'x' });
      throw new Error('投げるはず');
    } catch (e) {
      expect(e).toBeInstanceOf(ContractError);
      expect((e as Error).message).toContain('$.a: 期待 整数 / 実際 "x"');
    }
  });
  it('verifyProvider はステータス・ヘッダー（前方一致・大文字小文字を問わない）・本文を照合', async () => {
    const results = await verifyProvider(
      [
        {
          description: 'ok',
          request: { method: 'POST', path: '/o', body: { qty: integer(3) } },
          response: {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
            body: { id: integer() },
          },
        },
        {
          description: 'ng',
          request: { method: 'GET', path: '/x' },
          response: { status: 200, body: { id: integer() } },
        },
      ],
      async (req) =>
        req.path === '/o'
          ? {
              status: 201,
              headers: { 'content-type': 'application/json; charset=utf-8' },
              body: { id: (req.body as { qty: number }).qty },
            }
          : { status: 404, headers: {} as Record<string, string>, body: { error: 'x' } as unknown },
    );
    expect(results.map((r) => [r.description, r.ok])).toEqual([
      ['ok', true],
      ['ng', false],
    ]);
    expect(results[1]!.mismatches.map((m) => m.path)).toEqual(['status', '$.id']);
  });
});
