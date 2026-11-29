/**
 * ABC 分析（パレート分析）: 品目を金額（売上・在庫金額・出荷数など）の大きい順に並べ、累積構成比でランクを付ける。外部ライブラリ不要。
 * ランクは「その品目を足す前の累積構成比」で決める。たとえば A の閾値が 80% なら、足す前の累積が 80% 未満の品目が A（先頭の品目は必ず A）、
 * 次の閾値（既定 95%）まで B、それ以降が C。1 品目で閾値を大きく超えても、その品目は上位のランクになる。
 * 同額のときは品目 ID の順で決める（毎回同じ結果）。
 */
export class AbcError extends Error {}
const fail = (m: string): never => { throw new AbcError(m); };

export type AbcItem = { id: string; value: number };
export type AbcRank = 'A' | 'B' | 'C';
export type AbcRow = { id: string; value: number; share: number; cumulativeShare: number; rank: AbcRank };

export function abcAnalysis(items: readonly AbcItem[], o: { aUpTo?: number; bUpTo?: number } = {}) {
  const a = o.aUpTo ?? 80, b = o.bUpTo ?? 95;
  if (!(a > 0 && a < b && b <= 100)) fail('閾値は 0 < A < B ≤ 100（%）で指定してください');
  const ids = new Set<string>();
  for (const item of items) {
    if (!item.id || ids.has(item.id)) fail(`品目 ID が空か重複しています: ${item.id}`);
    ids.add(item.id);
    if (!Number.isFinite(item.value) || item.value < 0) fail(`金額は 0 以上の数で指定してください: ${item.id}`);
  }
  const total = items.reduce((s, x) => s + x.value, 0);
  const sorted = [...items].sort((x, y) => y.value - x.value || (x.id < y.id ? -1 : 1));
  let before = 0;
  const rows: AbcRow[] = sorted.map((item) => {
    const beforeShare = total === 0 ? 100 : (before / total) * 100;
    const rank: AbcRank = total > 0 && beforeShare < a ? 'A' : total > 0 && beforeShare < b ? 'B' : 'C';
    before += item.value;
    return { id: item.id, value: item.value, share: total === 0 ? 0 : (item.value / total) * 100, cumulativeShare: total === 0 ? 0 : (before / total) * 100, rank };
  });
  const count = (r: AbcRank) => rows.filter((x) => x.rank === r).length;
  const sum = (r: AbcRank) => rows.filter((x) => x.rank === r).reduce((s, x) => s + x.value, 0);
  return { rows, total, summary: { A: { items: count('A'), value: sum('A') }, B: { items: count('B'), value: sum('B') }, C: { items: count('C'), value: sum('C') } } };
}
