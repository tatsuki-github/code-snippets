/**
 * 重複レコードの統合（ゴールデンレコードの作成）。名寄せで同じ人・会社と判定された複数のレコードを、
 * 項目ごとの規則（最新・最長・最頻・ソース優先・最初の非空）で 1 件にまとめ、各項目をどのレコードから採ったかも返す。外部ライブラリ不要。
 */
export type Rule = 'newest' | 'longest' | 'mostFrequent' | 'firstNonEmpty' | { priority: string[] };
export type SourceRecord = { id: string; source: string; updatedAt: string; data: Record<string, unknown> };
export type Merged = { data: Record<string, unknown>; picked: Record<string, string>; conflicts: Record<string, unknown[]> };

const empty = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
const key = (v: unknown) => JSON.stringify(v);

/**
 * rules: 項目名 → 規則（未指定の項目は defaultRule、既定は newest）。
 * conflicts: 空でない値が 2 通り以上あった項目の、候補の一覧（人の確認用）。
 */
export function mergeDuplicates(records: SourceRecord[], rules: Record<string, Rule> = {}, defaultRule: Rule = 'newest'): Merged {
  if (!records.length) throw new Error('レコードが空です');
  const newestFirst = [...records].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : a.id < b.id ? -1 : 1));
  const fields = new Set(records.flatMap((r) => Object.keys(r.data)));
  const data: Record<string, unknown> = {};
  const picked: Record<string, string> = {};
  const conflicts: Record<string, unknown[]> = {};
  for (const f of fields) {
    const have = newestFirst.filter((r) => !empty(r.data[f]));
    if (!have.length) continue;
    const distinct = [...new Map(have.map((r) => [key(r.data[f]), r.data[f]])).values()];
    if (distinct.length > 1) conflicts[f] = distinct;
    const rule = rules[f] ?? defaultRule;
    let chosen = have[0]!; // newest（更新日時が同じなら id の小さい方）
    if (rule === 'longest') chosen = have.reduce((a, b) => (String(b.data[f]).length > String(a.data[f]).length ? b : a));
    else if (rule === 'firstNonEmpty') chosen = [...records].find((r) => !empty(r.data[f]))!; // 入力順
    else if (rule === 'mostFrequent') {
      const count = new Map<string, number>();
      for (const r of have) count.set(key(r.data[f]), (count.get(key(r.data[f])) ?? 0) + 1);
      const top = Math.max(...count.values());
      chosen = have.find((r) => count.get(key(r.data[f])) === top)!; // 同数なら新しい方
    } else if (typeof rule === 'object') {
      const rank = (s: string) => (rule.priority.includes(s) ? rule.priority.indexOf(s) : Infinity);
      chosen = have.reduce((a, b) => (rank(b.source) < rank(a.source) ? b : a));
    }
    data[f] = chosen.data[f];
    picked[f] = chosen.id;
  }
  return { data, picked, conflicts };
}
