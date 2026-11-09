/**
 * 個人データの保存期間と削除（決済・会員・問い合わせの個人情報）。種別ごとの保存期間、法定の保存義務、法的な保全（訴訟・調査）、本人からの削除請求への対応、請求の対応期限。
 * - retainUntil: 種別の規則（起点 + 年/月/日）から保存期限。起点（解約日など）がまだ無ければ期限なし（null）
 * - evaluate: 今日の時点で、そのデータをどうするか: keep（保存）/ delete / anonymize（個人を特定できなくする）/ retain_for_legal（法定の保存義務のため削除請求でも残す。処理は制限し、期限で消す）
 * - purgeBatch: 期限を過ぎて消す（または匿名化する）対象を、期限の古い順に上限件数まで
 * - requestDeadline / requestStatus: 開示・削除の請求の対応期限（暦日または営業日）と、その状態
 * 日付は 'YYYY-MM-DD'（日本時間の暦の日付）。
 */
const DAY = 86_400_000;
const num = (s: string): number => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
};
const str = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
function addMonths(date: string, months: number): string {
  num(date);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const idx = y * 12 + (m - 1) + months;
  const ny = Math.floor(idx / 12); const nm = (idx % 12) + 1;
  return `${pad(ny, 4)}-${pad(nm)}-${pad(Math.min(d, new Date(Date.UTC(ny, nm, 0)).getUTCDate()))}`;
}

export type Rule = {
  category: string;
  /** 保存期間の起点。created=作成日、closed=解約・完了日、lastUsed=最後の利用日。 */ from: 'created' | 'closed' | 'lastUsed';
  years?: number; months?: number; days?: number;
  /** 期限を過ぎたとき: 削除するか、匿名化するか。 */ onExpire: 'delete' | 'anonymize';
  /** 法定の保存義務がある種別（削除請求があっても期限まで残す）。 */ legal?: boolean;
};
export type RecordInfo = { category: string; createdAt: string; closedAt?: string | null; lastUsedAt?: string | null };

function checkRule(r: Rule): void {
  for (const k of ['years', 'months', 'days'] as const) { const v = r[k]; if (v !== undefined && (!Number.isInteger(v) || v < 0 || v > 1200)) throw new RangeError(`${r.category}: ${k} must be a non-negative integer`); }
  if ((r.years ?? 0) + (r.months ?? 0) + (r.days ?? 0) === 0 && r.from !== 'closed' && r.from !== 'lastUsed') throw new RangeError(`${r.category}: 保存期間が 0 です`);
}
function ruleFor(rules: readonly Rule[], category: string): Rule {
  const r = rules.find((x) => x.category === category);
  if (!r) throw new RangeError(`保存期間の規則がありません: ${category}`);
  checkRule(r);
  return r;
}

/** 保存期限（この日まで保存してよい・しなければならない。翌日から期限切れ）。起点が無ければ null。 */
export function retainUntil(rec: RecordInfo, rules: readonly Rule[]): { until: string | null; rule: Rule } {
  const rule = ruleFor(rules, rec.category);
  const base = rule.from === 'created' ? rec.createdAt : rule.from === 'closed' ? rec.closedAt : rec.lastUsedAt;
  if (!base) return { until: null, rule };
  const withMonths = addMonths(base, (rule.years ?? 0) * 12 + (rule.months ?? 0));
  return { until: str(num(withMonths) + (rule.days ?? 0)), rule };
}

export type Action = 'keep' | 'delete' | 'anonymize' | 'retain_for_legal';
export type Decision = { action: Action; until: string | null; reason: 'open' | 'legal_hold' | 'within_retention' | 'expired' | 'erasure_request' | 'legal_retention' };
export function evaluate(rec: RecordInfo, today: string, rules: readonly Rule[], o: { legalHold?: boolean; erasureRequested?: boolean } = {}): Decision {
  const { until, rule } = retainUntil(rec, rules);
  const t = num(today);
  if (o.legalHold) return { action: 'keep', until, reason: 'legal_hold' };
  if (until === null) return o.erasureRequested && !rule.legal ? { action: rule.onExpire, until, reason: 'erasure_request' } : { action: 'keep', until, reason: 'open' };
  if (t > num(until)) return { action: rule.onExpire, until, reason: 'expired' };
  if (o.erasureRequested) return rule.legal ? { action: 'retain_for_legal', until, reason: 'legal_retention' } : { action: rule.onExpire, until, reason: 'erasure_request' };
  return { action: 'keep', until, reason: 'within_retention' };
}

/** 期限を過ぎて処理する対象（delete / anonymize）を、期限の古い順に最大 limit 件。法的な保全中は含めない。 */
export function purgeBatch<T extends RecordInfo & { id: string; legalHold?: boolean }>(records: readonly T[], today: string, rules: readonly Rule[], limit = 500): { record: T; action: 'delete' | 'anonymize'; until: string }[] {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100_000) throw new RangeError('limit must be 1..100000');
  const out: { record: T; action: 'delete' | 'anonymize'; until: string }[] = [];
  for (const r of records) {
    const d = evaluate(r, today, rules, { legalHold: r.legalHold });
    if (d.reason === 'expired' && (d.action === 'delete' || d.action === 'anonymize')) out.push({ record: r, action: d.action, until: d.until! });
  }
  return out.sort((a, b) => (a.until < b.until ? -1 : a.until > b.until ? 1 : a.record.id < b.record.id ? -1 : 1)).slice(0, limit);
}

/** 請求の対応期限。受付日から days 日（暦日。既定 30）。isBusinessDay を渡すと営業日で数える。 */
export function requestDeadline(receivedOn: string, days = 30, isBusinessDay?: (date: string) => boolean): string {
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new RangeError('days must be 1..365');
  const start = num(receivedOn);
  if (!isBusinessDay) return str(start + days);
  let d = start; let left = days; let guard = 0;
  while (left > 0) { d++; if (++guard > 2000) throw new RangeError('営業日が見つかりません'); if (isBusinessDay(str(d))) left--; }
  return str(d);
}
export function requestStatus(deadline: string, today: string, warnDays = 7): { state: 'open' | 'due_soon' | 'overdue'; daysLeft: number } {
  const daysLeft = num(deadline) - num(today);
  return { state: daysLeft < 0 ? 'overdue' : daysLeft <= warnDays ? 'due_soon' : 'open', daysLeft };
}
