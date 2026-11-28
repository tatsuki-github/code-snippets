/**
 * 会員ランクの判定（期間内の利用額・ポイントでランクを決め、昇格は即時・降格は 1 段ずつ）。
 * 「あと○○で次のランク」の進捗表示にも使える。外部ライブラリ不要。
 */
export type Tier = { name: string; minValue: number }; // minValue: そのランクに必要な期間内の累計（0 から昇順）
export class TierError extends Error {}

function sorted(tiers: Tier[]): Tier[] {
  if (!tiers.length) throw new TierError('ランクが空です');
  const t = [...tiers].sort((a, b) => a.minValue - b.minValue);
  if (t[0]!.minValue !== 0) throw new TierError('最下位のランクの minValue は 0 にしてください');
  if (new Set(t.map((x) => x.minValue)).size !== t.length || new Set(t.map((x) => x.name)).size !== t.length) throw new TierError('ランクの名前・基準値が重複しています');
  return t;
}
/** 期間内の累計 value に相当するランク */
export function tierFor(tiers: Tier[], value: number): Tier {
  if (!Number.isFinite(value) || value < 0) throw new TierError('value は 0 以上の数値にしてください');
  const t = sorted(tiers);
  return [...t].reverse().find((x) => value >= x.minValue)!;
}
/** 現在の値での進捗: 次のランクと、あといくらで届くか。最上位なら next は null */
export function tierProgress(tiers: Tier[], value: number) {
  const t = sorted(tiers);
  const current = tierFor(t, value);
  const next = t[t.indexOf(current) + 1] ?? null;
  return { current, next, remaining: next ? next.minValue - value : 0, ratio: next ? (value - current.minValue) / (next.minValue - current.minValue) : 1 };
}
/**
 * 期間の切り替わり時の更新。実績のランクが今より上なら一気に昇格、下なら 1 段だけ降格（急に特典を失わないように）。
 * 降格を即時にしたいときは gradual: false。
 */
export function nextTier(tiers: Tier[], currentName: string, valueLastPeriod: number, opts: { gradual?: boolean } = {}): { tier: Tier; change: 'promoted' | 'demoted' | 'kept' } {
  const t = sorted(tiers);
  const cur = t.find((x) => x.name === currentName);
  if (!cur) throw new TierError(`未定義のランクです: ${currentName}`);
  const earned = tierFor(t, valueLastPeriod);
  const ci = t.indexOf(cur), ei = t.indexOf(earned);
  if (ei > ci) return { tier: earned, change: 'promoted' };
  if (ei < ci) return { tier: opts.gradual === false ? earned : t[ci - 1]!, change: 'demoted' };
  return { tier: cur, change: 'kept' };
}
