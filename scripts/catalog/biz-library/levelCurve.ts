/**
 * レベルと経験値の曲線（ゲーム・学習アプリ・会員制度・スキル習熟）。必要経験値を式（べき乗・指数・段階表）で定義し、
 * 累計経験値からレベルと次のレベルまでの進捗を求める。経験値の加算でレベルアップした回数と報酬のレベルも返す。外部ライブラリ不要。
 */
export type Curve =
  | { type: 'power'; base: number; exponent: number; maxLevel: number } // レベル n → n+1 に必要な経験値 = base × n^exponent
  | { type: 'exponential'; base: number; growth: number; maxLevel: number } // base × growth^(n-1)
  | { type: 'table'; needs: number[] }; // needs[i] = レベル i+1 → i+2 に必要な経験値（長さ + 1 が最大レベル）
export class CurveError extends Error {}

/** レベル level から次へ上がるのに必要な経験値（切り上げた整数）。最大レベルでは Infinity */
export function needForNext(level: number, c: Curve): number {
  const max = c.type === 'table' ? c.needs.length + 1 : c.maxLevel;
  if (!Number.isInteger(level) || level < 1) throw new CurveError('level は 1 以上の整数にしてください');
  if (level >= max) return Infinity;
  if (c.type === 'table') return c.needs[level - 1]!;
  if (!(c.base > 0) || !Number.isInteger(c.maxLevel) || c.maxLevel < 2) throw new CurveError('曲線の定義が不正です');
  return Math.ceil(c.type === 'power' ? c.base * level ** c.exponent : c.base * c.growth ** (level - 1));
}
/** レベル level になるのに必要な累計経験値（レベル 1 は 0） */
export function totalForLevel(level: number, c: Curve): number {
  let t = 0;
  for (let l = 1; l < level; l++) t += needForNext(l, c);
  return t;
}
export type Progress = { level: number; into: number; need: number; ratio: number; maxed: boolean };
/** 累計経験値から現在のレベルと進捗（そのレベルで何点・次まで何点・割合） */
export function progressOf(totalExp: number, c: Curve): Progress {
  if (!(totalExp >= 0) || !Number.isFinite(totalExp)) throw new CurveError('経験値は 0 以上の数値にしてください');
  let level = 1, left = Math.floor(totalExp);
  for (;;) {
    const need = needForNext(level, c);
    if (need === Infinity) return { level, into: left, need: Infinity, ratio: 1, maxed: true };
    if (left < need) return { level, into: left, need, ratio: left / need, maxed: false };
    left -= need;
    level++;
  }
}
/** 経験値を足す。上がったレベルの一覧（報酬の付与用）も返す */
export function gainExp(totalExp: number, gained: number, c: Curve) {
  if (!(gained >= 0)) throw new CurveError('加算する経験値は 0 以上にしてください');
  const before = progressOf(totalExp, c), after = progressOf(totalExp + gained, c);
  return { totalExp: totalExp + gained, before, after, levelsGained: Array.from({ length: after.level - before.level }, (_, i) => before.level + 1 + i) };
}
