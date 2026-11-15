import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { SchemaError, compileSchema, deepEqual, validateJson, type Schema } from './jsonSchema';

const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

/** Python の jsonschema（Draft 2020-12）を独立した正解として使う。ない環境では null。 */
const oracle = (cases: { schema: unknown; instance: unknown }[]): boolean[] | null => {
  const py = `import json,sys
from jsonschema import Draft202012Validator
out=[]
for c in json.load(sys.stdin):
    try:
        out.append(Draft202012Validator(c["schema"]).is_valid(c["instance"]))
    except Exception as e:
        out.append(None)
print(json.dumps(out))`;
  const r = spawnSync('python3', ['-I', '-c', py], { input: JSON.stringify(cases), encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) {
    if (/No module named/.test(r.stderr)) return null;
    throw new Error(r.stderr);
  }
  return JSON.parse(r.stdout);
};
const mine = (schema: Schema, instance: unknown): boolean | null => {
  try { return validateJson(schema, instance).valid; } catch { return null; }
};

describe('キーワードごとの動作（既知の結果）', () => {
  const v = (s: Schema, x: unknown) => validateJson(s, x);
  it('type（integer は 1.0 も含む・number・null・複数）・enum・const（1 と 1.0 は同じ・true と 1 は別）', () => {
    expect([1, 1.0, 1.5, '1', null, true].map((x) => v({ type: 'integer' }, x).valid)).toEqual([true, true, false, false, false, false]);
    expect([1, 1.5, '1'].map((x) => v({ type: 'number' }, x).valid)).toEqual([true, true, false]);
    expect([null, 'a', 1].map((x) => v({ type: ['string', 'null'] }, x).valid)).toEqual([true, true, false]);
    expect(v({ enum: [1, 'a', null, { a: [1] }] }, { a: [1.0] }).valid).toBe(true);
    expect([v({ enum: [1] }, true).valid, v({ enum: [0] }, false).valid, v({ const: 1 }, 1.0).valid, v({ const: [1, 2] }, [2, 1]).valid]).toEqual([false, false, true, false]);
  });
  it('数値: minimum・maximum・exclusive・multipleOf（小数でも）', () => {
    const s = { minimum: 0, maximum: 10, exclusiveMaximum: 10 };
    expect([-1, 0, 9.99, 10, 11].map((x) => v(s, x).valid)).toEqual([false, true, true, false, false]);
    expect([0.0075, 0.3, 4.5, 0.00751].map((x) => v({ multipleOf: x === 0.00751 ? 0.0001 : 0.0001 }, x).valid)).toEqual([true, true, true, false]);
    expect(v({ multipleOf: 0.1 }, 0.3).valid).toBe(true);
    expect([v({ multipleOf: 3 }, 9).valid, v({ multipleOf: 3 }, 10).valid, v({ multipleOf: 2 }, 1e308).valid]).toEqual([true, false, true]);
    expect(() => v({ multipleOf: 0 }, 1)).toThrow(SchemaError);
    expect(() => compileSchema({ multipleOf: -1 })).toThrow(SchemaError);
    expect(v({ minimum: 5 }, 'text').valid).toBe(true); // 数値以外には適用しない
  });
  it('文字列: 長さはコードポイント（𠮷・絵文字は 1）・pattern（部分一致）', () => {
    expect([v({ maxLength: 2 }, '𠮷😀').valid, v({ maxLength: 1 }, '😀').valid, v({ minLength: 3 }, 'あい').valid]).toEqual([true, true, false]);
    expect([v({ pattern: '^a' }, 'abc').valid, v({ pattern: 'b' }, 'abc').valid, v({ pattern: '^b' }, 'abc').valid]).toEqual([true, true, false]);
    const r = v({ minLength: 2, pattern: '^x' }, 'a');
    expect(r.errors.map((e) => e.keyword).sort()).toEqual(['minLength', 'pattern']);
  });
  it('配列: minItems・maxItems・uniqueItems（深い比較）・items・prefixItems・contains / minContains / maxContains', () => {
    expect([[], [1], [1, 2, 3]].map((x) => v({ minItems: 1, maxItems: 2 }, x).valid)).toEqual([false, true, false]);
    expect([v({ uniqueItems: true }, [1, 2, 1.0]).valid, v({ uniqueItems: true }, [{ a: 1 }, { a: 1.0 }]).valid, v({ uniqueItems: true }, [1, true]).valid, v({ uniqueItems: true }, [[1, 2], [2, 1]]).valid]).toEqual([false, false, true, true]);
    expect(v({ items: { type: 'integer' } }, [1, 'a']).errors[0]).toMatchObject({ path: '/1', keyword: 'type', schemaPath: '/items/type' });
    const tuple = { prefixItems: [{ type: 'string' }, { type: 'integer' }], items: false };
    expect([v(tuple, ['a', 1]).valid, v(tuple, ['a']).valid, v(tuple, ['a', 1, 2]).valid, v(tuple, [1, 1]).valid]).toEqual([true, true, false, false]);
    const c = { contains: { type: 'integer' }, minContains: 2, maxContains: 3 };
    expect([[1], [1, 2], [1, 2, 3, 4], ['a', 1, 2]].map((x) => v(c, x).valid)).toEqual([false, true, false, true]);
    expect(v({ contains: { type: 'integer' }, minContains: 0 }, ['a']).valid).toBe(true);
  });
  it('オブジェクト: required・properties・additionalProperties（false / スキーマ）・patternProperties・propertyNames・min/maxProperties・dependentRequired・dependentSchemas', () => {
    const s = { properties: { a: { type: 'integer' } }, required: ['a'], additionalProperties: false };
    expect([{ a: 1 }, {}, { a: 1, b: 2 }, { a: 'x' }].map((x) => v(s, x).valid)).toEqual([true, false, false, false]);
    expect(v(s, { a: 1, b: 2 }).errors[0]).toMatchObject({ keyword: 'additionalProperties', path: '' });
    expect(v({ additionalProperties: { type: 'string' } }, { a: 'x', b: 1 }).errors[0]).toMatchObject({ path: '/b' });
    const pp = { patternProperties: { '^x-': { type: 'string' } }, additionalProperties: false };
    expect([{ 'x-a': 'v' }, { 'x-a': 1 }, { y: 1 }].map((x) => v(pp, x).valid)).toEqual([true, false, false]);
    expect([v({ propertyNames: { maxLength: 2 } }, { ab: 1 }).valid, v({ propertyNames: { maxLength: 2 } }, { abc: 1 }).valid]).toEqual([true, false]);
    expect([v({ minProperties: 1, maxProperties: 2 }, {}).valid, v({ minProperties: 1, maxProperties: 2 }, { a: 1, b: 1, c: 1 }).valid]).toEqual([false, false]);
    expect([v({ dependentRequired: { a: ['b'] } }, { a: 1 }).valid, v({ dependentRequired: { a: ['b'] } }, { b: 1 }).valid, v({ dependentSchemas: { a: { required: ['c'] } } }, { a: 1 }).valid]).toEqual([false, true, false]);
    expect(v({ properties: { __proto__: { type: 'string' } } as never }, JSON.parse('{"__proto__": 1}')).valid).toBe(true); // 継承されたプロパティと混同しない
    expect(v({ required: ['toString'] }, {}).valid).toBe(false);
  });
  it('allOf・anyOf・oneOf（ちょうど 1 つ）・not・if / then / else・boolean スキーマ', () => {
    expect([v({ allOf: [{ type: 'integer' }, { minimum: 3 }] }, 2).valid, v({ anyOf: [{ type: 'string' }, { type: 'integer' }] }, 1.5).valid, v({ not: { type: 'string' } }, 1).valid]).toEqual([false, false, true]);
    const one = { oneOf: [{ type: 'integer' }, { minimum: 0 }] };
    expect([v(one, 1).valid, v(one, -1).valid, v(one, 1.5).valid, v(one, 'a').valid]).toEqual([false, true, true, true]); // 'a' は minimum が適用されないので 2 つ目だけに合う
    expect(v(one, 1).errors[0]!.message).toContain('2 個');
    const cond = { if: { properties: { country: { const: 'JP' } } }, then: { required: ['zip'] }, else: { required: ['state'] } };
    expect([{ country: 'JP', zip: '1' }, { country: 'JP' }, { country: 'US', state: 'CA' }, { country: 'US' }].map((x) => v(cond, x).valid)).toEqual([true, false, true, false]);
    expect([validateJson(true, 1).valid, validateJson(false, 1).valid, v({ properties: { a: false } }, { a: 1 }).valid, v({ properties: { a: false } }, {}).valid]).toEqual([true, false, false, true]);
  });
  it('$ref: $defs・definitions・#・$anchor・再帰（木構造）・兄弟のキーワードとの併用。外部の参照・存在しない参照は SchemaError', () => {
    const tree = { $ref: '#/$defs/node', $defs: { node: { type: 'object', required: ['v'], properties: { v: { type: 'integer' }, kids: { type: 'array', items: { $ref: '#/$defs/node' } } } } } };
    expect([{ v: 1, kids: [{ v: 2, kids: [{ v: 3 }] }] }, { v: 1, kids: [{ v: 2, kids: [{ v: 'x' }] }] }].map((x) => v(tree, x).valid)).toEqual([true, false]);
    expect(v(tree, { v: 1, kids: [{ v: 2, kids: [{ v: 'x' }] }] }).errors[0]!.path).toBe('/kids/0/kids/0/v');
    expect(v({ definitions: { a: { type: 'string' } }, $ref: '#/definitions/a' }, 1).valid).toBe(false);
    expect(v({ type: 'array', items: { $ref: '#' } }, [[], [[]]]).valid).toBe(true);
    expect(v({ $ref: '#plus', $defs: { p: { $anchor: 'plus', minimum: 0 } } }, -1).valid).toBe(false);
    expect(v({ $ref: '#/$defs/n', minimum: 5, $defs: { n: { type: 'integer' } } }, 3.5).errors.map((e) => e.keyword).sort()).toEqual(['minimum', 'type']);
    for (const bad of [{ $ref: 'http://example.com/s.json' }, { $ref: '#/$defs/nope' }, { $ref: '#/properties/x', properties: { x: 5 } }, { $ref: 'other.json#/a' }]) expect(() => compileSchema(bad as Schema), JSON.stringify(bad)).toThrow(SchemaError);
  });
  it('循環した参照（A → A）は無限ループにならず SchemaError。スキーマの誤りは検証の前に分かる', () => {
    expect(() => validateJson({ $ref: '#' }, 1)).toThrow(SchemaError);
    expect(() => validateJson({ $defs: { a: { $ref: '#/$defs/b' }, b: { $ref: '#/$defs/a' } }, $ref: '#/$defs/a' }, 1)).toThrow(SchemaError);
    for (const bad of [{ type: 'nope' }, { pattern: '(' }, { properties: { a: 5 } }, 'string' as never, { items: [] as never }, { allOf: [5] }]) expect(() => compileSchema(bad as Schema), JSON.stringify(bad)).toThrow(SchemaError);
    expect(() => compileSchema({ pattern: 'a'.repeat(2000) })).toThrow(/長すぎ/);
    const ok = compileSchema({ type: 'string' });
    expect(ok('x').valid).toBe(true); // 1 つのスキーマを何度も使える
    expect(ok(1).valid).toBe(false);
  });
});

describe('エラーの形・format・上限', () => {
  it('path（JSON Pointer）・keyword・schemaPath・日本語のメッセージ。複数のエラーを集める', () => {
    const r = validateJson({ type: 'object', properties: { 'a/b': { type: 'array', items: { type: 'string' } } }, required: ['x'] }, { 'a/b': ['ok', 5] });
    expect(r.errors).toEqual([
      { path: '', keyword: 'required', message: '必須のプロパティがありません: x', schemaPath: '/required' },
      { path: '/a~1b/1', keyword: 'type', message: '型は string でなければなりません（実際: integer）', schemaPath: '/properties/a/b/items/type' },
    ]);
  });
  it('maxErrors で打ち切る（巨大な入力で大量のエラーを作らない）', () => {
    const r = validateJson({ items: { type: 'string' } }, Array.from({ length: 10_000 }, () => 1), { maxErrors: 5 });
    expect(r.errors).toHaveLength(5);
  });
  it('format（有効にしたときだけ検証）: date・time・date-time・email・uuid・ipv4・ipv6・uri・hostname・未知の format は無視', () => {
    const f = (format: string, x: string) => validateJson({ format }, x, { formats: true }).valid;
    expect(validateJson({ format: 'email' }, 'not an email').valid).toBe(true); // 既定では検証しない
    expect([f('date', '2026-02-28'), f('date', '2026-02-30'), f('date', '2024-02-29'), f('date', '2023-02-29'), f('date', '26-1-1')]).toEqual([true, false, true, false, false]);
    expect([f('time', '12:30:45Z'), f('time', '12:30:45+09:00'), f('time', '25:00:00Z'), f('time', '12:30:45')]).toEqual([true, true, false, false]);
    expect([f('date-time', '2026-01-31T09:00:00+09:00'), f('date-time', '2026-01-31 09:00:00Z'), f('date-time', '2026-02-30T09:00:00Z')]).toEqual([true, false, false]);
    expect([f('email', 'a@example.com'), f('email', 'a.b+c@sub.example.co.jp'), f('email', 'a@'), f('email', '@example.com'), f('email', 'a b@example.com'), f('email', 'a@exa mple.com'), f('email', 'a@@example.com')]).toEqual([true, true, false, false, false, false, false]);
    expect([f('uuid', '123e4567-e89b-12d3-a456-426614174000'), f('uuid', '123e4567e89b12d3a456426614174000')]).toEqual([true, false]);
    expect([f('ipv4', '192.168.0.1'), f('ipv4', '256.1.1.1'), f('ipv4', '01.1.1.1'), f('ipv4', '1.1.1')]).toEqual([true, false, false, false]);
    expect([f('ipv6', '::1'), f('ipv6', '2001:db8::ff00:42:8329'), f('ipv6', '::ffff:192.0.2.1'), f('ipv6', '1::2::3'), f('ipv6', '12345::1'), f('ipv6', '1:2:3:4:5:6:7:8'), f('ipv6', '1:2:3:4:5:6:7')]).toEqual([true, true, true, false, false, true, false]);
    expect([f('uri', 'https://example.com/a?b=1'), f('uri', 'mailto:a@b.c'), f('uri', '/relative'), f('uri', 'ht tp://x')]).toEqual([true, true, false, false]);
    expect([f('hostname', 'example.com'), f('hostname', '-bad.com'), f('hostname', 'a'.repeat(64) + '.com')]).toEqual([true, false, false]);
    expect(f('unknown-format', 'anything')).toBe(true);
  });
  it('deepEqual', () => {
    expect([deepEqual({ a: [1, { b: 2 }] }, { a: [1.0, { b: 2 }] }), deepEqual(1, true), deepEqual(null, undefined), deepEqual([], {}), deepEqual({ a: 1 }, { b: 1 })]).toEqual([true, false, false, false, false]);
  });
});

// ランダムなスキーマと値を作って、Python の jsonschema と判定を比べる
const randValue = (r: () => number, d = 0): unknown => {
  const t = Math.floor(r() * (d > 2 ? 5 : 7));
  if (t === 0) return Math.floor(r() * 12) - 2;
  if (t === 1) return ['', 'a', 'ab', 'abc', 'x-1', 'あい', '𠮷'][Math.floor(r() * 7)];
  if (t === 2) return r() < 0.5;
  if (t === 3) return null;
  if (t === 4) return [0.5, 2.5, 3.0, 7.5][Math.floor(r() * 4)];
  if (t === 5) return Array.from({ length: Math.floor(r() * 5) }, () => randValue(r, d + 1));
  const o: Record<string, unknown> = {};
  for (let i = Math.floor(r() * 4); i > 0; i--) o[['a', 'b', 'c', 'x-1'][Math.floor(r() * 4)]!] = randValue(r, d + 1);
  return o;
};
const randSchema = (r: () => number, d = 0): Schema => {
  if (r() < 0.04) return r() < 0.5;
  const s: Record<string, unknown> = {};
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]!;
  const n = 1 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const k = pick(['type', 'enum', 'const', 'minimum', 'maximum', 'exclusiveMinimum', 'multipleOf', 'minLength', 'maxLength', 'pattern', 'minItems', 'maxItems', 'uniqueItems', 'items', 'prefixItems', 'contains', 'minContains', 'required', 'properties', 'additionalProperties', 'patternProperties', 'propertyNames', 'minProperties', 'maxProperties', 'dependentRequired', 'allOf', 'anyOf', 'oneOf', 'not', 'if']);
    if (d > 2 && ['items', 'prefixItems', 'contains', 'properties', 'additionalProperties', 'patternProperties', 'propertyNames', 'allOf', 'anyOf', 'oneOf', 'not', 'if'].includes(k)) continue;
    const sub = () => randSchema(r, d + 1);
    switch (k) {
      case 'type': s.type = r() < 0.7 ? pick(['string', 'integer', 'number', 'boolean', 'null', 'array', 'object']) : [pick(['string', 'integer']), pick(['null', 'array', 'object'])]; break;
      case 'enum': s.enum = Array.from({ length: 1 + Math.floor(r() * 3) }, () => randValue(r, 2)); break;
      case 'const': s.const = randValue(r, 1); break;
      case 'minimum': case 'maximum': case 'exclusiveMinimum': s[k] = pick([0, 1, 2.5, 3, 5, 7]); break;
      case 'multipleOf': s[k] = pick([1, 2, 3, 5]); break;
      case 'minLength': case 'maxLength': case 'minItems': case 'maxItems': case 'minProperties': case 'maxProperties': case 'minContains': s[k] = Math.floor(r() * 4); break;
      case 'pattern': s[k] = pick(['^a', 'b', '^x-\\d$', '^.{2}$', '^[a-c]+$']); break;
      case 'uniqueItems': s[k] = r() < 0.7; break;
      case 'items': case 'contains': case 'propertyNames': case 'not': case 'if': s[k] = sub(); break;
      case 'additionalProperties': s[k] = r() < 0.5 ? false : sub(); break;
      case 'prefixItems': s[k] = Array.from({ length: 1 + Math.floor(r() * 2) }, sub); break;
      case 'required': s[k] = Array.from({ length: 1 + Math.floor(r() * 2) }, () => pick(['a', 'b', 'c'])); break;
      case 'properties': s[k] = Object.fromEntries(Array.from({ length: 1 + Math.floor(r() * 2) }, () => [pick(['a', 'b', 'c']), sub()])); break;
      case 'patternProperties': s[k] = { [pick(['^a', '^x-', 'b$'])]: sub() }; break;
      case 'dependentRequired': s[k] = { [pick(['a', 'b'])]: [pick(['b', 'c'])] }; break;
      case 'allOf': case 'anyOf': case 'oneOf': s[k] = Array.from({ length: 1 + Math.floor(r() * 3) }, sub); break;
    }
    if (k === 'if' && r() < 0.8) { s.then = sub(); if (r() < 0.5) s.else = sub(); }
  }
  return s;
};
describe('Python の jsonschema（Draft 2020-12）との照合', () => {
  it('ランダムなスキーマと値 20000 組で、有効 / 無効の判定が一致する', () => {
    const r = rng(2024);
    const cases = Array.from({ length: 20_000 }, () => ({ schema: randSchema(r), instance: randValue(r) }));
    const exp = oracle(cases);
    if (!exp) return; // 参照実装（jsonschema）がない環境では飛ばす
    const diffs: string[] = [];
    let valid = 0;
    cases.forEach((c, i) => {
      if (exp[i] === null) return; // Python 側がスキーマを受け付けない（正規表現の方言など）
      const got = mine(c.schema as Schema, c.instance);
      if (exp[i]) valid++;
      if (got !== exp[i]) diffs.push(`${JSON.stringify(c.schema)}\n  値: ${JSON.stringify(c.instance)}  自分: ${got}  Python: ${exp[i]}`);
    });
    expect(diffs.slice(0, 5)).toEqual([]);
    expect(valid).toBeGreaterThan(2000); // 有効の判定もちゃんと含まれている（無効ばかりの試験にならない）
    expect(valid).toBeLessThan(18_000);
  });
});
