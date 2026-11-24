import { describe, expect, it } from 'vitest';
import { inferSchema, toJsonSchema, toTypeScript } from './schemaInfer';

describe('inferSchema', () => {
  const samples = [
    { id: 1, name: 'a', price: 10, at: '2026-01-01', tags: ['x'], meta: { ok: true } },
    { id: 2, name: 'b', price: 10.5, at: '2026-01-02', tags: [], meta: { ok: false, extra: null } },
    { id: 3, name: null, price: 3, at: '2026-01-03', tags: ['y', 'z'], meta: { ok: true }, opt: 'v' },
  ];
  it('JSON Schema: 型の和集合・必須・書式・配列の要素', () => {
    expect(toJsonSchema(inferSchema(samples))).toEqual({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      properties: {
        at: { type: 'string', format: 'date' },
        id: { type: 'integer' },
        meta: { type: 'object', properties: { extra: { type: 'null' }, ok: { type: 'boolean' } }, required: ['ok'] },
        name: { type: ['null', 'string'] },
        opt: { type: 'string' },
        price: { type: 'number' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['at', 'id', 'meta', 'name', 'price', 'tags'],
    });
  });
  it('TypeScript の型: 省略可能・null・配列・識別子にできないキー', () => {
    const ts = toTypeScript(inferSchema([...samples, { id: 4, name: 'd', price: 1, at: 'x', tags: ['q'], meta: { ok: true }, 'first-name': 'n' }]), 'Item');
    expect(ts).toContain('export type Item = {');
    expect(ts).toContain('  "first-name"?: string;');
    expect(ts).toContain('  name: null | string;');
    expect(ts).toContain('  tags: string[];');
    expect(ts).toContain('    extra?: null;');
    expect(ts).not.toContain('format'); // 'x' が混ざったので at は date ではない
  });
  it('値の種類が少ない文字列は enum に、多ければ string。書式のある項目は enum にしない', () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ status: ['open', 'closed', 'hold'][i % 3], code: `C${i}`, mail: `u${i % 2}@x.jp`, mixed: i % 2 ? [1] : ['a', 1] }));
    const inf = inferSchema(rows);
    const s = toJsonSchema(inf) as { properties: Record<string, Record<string, unknown>> };
    expect(s.properties.status!.enum).toEqual(['closed', 'hold', 'open']);
    expect(s.properties.code!.enum).toBeUndefined();
    expect(s.properties.mail).toEqual({ type: 'string', format: 'email' });
    expect(s.properties.mixed!.items).toEqual({ type: ['integer', 'string'] });
    expect(toTypeScript(inf)).toContain('status: "closed" | "hold" | "open";');
    expect(toTypeScript(inf)).toContain('mixed: (number | string)[];');
  });
  it('サンプルが配列・空・深すぎる入れ子でも壊れない', () => {
    expect(toJsonSchema(inferSchema([]))).toEqual({ $schema: 'https://json-schema.org/draft/2020-12/schema' });
    expect(toTypeScript(inferSchema([[{ a: 1 }]]))).toBe('export type Root = {\n  a: number;\n}[];\n');
    let deep: Record<string, unknown> = {};
    const top = deep;
    for (let i = 0; i < 50; i++) deep = (deep.n = {}) as Record<string, unknown>;
    expect(() => toTypeScript(inferSchema([top], { maxDepth: 5 }))).not.toThrow();
    expect(toTypeScript(inferSchema([{}]))).toBe('export type Root = Record<string, unknown>;\n');
  });
});
