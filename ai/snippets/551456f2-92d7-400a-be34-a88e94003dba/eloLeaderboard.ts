/**
 * 対戦レーティング（Elo）とランキング（同点は同順位・先に達成した人が上）。ゲーム・スポーツ・社内コンテスト・将棋や囲碁のアプリに。
 * 外部ライブラリ不要。
 */
/** 勝つ確率の期待値（0〜1）。自分 ra・相手 rb。400 点差で約 91% */
export function expectedScore(ra: number, rb: number): number {
  return 1 / (1 + 10 ** ((rb - ra) / 400));
}
/** 試合数や実力による K 値（更新の大きさ）。新規は大きく動かし、上位は安定させる（FIDE の方式を単純化） */
export function kFactor(games: number, rating: number): number {
  if (games < 30) return 40;
  return rating >= 2400 ? 10 : 20;
}
export type Player = { rating: number; games: number };
/** 1 試合の結果で両者を更新する。scoreA: A が勝ちなら 1、引き分け 0.5、負け 0。レーティングは整数に丸める（合計は保存されない場合がある） */
export function playMatch(a: Player, b: Player, scoreA: 0 | 0.5 | 1, opts: { k?: number } = {}): { a: Player; b: Player; deltaA: number; deltaB: number } {
  if (![0, 0.5, 1].includes(scoreA)) throw new RangeError('scoreA は 0・0.5・1 のどれかにしてください');
  const ea = expectedScore(a.rating, b.rating);
  const ka = opts.k ?? kFactor(a.games, a.rating), kb = opts.k ?? kFactor(b.games, b.rating);
  const deltaA = Math.round(ka * (scoreA - ea));
  const deltaB = Math.round(kb * (1 - scoreA - (1 - ea)));
  return { a: { rating: a.rating + deltaA, games: a.games + 1 }, b: { rating: b.rating + deltaB, games: b.games + 1 }, deltaA, deltaB };
}

export type Entry = { id: string; score: number; achievedAt?: number };
export type Ranked = Entry & { rank: number };
/**
 * 順位表。同点は同順位で、次は飛ぶ（1, 2, 2, 4）。tieBreak: 'earlier' なら同点でも先に達成した人を上に並べる（順位は同じ）。
 * 並びは決定的（点数 → 達成時刻 → id）。
 */
export function leaderboard(entries: Entry[], o: { order?: 'desc' | 'asc' } = {}): Ranked[] {
  const dir = o.order === 'asc' ? 1 : -1;
  if (new Set(entries.map((e) => e.id)).size !== entries.length) throw new Error('id が重複しています');
  const sorted = [...entries].sort((x, y) => dir * (x.score - y.score) || (x.achievedAt ?? 0) - (y.achievedAt ?? 0) || (x.id < y.id ? -1 : 1));
  let rank = 0;
  return sorted.map((e, i) => {
    if (i === 0 || e.score !== sorted[i - 1]!.score) rank = i + 1;
    return { ...e, rank };
  });
}
/** 自分の周辺（上下 n 件）を切り出す。ランキング画面で「あなたの順位」を見せるとき */
export function around(board: Ranked[], id: string, n = 2): Ranked[] {
  const i = board.findIndex((e) => e.id === id);
  return i < 0 ? [] : board.slice(Math.max(0, i - n), i + n + 1);
}
