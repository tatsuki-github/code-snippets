/**
 * 記帳代行（銀行・カードの明細から仕訳の候補を作り、試算表で貸借を確かめる）。
 * - normalizeText: 明細の摘要の表記ゆれをそろえる（半角カナ・全角英数・大文字小文字・連続の空白・「ｶ)」などの法人格の略記）
 * - suggestJournal: 摘要のルール（含む語・正規表現・金額の条件。優先度の高い順、同じなら具体的な＝長い語を先に）で勘定科目を決める。出金は 借方=費用など / 貸方=預金、入金は 借方=預金 / 貸方=収益など。どのルールにも当たらなければ仮払金・仮受金にして要確認を立てる
 * - trialBalance: 仕訳から勘定科目ごとの借方・貸方の合計と残高（科目の区分ごとの正常残高の側に）。借方と貸方の総額が一致するか
 * - dedupeLines: 期間が重なる明細を取り込むときの重複の除去。残高つきの明細は残高まで同じものだけを重複、残高が無い明細は同じ内容の件数で突き合わせる（同じ日に同じ金額の支払いが 2 件あっても正しい）
 * 金額は円の整数。出金は負、入金は正。日付は 'YYYY-MM-DD'。税の計算（消費税の内訳）は jpTax を使う。
 */
export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
export type Accounts = Record<string, { name: string; type: AccountType }>;
export type Line = { date: string; description: string; /** 出金は負、入金は正 */ amount: number; balance?: number };
export type Rule = { id: string; /** どれか 1 つを含めば当たる（正規化した摘要に対して） */ contains?: readonly string[]; regex?: string; /** 金額の条件（絶対値） */ minAmount?: number; maxAmount?: number; direction?: 'out' | 'in'; account: string; priority?: number };
export type Entry = { date: string; description: string; debit: { account: string; amount: number }; credit: { account: string; amount: number }; ruleId: string | null; /** 仮勘定に入れた（要確認） */ needsReview: boolean };

/** 摘要の正規化: NFKC（半角カナ・全角英数を通常の形に）、大文字を小文字に、空白をまとめる、法人格の略記（ｶ)、(株)、㈱ など）を取り除く。 */
export function normalizeText(s: string): string {
  return s.normalize('NFKC').toLowerCase()
    .replace(/[（(]\s*(株|有|合|社|財|医|学)\s*[）)]/g, '').replace(/[㈱㈲]/g, '').replace(/(^|\s)(株式会社|有限会社|合同会社)(\s|$)/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

const SUSPENSE = { out: 'suspense_payment', in: 'suspense_receipt' } as const;
export function suggestJournal(line: Line, rules: readonly Rule[], o: { bank: string; suspense?: { out: string; in: string } }): Entry {
  if (!Number.isSafeInteger(line.amount) || line.amount === 0) throw new RangeError('amount must be a non-zero integer');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(line.date)) throw new RangeError(`invalid date: ${line.date}`);
  const dir: 'out' | 'in' = line.amount < 0 ? 'out' : 'in';
  const abs = Math.abs(line.amount);
  const text = normalizeText(line.description);
  const hit = rules
    .filter((r) => (!r.direction || r.direction === dir) && (r.minAmount === undefined || abs >= r.minAmount) && (r.maxAmount === undefined || abs <= r.maxAmount)
      && ((r.contains?.some((w) => text.includes(normalizeText(w))) ?? false) || (r.regex !== undefined && new RegExp(r.regex, 'i').test(text))))
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || longest(b) - longest(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0];
  const account = hit?.account ?? (o.suspense ?? SUSPENSE)[dir];
  const base = { date: line.date, description: line.description, ruleId: hit?.id ?? null, needsReview: !hit };
  return dir === 'out'
    ? { ...base, debit: { account, amount: abs }, credit: { account: o.bank, amount: abs } }
    : { ...base, debit: { account: o.bank, amount: abs }, credit: { account, amount: abs } };
}
const longest = (r: Rule) => Math.max(0, ...(r.contains ?? []).map((w) => normalizeText(w).length), r.regex ? r.regex.length : 0);

export type TrialRow = { account: string; name: string; type: AccountType; debit: number; credit: number; balance: number };
/** 借方科目（資産・費用）は 借方 − 貸方、貸方科目（負債・純資産・収益）は 貸方 − 借方 を残高にする。未登録の科目は例外。 */
export function trialBalance(entries: readonly Pick<Entry, 'debit' | 'credit'>[], accounts: Accounts): { rows: TrialRow[]; debitTotal: number; creditTotal: number; balanced: boolean } {
  const sums = new Map<string, { debit: number; credit: number }>();
  const add = (code: string, side: 'debit' | 'credit', n: number) => {
    if (!accounts[code]) throw new RangeError(`unknown account: ${code}`);
    if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('amount must be a non-negative integer');
    const s = sums.get(code) ?? sums.set(code, { debit: 0, credit: 0 }).get(code)!;
    s[side] += n;
  };
  for (const e of entries) {
    if (e.debit.amount !== e.credit.amount) throw new RangeError('entry is not balanced (debit != credit)');
    add(e.debit.account, 'debit', e.debit.amount); add(e.credit.account, 'credit', e.credit.amount);
  }
  const rows = [...sums].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([account, s]): TrialRow => {
    const a = accounts[account]!;
    const debitSide = a.type === 'asset' || a.type === 'expense';
    return { account, name: a.name, type: a.type, debit: s.debit, credit: s.credit, balance: debitSide ? s.debit - s.credit : s.credit - s.debit };
  });
  const debitTotal = rows.reduce((x, r) => x + r.debit, 0); const creditTotal = rows.reduce((x, r) => x + r.credit, 0);
  return { rows, debitTotal, creditTotal, balanced: debitTotal === creditTotal };
}

const keyOf = (l: Line) => `${l.date}\u0000${l.amount}\u0000${normalizeText(l.description)}`;
/**
 * 既に取り込んだ明細 existing と、新しく取り込む明細 incoming から、新規の分だけを返す（入力の順を保つ）。
 * 残高つきの明細: 日付・金額・摘要・残高が同じものを重複とする。残高が無い明細: 同じ内容の件数で突き合わせる
 * （existing に 1 件、incoming に 2 件あれば、新規は 1 件。同じ日に同じ金額の支払いが 2 回あっても、2 回目を落とさない）。
 */
export function dedupeLines(existing: readonly Line[], incoming: readonly Line[]): { fresh: Line[]; duplicates: Line[] } {
  const withBal = new Set(existing.filter((l) => l.balance !== undefined).map((l) => `${keyOf(l)}\u0000${l.balance}`));
  const counts = new Map<string, number>();
  for (const l of existing) if (l.balance === undefined) counts.set(keyOf(l), (counts.get(keyOf(l)) ?? 0) + 1);
  const fresh: Line[] = []; const duplicates: Line[] = [];
  for (const l of incoming) {
    if (l.balance !== undefined) {
      const k = `${keyOf(l)}\u0000${l.balance}`;
      if (withBal.has(k)) duplicates.push(l); else { fresh.push(l); withBal.add(k); }
    } else {
      const k = keyOf(l); const n = counts.get(k) ?? 0;
      if (n > 0) { counts.set(k, n - 1); duplicates.push(l); } else fresh.push(l);
    }
  }
  return { fresh, duplicates };
}
