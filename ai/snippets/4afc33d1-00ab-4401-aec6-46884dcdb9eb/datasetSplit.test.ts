import { describe, expect, it } from 'vitest';
import { DatasetError, hashSplit, stratifiedSample } from './datasetSplit';

const rows = Array.from({ length: 1000 }, (_, i) => ({ id: `r${i}`, customer: `c${i % 100}`, label: i % 10 === 0 ? 'rare' : 'common' }));
const split = (extra = {}) => hashSplit(rows, { id: (r) => r.id, ratios: { train: 0.8, test: 0.2 }, salt: 'v1', ...extra });

describe('datasetSplit', () => {
  it('ID のハッシュで、指定した比率（おおよそ）に分け、全項目をどれか 1 つに入れる', () => {
    const s = split();
    expect(s.train!.length + s.test!.length).toBe(1000);
    expect(Math.abs(s.test!.length - 200)).toBeLessThan(50);
  });
  it('同じ入力・同じ salt なら毎回同じ。salt を変えると別の分け方になる', () => {
    expect(split().test!.map((r) => r.id)).toEqual(split().test!.map((r) => r.id));
    expect(split({ salt: 'v2' }).test!.map((r) => r.id)).not.toEqual(split().test!.map((r) => r.id));
  });
  it('データが増えても、すでにある項目の振り分けは変わらない（追加分だけが新しく振り分けられる）', () => {
    const before = new Map(Object.entries(split()).flatMap(([k, v]) => v.map((r) => [r.id, k] as const)));
    const more = [...rows, { id: 'new1', customer: 'cx', label: 'common' }];
    const after = new Map(Object.entries(hashSplit(more, { id: (r) => r.id, ratios: { train: 0.8, test: 0.2 }, salt: 'v1' })).flatMap(([k, v]) => v.map((r) => [r.id, k] as const)));
    for (const [id, side] of before) expect(after.get(id), id).toBe(side);
  });
  it('グループを指定すると、同じグループは必ず同じ側に入る（学習データの漏れ防止）', () => {
    const s = split({ group: (r: (typeof rows)[number]) => r.customer });
    const sideOf = new Map<string, string>();
    for (const [side, list] of Object.entries(s)) for (const r of list) {
      expect(sideOf.get(r.customer) ?? side).toBe(side);
      sideOf.set(r.customer, side);
    }
    expect(Math.abs(s.test!.length - 200)).toBeLessThan(120); // グループ（100 個）単位なので比率は粗くなる
  });
  it('似た名前の ID・グループ（連番）でも、偏らずに分かれる', () => {
    for (const salt of ['', 'v1', 'x']) {
      const groups = Array.from({ length: 100 }, (_, i) => ({ id: 'c' + i }));
      const s = hashSplit(groups, { id: (g) => g.id, ratios: { train: 0.8, test: 0.2 }, salt });
      expect(s.test!.length, salt).toBeGreaterThan(8);
      expect(s.test!.length, salt).toBeLessThan(35);
    }
  });
  it('比率は 3 つ以上にも分けられる。不正な比率・ID の重複は拒否する', () => {
    const s = hashSplit(rows, { id: (r) => r.id, ratios: { train: 0.7, valid: 0.15, test: 0.15 } });
    expect(Object.keys(s)).toEqual(['train', 'valid', 'test']);
    expect(s.train!.length + s.valid!.length + s.test!.length).toBe(1000);
    expect(() => split({ ratios: { a: 0.5, b: 0.4 } })).toThrow('合計が 1');
    expect(() => split({ ratios: { a: 1.2, b: -0.2 } })).toThrow(DatasetError);
    expect(() => hashSplit([{ id: 'x' }, { id: 'x' }], { id: (r) => r.id, ratios: { a: 1 } })).toThrow('重複');
  });
  it('層化抽出: 層の比率を保って n 件を選ぶ', () => {
    const s = stratifiedSample(rows, { id: (r) => r.id, stratum: (r) => r.label, n: 50, seed: 'e' });
    expect(s).toHaveLength(50);
    expect(s.filter((r) => r.label === 'rare')).toHaveLength(5);
  });
  it('端数は最大剰余法で配る（同じ端数なら層の名前順）', () => {
    const items = [...Array(70).fill('a'), ...Array(20).fill('b'), ...Array(10).fill('c')].map((s, i) => ({ id: String(i), s }));
    const count = (n: number) => Object.fromEntries(['a', 'b', 'c'].map((k) => [k, stratifiedSample(items, { id: (r) => r.id, stratum: (r) => r.s, n }).filter((r) => r.s === k).length]));
    expect(count(10)).toEqual({ a: 7, b: 2, c: 1 });
    expect(count(5)).toEqual({ a: 4, b: 1, c: 0 }); // 3.5・1・0.5 → 端数 .5 が同じ a と c は名前順で a
  });
  it('各層から最低件数を確保できる。同じ seed なら毎回同じ、seed を変えると別の選び方', () => {
    const s = stratifiedSample(rows, { id: (r) => r.id, stratum: (r) => r.label, n: 10, minPerStratum: 3 });
    expect(s.filter((r) => r.label === 'rare').length).toBeGreaterThanOrEqual(3);
    const a = stratifiedSample(rows, { id: (r) => r.id, stratum: (r) => r.label, n: 50, seed: 's1' }).map((r) => r.id);
    expect(stratifiedSample(rows, { id: (r) => r.id, stratum: (r) => r.label, n: 50, seed: 's1' }).map((r) => r.id)).toEqual(a);
    expect(stratifiedSample(rows, { id: (r) => r.id, stratum: (r) => r.label, n: 50, seed: 's2' }).map((r) => r.id)).not.toEqual(a);
  });
  it('入力の順に返す。0 件・全件・不正な件数は正しく扱う', () => {
    const s = stratifiedSample(rows, { id: (r) => r.id, stratum: (r) => r.label, n: 20 });
    expect(s.map((r) => Number(r.id.slice(1)))).toEqual([...s.map((r) => Number(r.id.slice(1)))].sort((a, b) => a - b));
    expect(stratifiedSample(rows, { id: (r) => r.id, stratum: (r) => r.label, n: 0 })).toEqual([]);
    expect(stratifiedSample(rows, { id: (r) => r.id, stratum: (r) => r.label, n: 1000 })).toHaveLength(1000);
    expect(() => stratifiedSample(rows, { id: (r) => r.id, stratum: (r) => r.label, n: 1001 })).toThrow(DatasetError);
    expect(() => stratifiedSample(rows, { id: (r) => r.id, stratum: (r) => r.label, n: 1, minPerStratum: 2 })).toThrow('最低件数');
  });
});
