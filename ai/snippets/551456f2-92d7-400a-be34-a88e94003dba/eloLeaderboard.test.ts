import { describe, expect, it } from 'vitest';
import { around, expectedScore, kFactor, leaderboard, playMatch } from './eloLeaderboard';

describe('elo', () => {
  it('期待勝率: 同じなら 50%、400 点差で約 91%、足すと 1', () => {
    expect(expectedScore(1500, 1500)).toBe(0.5);
    expect(expectedScore(1900, 1500)).toBeCloseTo(0.9091, 4);
    expect(expectedScore(1500, 1900) + expectedScore(1900, 1500)).toBeCloseTo(1, 12);
  });
  it('同じレーティングで K=32 なら勝者 +16・敗者 -16。引き分けは動かない', () => {
    const r = playMatch({ rating: 1500, games: 50 }, { rating: 1500, games: 50 }, 1, { k: 32 });
    expect([r.deltaA, r.deltaB]).toEqual([16, -16]);
    expect(r.a).toEqual({ rating: 1516, games: 51 });
    const d = playMatch({ rating: 1500, games: 50 }, { rating: 1500, games: 50 }, 0.5);
    expect([d.deltaA, d.deltaB]).toEqual([0, 0]);
  });
  it('格上に勝つと大きく、格下に勝つと小さく動く（K=20: 1500 vs 1700 → +15、1700 vs 1500 → +5）', () => {
    expect(playMatch({ rating: 1500, games: 50 }, { rating: 1700, games: 50 }, 1).deltaA).toBe(15);
    expect(playMatch({ rating: 1700, games: 50 }, { rating: 1500, games: 50 }, 1).deltaA).toBe(5);
    expect(playMatch({ rating: 1700, games: 50 }, { rating: 1500, games: 50 }, 0).deltaA).toBe(-15);
  });
  it('K 値: 新規 40、通常 20、2400 以上 10。新規の相手は新規の K で動く', () => {
    expect([kFactor(0, 1500), kFactor(29, 1500), kFactor(30, 1500), kFactor(100, 2400)]).toEqual([40, 40, 20, 10]);
    const r = playMatch({ rating: 1500, games: 0 }, { rating: 1500, games: 100 }, 1);
    expect([r.deltaA, r.deltaB]).toEqual([20, -10]);
  });
  it('不正な結果は例外', () => {
    expect(() => playMatch({ rating: 1, games: 0 }, { rating: 1, games: 0 }, 2 as 1)).toThrow(RangeError);
  });
});

describe('leaderboard', () => {
  const entries = [{ id: 'a', score: 90, achievedAt: 3 }, { id: 'b', score: 90, achievedAt: 1 }, { id: 'c', score: 70 }, { id: 'd', score: 50 }];
  it('同点は同順位で次は飛ぶ。同点内は先に達成した人が上', () => {
    expect(leaderboard(entries).map((e) => [e.id, e.rank])).toEqual([['b', 1], ['a', 1], ['c', 3], ['d', 4]]);
  });
  it('入力の並びに依らず同じ結果。昇順（タイム計測など）も選べる', () => {
    expect(leaderboard([...entries].reverse())).toEqual(leaderboard(entries));
    expect(leaderboard(entries, { order: 'asc' }).map((e) => e.id)).toEqual(['d', 'c', 'b', 'a']);
  });
  it('全員同点なら全員 1 位。空なら空。id 重複は例外', () => {
    expect(leaderboard([{ id: 'x', score: 1 }, { id: 'y', score: 1 }]).map((e) => e.rank)).toEqual([1, 1]);
    expect(leaderboard([])).toEqual([]);
    expect(() => leaderboard([{ id: 'x', score: 1 }, { id: 'x', score: 2 }])).toThrow();
  });
  it('自分の周辺: 端では短くなり、居なければ空', () => {
    const b = leaderboard(entries);
    expect(around(b, 'c', 1).map((e) => e.id)).toEqual(['a', 'c', 'd']);
    expect(around(b, 'b', 1).map((e) => e.id)).toEqual(['b', 'a']);
    expect(around(b, 'zzz')).toEqual([]);
  });
});
