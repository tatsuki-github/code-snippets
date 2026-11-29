/**
 * ガチャの天井（ピティ）。外れが続くほど当たりやすくなる確率（ソフト天井）と、N 回目で必ず当たる天井（ハード天井）、
 * 「次の当たりは必ず ○○」の確定枠、期待回数・累積確率の計算。シード付き乱数と組み合わせて再現できる。外部ライブラリ不要。
 * 確率表示は景品表示法・各プラットフォームの規約に従うこと（実際の確率を表示する）。
 */
export type PityConfig = {
  baseRate: number; // 基本の当選確率（0〜1）
  softStart?: number; // この回数（外れの連続）から確率を上げ始める（既定: なし）
  softStep?: number; // 1 回ごとに上がる確率（既定 0.06）
  hardPity: number; // この回数目で必ず当たる
};
export type PityState = { misses: number; guaranteedFeatured: boolean };
export class PityError extends Error {}

function check(c: PityConfig) {
  if (!(c.baseRate > 0 && c.baseRate <= 1) || !Number.isInteger(c.hardPity) || c.hardPity < 1) throw new PityError('確率は 0 より大きく 1 以下、天井は 1 以上の整数にしてください');
  if (c.softStart !== undefined && (c.softStart < 1 || c.softStart > c.hardPity)) throw new PityError('softStart は 1〜hardPity にしてください');
}
/** 外れが misses 回続いているときの、次の 1 回の当選確率。hardPity 回目（misses = hardPity - 1）は 1 */
export function rateAt(misses: number, c: PityConfig): number {
  check(c);
  if (misses + 1 >= c.hardPity) return 1;
  if (c.softStart !== undefined && misses + 1 >= c.softStart) return Math.min(1, c.baseRate + (misses + 1 - c.softStart + 1) * (c.softStep ?? 0.06));
  return c.baseRate;
}
/** 1 回引く。rand は 0 以上 1 未満の乱数。featuredRate: 当たりのうち「ピックアップ」の割合（外したら次は確定）。featuredRate を省くと当たりだけを返す */
export function pull(state: PityState, c: PityConfig, rand: () => number, featuredRate?: number): { won: boolean; featured: boolean; state: PityState } {
  const win = rand() < rateAt(state.misses, c);
  if (!win) return { won: false, featured: false, state: { ...state, misses: state.misses + 1 } };
  const featured = featuredRate === undefined ? false : state.guaranteedFeatured || rand() < featuredRate;
  return { won: true, featured, state: { misses: 0, guaranteedFeatured: featuredRate === undefined ? false : !featured } };
}
/** 当たるまでの期待回数と、n 回以内に 1 回でも当たる確率（累積） */
export function expectation(c: PityConfig): { expectedPulls: number; cumulative: number[] } {
  check(c);
  let survive = 1, expected = 0;
  const cumulative: number[] = [];
  for (let n = 1; n <= c.hardPity; n++) {
    const p = rateAt(n - 1, c);
    expected += n * survive * p;
    survive *= 1 - p;
    cumulative.push(1 - survive);
  }
  return { expectedPulls: expected, cumulative };
}
