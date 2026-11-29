/**
 * 経費精算の規程チェック（費目ごとの 1 件の上限・1 日の上限・領収書が必要な金額・承認が必要な金額）と、日当の計算。外部ライブラリ不要。金額は円の整数。
 * 明細を日付順（同日は ID 順）に処理し、支払える金額（上限で切った額）と、規程に反した理由のコードを返す。
 * 理由: unknown-category（規程にない費目・支払 0）、over-item-limit（1 件の上限超え）、over-daily-limit（1 日の上限超え）、receipt-required（領収書なし）、approval-required（承認が必要な金額）
 * 規程の内容は会社ごとに違うので、規程は引数で渡す。
 */
export class ExpensePolicyError extends Error {}
const fail = (m: string): never => { throw new ExpensePolicyError(m); };

export type ExpenseRule = { category: string; perItemLimit?: number; dailyLimit?: number; /** この金額を超える明細は領収書が必要。 */ receiptRequiredOver?: number; /** この金額以上の明細は事前の承認が必要。 */ approvalFrom?: number };
export type ExpenseLine = { id: string; date: string; category: string; amount: number; hasReceipt: boolean };
export type ExpenseIssue = 'unknown-category' | 'over-item-limit' | 'over-daily-limit' | 'receipt-required' | 'approval-required';
export type ExpenseResult = { id: string; amount: number; payable: number; issues: ExpenseIssue[] };

const nonNeg = (n: number | undefined, what: string) => { if (n !== undefined && (!Number.isSafeInteger(n) || n < 0)) fail(`${what} は 0 以上の整数（円）で指定してください`); };

export function checkExpenses(lines: readonly ExpenseLine[], rules: readonly ExpenseRule[]) {
  const byCategory = new Map<string, ExpenseRule>();
  for (const r of rules) {
    if (!r.category || byCategory.has(r.category)) fail(`費目が空か重複しています: ${r.category}`);
    for (const [k, v] of [['1 件の上限', r.perItemLimit], ['1 日の上限', r.dailyLimit], ['領収書の要否の金額', r.receiptRequiredOver], ['承認の金額', r.approvalFrom]] as const) nonNeg(v, `${r.category} の${k}`);
    byCategory.set(r.category, r);
  }
  const ids = new Set<string>();
  for (const l of lines) {
    if (!l.id || ids.has(l.id)) fail(`明細 ID が空か重複しています: ${l.id}`);
    ids.add(l.id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(l.date) || Number.isNaN(Date.parse(l.date))) fail(`日付は YYYY-MM-DD で指定してください: ${l.id}`);
    nonNeg(l.amount, `明細 ${l.id} の金額`);
    if (typeof l.hasReceipt !== 'boolean') fail(`明細 ${l.id} の領収書の有無が不正です`);
  }
  const used = new Map<string, number>();
  const results = new Map<string, ExpenseResult>();
  for (const l of [...lines].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1))) {
    const rule = byCategory.get(l.category);
    const issues: ExpenseIssue[] = [];
    let payable = l.amount;
    if (!rule) { results.set(l.id, { id: l.id, amount: l.amount, payable: 0, issues: ['unknown-category'] }); continue; }
    if (rule.perItemLimit !== undefined && payable > rule.perItemLimit) { payable = rule.perItemLimit; issues.push('over-item-limit'); }
    if (rule.dailyLimit !== undefined) {
      const key = `${l.category}\n${l.date}`;
      const remaining = Math.max(0, rule.dailyLimit - (used.get(key) ?? 0));
      if (payable > remaining) { payable = remaining; issues.push('over-daily-limit'); }
      used.set(key, (used.get(key) ?? 0) + payable);
    }
    if (rule.receiptRequiredOver !== undefined && l.amount > rule.receiptRequiredOver && !l.hasReceipt) issues.push('receipt-required');
    if (rule.approvalFrom !== undefined && l.amount >= rule.approvalFrom) issues.push('approval-required');
    results.set(l.id, { id: l.id, amount: l.amount, payable, issues });
  }
  const ordered = lines.map((l) => results.get(l.id)!);
  return { results: ordered, totalPayable: ordered.reduce((s, r) => s + r.payable, 0), flagged: ordered.filter((r) => r.issues.length).map((r) => r.id) };
}

/** 日当: 職位ごとの日額 × 日数。宿泊を伴う出張の日数を数えるときは、半日や移動日の扱いを呼び出し側で決めて日数に反映する。 */
export function perDiem(table: Readonly<Record<string, number>>, rank: string, days: number): number {
  if (!Object.hasOwn(table, rank)) fail(`日当の表にない職位です: ${rank}`);
  const rate = table[rank]!;
  nonNeg(rate, `${rank} の日額`);
  if (!Number.isInteger(days) || days < 0) fail('日数は 0 以上の整数で指定してください');
  return rate * days;
}
