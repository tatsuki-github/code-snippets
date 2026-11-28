import { describe, expect, it } from 'vitest';
import { distance, optimizeRoute, routeLength, type Point } from './routeOptimizer';

const p = (id: string, x: number, y: number): Point => ({ id, x, y });

describe('routeOptimizer', () => {
  it('正方形の 4 隅を周回: 周長 4（交差する順に並べても直る）', () => {
    const r = optimizeRoute([p('a', 0, 0), p('c', 1, 1), p('b', 1, 0), p('d', 0, 1)], { closed: true });
    expect(r.length).toBeCloseTo(4, 9);
    expect(r.order[0]!.id).toBe('a');
  });
  it('直線上に散らばった点は、端から順に並ぶ（回らない場合）', () => {
    const pts = [p('3', 3, 0), p('0', 0, 0), p('2', 2, 0), p('1', 1, 0), p('4', 4, 0)];
    const r = optimizeRoute(pts, { startId: '0' });
    expect(r.order.map((x) => x.id)).toEqual(['0', '1', '2', '3', '4']);
    expect(r.length).toBeCloseTo(4, 9);
  });
  it('出発地を固定できる（途中の点を指定しても先頭になる）', () => {
    const r = optimizeRoute([p('a', 0, 0), p('b', 5, 0), p('c', 10, 0)], { startId: 'b' });
    expect(r.order[0]!.id).toBe('b');
  });
  it('2-opt で最近傍法より短くなる（既知の悪い配置）', () => {
    // 最近傍法は端から端へ飛んで戻る遠回りをしやすい
    const pts = [p('s', 0, 0), p('a', 1, 0), p('b', 2, 0.1), p('c', 3, 0), p('d', 3, 1), p('e', 2, 1.1), p('f', 1, 1), p('g', 0, 1)];
    const r = optimizeRoute(pts, { closed: true, startId: 's' });
    const naive = routeLength(pts, 'euclid', true);
    expect(r.length).toBeLessThanOrEqual(naive);
    expect(r.length).toBeLessThan(8.5); // 最適は約 8.2
  });
  it('緯度経度: 東京駅 → 新宿駅は約 6.1 km（ハーバーサイン）', () => {
    const d = distance(p('t', 139.7671, 35.6812), p('s', 139.7005, 35.6896), 'haversine');
    expect(d).toBeGreaterThan(5800);
    expect(d).toBeLessThan(6400);
    expect(distance(p('a', 0, 0), p('b', 0, 0), 'haversine')).toBe(0);
    expect(distance(p('a', 0, 0), p('b', 180, 0), 'haversine')).toBeCloseTo(Math.PI * 6371008.8, -2);
  });
  it('順番は決定的（同じ入力・同じ結果）。点が 0〜2 個でも動く', () => {
    const pts = [p('a', 0, 0), p('b', 1, 1), p('c', 2, 2), p('d', 1, 0)];
    expect(optimizeRoute(pts).order.map((x) => x.id)).toEqual(optimizeRoute([...pts]).order.map((x) => x.id));
    expect(optimizeRoute([]).order).toEqual([]);
    expect(optimizeRoute([p('a', 0, 0)]).length).toBe(0);
    expect(optimizeRoute([p('a', 0, 0), p('b', 3, 4)]).length).toBe(5);
  });
  it('どの点も 1 回ずつ含まれる（50 点）', () => {
    const pts = Array.from({ length: 50 }, (_, i) => p(`p${i}`, (i * 37) % 101, (i * 53) % 97));
    const r = optimizeRoute(pts, { closed: true });
    expect(r.order).toHaveLength(50);
    expect(new Set(r.order.map((x) => x.id)).size).toBe(50);
  });
  it('不正な入力は例外', () => {
    expect(() => optimizeRoute([p('a', 0, 0), p('a', 1, 1)])).toThrow('重複');
    expect(() => optimizeRoute([p('a', Number.NaN, 0), p('b', 1, 1), p('c', 2, 2)])).toThrow();
    expect(() => optimizeRoute([p('a', 0, 0), p('b', 1, 1), p('c', 2, 2)], { startId: 'zz' })).toThrow('出発地');
    expect(() => optimizeRoute([p('a', 0, 100), p('b', 1, 1)], { metric: 'haversine' })).toThrow('緯度');
  });
});
