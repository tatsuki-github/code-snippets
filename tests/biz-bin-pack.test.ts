import { describe, expect, it } from 'vitest';
import { planLoad, type Item, type Vehicle } from '../scripts/catalog/biz-library/binPack';

const V: Vehicle[] = [
  { type: 'kei', maxWeight: 350, maxVolume: 2000, cost: 8000 },
  { type: '2t', maxWeight: 2000, maxVolume: 12000, cost: 22000 },
  { type: '4t', maxWeight: 4000, maxVolume: 25000, cost: 38000 },
];
const I = (id: string, weight: number, volume: number, extra: Partial<Item> = {}): Item => ({ id, weight, volume, ...extra });
const ids = (p: ReturnType<typeof planLoad>) => p.loads.map((l) => `${l.vehicle.type}:${l.items.map((i) => i.id).sort().join('+')}`).sort();

describe('planLoad', () => {
  it('1 台に収まれば最も安い車両に小さくする(4t を使わず軽で足りる)', () => {
    const p = planLoad([I('a', 100, 500), I('b', 200, 900)], V);
    expect(ids(p)).toEqual(['kei:a+b']);
    expect(p.cost).toBe(8000);
    expect(p.loads[0]!.utilization).toBeCloseTo(Math.max(300 / 350, 1400 / 2000), 10);
  });
  it('重量と容積の両方を守る: 重量は余っても容積で入らなければ別の車両', () => {
    const p = planLoad([I('light-big', 100, 11000), I('light-big2', 100, 11000)], V);
    expect(p.loads.map((l) => l.vehicle.type)).toEqual(['4t']); // 容積 22000 は 4t の 25000 に 1 台で入る
    const q = planLoad([I('a', 100, 11000), I('b', 100, 11000), I('c', 100, 11000)], V);
    expect(q.loads).toHaveLength(2); // 33000 > 25000
    expect(q.unplaced).toEqual([]);
  });
  it('FFD の例: 大きい荷物から詰めて台数を抑える', () => {
    // 2t(重量 2000)に: 1500 + 500、1200 + 800 の 2 台でちょうど。小さい順に詰めると 3 台になる
    const items = [I('a', 1500, 100), I('b', 1200, 100), I('c', 800, 100), I('d', 500, 100)];
    const p = planLoad(items, [{ type: '2t', maxWeight: 2000, maxVolume: 12000, cost: 22000 }]);
    expect(ids(p)).toEqual(['2t:a+d', '2t:b+c']);
    expect(p.cost).toBe(44000);
  });
  it('同時に積めない組み合わせは別の車両(食品と洗剤)。一方向の指定でも守る', () => {
    const items = [I('food', 100, 500, { group: '食品', noMixWith: ['洗剤'] }), I('soap', 100, 500, { group: '洗剤' }), I('box', 100, 500)];
    const p = planLoad(items, V);
    const sets = p.loads.map((l) => l.items.map((i) => i.id).sort());
    expect(sets.some((s) => s.includes('food') && s.includes('soap'))).toBe(false);
    expect(p.loads).toHaveLength(2);
    // 洗剤の側からの指定も同じ
    const q = planLoad([I('food', 100, 500, { group: '食品' }), I('soap', 100, 500, { group: '洗剤', noMixWith: ['食品'] })], V);
    expect(q.loads).toHaveLength(2);
  });
  it('どの車両にも載らない荷物は unplaced に理由つきで返す。載るものは計画に入る', () => {
    const p = planLoad([I('ok', 100, 500), I('heavy', 5000, 100), I('huge', 100, 30000), I('neg', -1, 1)], V);
    expect(p.unplaced.map((u) => [u.item.id, u.reason]).sort()).toEqual([['heavy', 'too_heavy'], ['huge', 'too_large'], ['neg', 'invalid']]);
    expect(ids(p)).toEqual(['kei:ok']);
  });
  it('重量の大きい車両と容積の大きい車両が別のとき、両方を同時に満たす車両が無い荷物は載らない', () => {
    const vs: Vehicle[] = [{ type: 'heavy', maxWeight: 4000, maxVolume: 5000, cost: 30000 }, { type: 'bulky', maxWeight: 1000, maxVolume: 20000, cost: 25000 }];
    const p = planLoad([I('x', 3000, 15000)], vs);
    expect(p.unplaced.map((u) => u.item.id)).toEqual(['x']);
    // 2 台の車両のうち、合計が両方に入る組み合わせで詰める
    const q = planLoad([I('a', 3000, 4000), I('b', 500, 12000)], vs);
    expect(q.loads.map((l) => l.vehicle.type).sort()).toEqual(['bulky', 'heavy']);
  });
  it('入力の順に左右されない。同じ大きさは id 順。空は空の計画', () => {
    const items = [I('c', 300, 1000), I('a', 300, 1000), I('b', 300, 1000), I('d', 1200, 6000)];
    expect(planLoad([...items].reverse(), V)).toEqual(planLoad(items, V));
    expect(planLoad([], V)).toEqual({ loads: [], unplaced: [], cost: 0 });
  });
  it('異常系: 車両なし・容量が 0・id と車種の重複', () => {
    expect(() => planLoad([], [])).toThrow(RangeError);
    expect(() => planLoad([], [{ type: 'x', maxWeight: 0, maxVolume: 1, cost: 1 }])).toThrow(RangeError);
    expect(() => planLoad([], [{ type: 'x', maxWeight: 1, maxVolume: 1, cost: -1 }])).toThrow(RangeError);
    expect(() => planLoad([I('a', 1, 1), I('a', 1, 1)], V)).toThrow('duplicate item id');
    expect(() => planLoad([], [V[0]!, V[0]!])).toThrow('duplicate vehicle type');
  });
});
