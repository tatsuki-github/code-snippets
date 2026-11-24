import { describe, expect, it } from 'vitest';
import { ageBand, anonymize, assess, dateTo, equivalenceClasses, generalize, suppress, topCategories, zipPrefix, type Row } from './kAnonymity';

const rows: Row[] = [
  { age: 31, zip: '1000001', d: 'A' },
  { age: 33, zip: '1000002', d: 'B' },
  { age: 34, zip: '1000003', d: 'A' },
  { age: 47, zip: '5300001', d: 'C' },
  { age: 45, zip: '5300009', d: 'C' },
  { age: 92, zip: '0600001', d: 'D' },
];

describe('assess', () => {
  it('同値クラスの最小の大きさ k と危険な行を数える', () => {
    const a = assess(rows, ['age', 'zip'], { k: 2 });
    expect(a).toMatchObject({ rows: 6, k: 1, classes: 6, atRiskRows: 6 });
    const g = generalize(rows, [{ column: 'age', levels: [ageBand(10)] }, { column: 'zip', levels: [zipPrefix(3)] }], [1, 1]);
    const b = assess(g, ['age', 'zip'], { k: 2 });
    expect(b).toMatchObject({ k: 1, classes: 3, atRiskRows: 1 });
    expect(b.atRisk[0]!.values).toEqual({ age: '90+', zip: '060****' });
  });
  it('l-多様性: まとまりの中の機微な値の種類', () => {
    const g = generalize(rows, [{ column: 'age', levels: [ageBand(10)] }, { column: 'zip', levels: [zipPrefix(1)] }], [1, 1]);
    const a = assess(g, ['age', 'zip'], { k: 2, l: 2, sensitive: 'd' });
    expect(a.l).toBe(1);
    // 40 代・5 の 2 人は全員 C なので、k=2 でも l=2 を満たさない
    expect(a.atRisk.map((c) => c.values)).toContainEqual({ age: '40-49', zip: '5******' });
    expect(equivalenceClasses(g, ['age', 'zip'], 'd').find((c) => c.values.age === '30-39')).toMatchObject({ size: 3, sensitiveDistinct: 2 });
  });
});

describe('一般化の部品', () => {
  it('年齢・郵便番号・日付・カテゴリ・抑制', () => {
    expect([0, 4, 5, 34, 89, 90, 120].map(ageBand(5))).toEqual(['0-4', '0-4', '5-9', '30-34', '85-89', '90+', '90+']);
    expect([null, '', 'x'].map(ageBand(10))).toEqual(['*', '*', '*']);
    expect(ageBand(1)(42)).toBe('42');
    expect(zipPrefix(3)('100-0001')).toBe('100****');
    expect(zipPrefix(3)('12')).toBe('*');
    expect([dateTo('month')('2026-11-24'), dateTo('year')('2026-11-24'), dateTo('year')('bad')]).toEqual(['2026-11', '2026', '*']);
    expect([topCategories(['a'])('a'), topCategories(['a'])('b')]).toEqual(['a', 'その他']);
    expect(suppress()()).toBe('*');
  });
});

describe('anonymize', () => {
  it('目標の k を満たす最も弱い一般化を選び、許容内の行を抑制する', () => {
    const many: Row[] = [];
    for (let i = 0; i < 200; i++) many.push({ age: 20 + (i % 40), zip: `${100 + (i % 3)}${String(i).padStart(4, '0')}`, d: ['x', 'y', 'z'][i % 3]! });
    const h = [
      { column: 'age', levels: [ageBand(5), ageBand(10), suppress()] },
      { column: 'zip', levels: [zipPrefix(3), suppress()] },
    ];
    const r = anonymize(many, h, { k: 5, maxSuppression: 0 })!;
    expect(r.assessment.k).toBeGreaterThanOrEqual(5);
    expect(r.suppressedRows).toBe(0);
    // 郵便番号は 7 桁のままでは必ず 1 人ずつなので、少なくとも上 3 桁まで粗くなる
    expect(r.levels.zip).toBeGreaterThanOrEqual(1);
    const total = r.levels.age! + r.levels.zip!;
    // それより弱い組み合わせは k を満たさない
    for (let a = 0; a <= 3; a++) for (let z = 0; z <= 2; z++) {
      if (a + z >= total) continue;
      expect(assess(generalize(many, h, [a, z]), ['age', 'zip']).k, `${a},${z}`).toBeLessThan(5);
    }
  });
  it('l-多様性も満たし、どうしても満たせなければ null', () => {
    const r = anonymize(rows, [{ column: 'age', levels: [ageBand(10), suppress()] }, { column: 'zip', levels: [zipPrefix(1), suppress()] }], { k: 2, l: 2, sensitive: 'd', maxSuppression: 0.5 });
    expect(r).not.toBeNull();
    expect(r!.assessment.l).toBeGreaterThanOrEqual(2);
    expect(r!.assessment.k).toBeGreaterThanOrEqual(2);
    expect(anonymize(rows, [{ column: 'age', levels: [ageBand(10)] }], { k: 10, maxSuppression: 0 })).toBeNull();
  });
});
