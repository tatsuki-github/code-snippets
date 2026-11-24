import { describe, expect, it } from 'vitest';
import { estimatedJaccard, findNearDuplicates, hammingDistance, jaccard, minhash, normalizeText, shingles, simhash } from './nearDuplicate';

let seed = 1;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const words = '経費 精算 申請 領収書 出張 承認 部長 規程 締め日 支払 会議 予算 稟議 契約 請求 納品 検収 発注'.split(' ');
const randomDoc = (n: number) => Array.from({ length: n }, () => words[Math.floor(rnd() * words.length)]).join('');
const mutate = (s: string, rate: number) => [...s].map((c) => (rnd() < rate ? words[Math.floor(rnd() * words.length)]![0] : c)).join('');

describe('shingles / jaccard / minhash', () => {
  it('空白・記号・全角半角の違いは無視する', () => {
    expect(normalizeText('Ｈｅｌｌｏ、 World!')).toBe('helloworld');
    expect(jaccard(shingles('経費精算の申請'), shingles('経費 精算 の 申請。'))).toBe(1);
    expect(shingles('abc', 5)).toEqual(new Set(['abc']));
    expect(jaccard(new Set(), new Set())).toBe(1);
  });
  it('MinHash の一致率は Jaccard 類似度の近似になる（誤差 0.1 以内）', () => {
    for (let t = 0; t < 30; t++) {
      const a = randomDoc(40);
      const b = mutate(a, rnd() * 0.3);
      const sa = shingles(a, 3);
      const sb = shingles(b, 3);
      expect(Math.abs(estimatedJaccard(minhash(sa, 256), minhash(sb, 256)) - jaccard(sa, sb))).toBeLessThan(0.1);
    }
  });
});

describe('findNearDuplicates', () => {
  it('ほぼ同じ文書をまとめ、最も長いものを残す。無関係な文書はまとめない', () => {
    const base = randomDoc(60);
    const docs = [
      { id: 'a', text: base },
      { id: 'b', text: base + '以上' },
      { id: 'c', text: mutate(base, 0.01) },
      ...Array.from({ length: 50 }, (_, i) => ({ id: `x${i}`, text: randomDoc(60) })),
    ];
    const r = findNearDuplicates(docs, { threshold: 0.7, ngram: 4 });
    expect(r.clusters).toEqual([{ kept: 'b', duplicates: expect.arrayContaining(['a', 'c']) }]);
    expect(r.removed.sort()).toEqual(['a', 'c']);
    expect(r.keep).toHaveLength(51);
    expect(r.pairs.every((p) => p.similarity >= 0.7)).toBe(true);
    // LSH で全組（53×52/2 = 1378 組）よりずっと少ない組だけを確かめる
    expect(r.candidatesChecked).toBeLessThan(200);
  });
  it('連鎖する重複（a≈b, b≈c）は 1 つのまとまりにし、残す文書を選べる', () => {
    const a = randomDoc(80);
    const b = mutate(a, 0.02);
    const c = mutate(b, 0.02);
    const r = findNearDuplicates([{ id: 'a', text: a }, { id: 'b', text: b }, { id: 'c', text: c }, { id: 'empty', text: '' }], { threshold: 0.6, ngram: 4, keep: (x, y) => (x.id < y.id ? -1 : 1) });
    expect(r.clusters).toEqual([{ kept: 'a', duplicates: ['b', 'c'] }]);
    expect(r.keep).toContain('empty');
  });
});

describe('simhash', () => {
  it('似た文は距離が小さく、違う文は大きい', () => {
    const a = randomDoc(50);
    expect(simhash(a)).toMatch(/^[0-9a-f]{16}$/);
    expect(hammingDistance(simhash(a), simhash(a))).toBe(0);
    const near = hammingDistance(simhash(a), simhash(mutate(a, 0.02)));
    const far = hammingDistance(simhash(a), simhash(randomDoc(50)));
    expect(near).toBeLessThan(far);
    expect(far).toBeGreaterThan(15);
    expect(hammingDistance('ffffffffffffffff', '0000000000000000')).toBe(64);
  });
});
