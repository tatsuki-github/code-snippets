/**
 * 移行元と移行先の突き合わせ（切り替え前の確認）。移行元（WXR など）と移行先（CMS の一覧）を、コレクション + スラッグで照合して、
 * 足りない・余分・状態の違い・日付の違い・重複・件数の差を返す。CMS に依存しない（呼び出し側が両方を Entry の一覧にする）。
 * - wpStatusToEmdash: WordPress のステータスが取り込みで何になるか（公式ドキュメントの対応: publish→published、draft・pending・private→draft、
 *   未来の日付の future→scheduled、過去・日付なしの future・trash・不明→draft）
 * - normalizeKeySlug: スラッグの照合用の正規形（%エンコードをデコード・NFC・小文字）。移行先がデコード済み/エンコード済みのどちらで持っていても同じ記事と判定する
 * - compareInventories: 照合。ok は「足りない・状態の違い・日付の違い・重複が無い」
 */
export type EmdashStatus = 'published' | 'draft' | 'scheduled';
export function wpStatusToEmdash(status: string, dateGmt: string | null, now: Date = new Date()): EmdashStatus {
  if (status === 'publish') return 'published';
  if (status === 'future') return dateGmt && Date.parse(dateGmt) > now.getTime() ? 'scheduled' : 'draft';
  return 'draft';
}
export const normalizeKeySlug = (slug: string): string => { let s = slug.trim(); if (/%[0-9a-f]{2}/i.test(s)) { try { s = decodeURIComponent(s); } catch { /* そのまま */ } } return s.normalize('NFC').toLowerCase(); };

export type Entry = { group: string; slug: string; status?: string; /** 公開日時（ISO）。 */ date?: string | null; title?: string; locale?: string };
export type DiffOptions = { /** 日付の許容差（秒、既定 60）。 */ dateToleranceSec?: number; /** 状態を比べない。 */ ignoreStatus?: boolean; ignoreDate?: boolean };
export type Diff = {
  ok: boolean; counts: Record<string, { source: number; target: number }>;
  missing: Entry[]; extra: Entry[]; statusMismatch: { key: string; source: string; target: string }[]; dateMismatch: { key: string; source: string; target: string; diffSec: number }[];
  duplicatesInTarget: { key: string; count: number }[]; duplicatesInSource: { key: string; count: number }[];
};
const keyOf = (e: Entry) => `${e.group}:${e.locale ?? ''}:${normalizeKeySlug(e.slug)}`;
export const prettyKey = (k: string) => { const [g, l, ...s] = k.split(':'); return `${g}${l ? `(${l})` : ''}/${s.join(':')}`; };

export function compareInventories(source: readonly Entry[], target: readonly Entry[], o: DiffOptions = {}): Diff {
  const tol = (o.dateToleranceSec ?? 60) * 1000;
  const index = (list: readonly Entry[]) => { const m = new Map<string, Entry[]>(); for (const e of list) { const k = keyOf(e); (m.get(k) ?? m.set(k, []).get(k)!).push(e); } return m; };
  const s = index(source); const t = index(target);
  const counts: Diff['counts'] = Object.create(null);
  for (const e of source) (counts[e.group] ??= { source: 0, target: 0 }).source++;
  for (const e of target) (counts[e.group] ??= { source: 0, target: 0 }).target++;
  const d: Diff = { ok: true, counts, missing: [], extra: [], statusMismatch: [], dateMismatch: [], duplicatesInTarget: [], duplicatesInSource: [] };
  for (const [k, es] of s) {
    if (es.length > 1) d.duplicatesInSource.push({ key: prettyKey(k), count: es.length });
    const te = t.get(k);
    if (!te) { d.missing.push(es[0]!); continue; }
    if (te.length > 1) d.duplicatesInTarget.push({ key: prettyKey(k), count: te.length });
    const a = es[0]!; const b = te[0]!;
    if (!o.ignoreStatus && a.status !== undefined && b.status !== undefined && a.status !== b.status) d.statusMismatch.push({ key: prettyKey(k), source: a.status, target: b.status });
    if (!o.ignoreDate && a.date && b.date) { const diff = Math.abs(Date.parse(a.date) - Date.parse(b.date)); if (Number.isFinite(diff) && diff > tol) d.dateMismatch.push({ key: prettyKey(k), source: a.date, target: b.date, diffSec: Math.round(diff / 1000) }); }
  }
  for (const [k, es] of t) if (!s.has(k)) d.extra.push(es[0]!);
  d.ok = !d.missing.length && !d.statusMismatch.length && !d.dateMismatch.length && !d.duplicatesInTarget.length;
  return d;
}
