// 電子取引データの検索（電子帳簿保存法の検索要件）: 取引年月日・取引金額・取引先で検索し、
// 日付と金額は範囲指定、2 項目以上の組み合わせに対応する。自己完結（外部依存なし）。

export interface LedgerRecord {
  id: string;
  /** 取引年月日（YYYY-MM-DD） */
  date: string;
  /** 取引金額（円・整数） */
  amount: number;
  /** 取引先名 */
  counterparty: string;
}

export interface LedgerQuery {
  dateFrom?: string;
  dateTo?: string;
  amountMin?: number;
  amountMax?: number;
  /** 取引先名（全角半角・大文字小文字・空白の違いを吸収した部分一致） */
  counterparty?: string;
}

export class LedgerSearchError extends Error {}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function checkDate(s: string, label: string): void {
  if (!DATE.test(s))
    throw new LedgerSearchError(
      `${label} は YYYY-MM-DD で指定してください: ${s}`,
    );
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s)
    throw new LedgerSearchError(`${label} が実在しない日付です: ${s}`);
}

/** 全角英数→半角、小文字化、空白除去（取引先名の表記ゆれを吸収） */
export function normalizeName(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s　]+/g, "")
    .replace(/(株式会社|\(株\)|㈱|有限会社|\(有\))/g, "");
}

/** 指定された検索項目の数（日付範囲・金額範囲・取引先を 1 項目ずつ数える） */
export function countConditions(q: LedgerQuery): number {
  let n = 0;
  if (q.dateFrom !== undefined || q.dateTo !== undefined) n++;
  if (q.amountMin !== undefined || q.amountMax !== undefined) n++;
  if (q.counterparty !== undefined && q.counterparty.trim() !== "") n++;
  return n;
}

/** 検索条件を検証する。minConditions（既定 1）に満たない場合も拒否する。 */
export function validateQuery(q: LedgerQuery, minConditions = 1): void {
  if (q.dateFrom !== undefined) checkDate(q.dateFrom, "dateFrom");
  if (q.dateTo !== undefined) checkDate(q.dateTo, "dateTo");
  if (
    q.dateFrom !== undefined &&
    q.dateTo !== undefined &&
    q.dateFrom > q.dateTo
  )
    throw new LedgerSearchError("dateFrom が dateTo より後です");
  for (const [k, v] of [
    ["amountMin", q.amountMin],
    ["amountMax", q.amountMax],
  ] as const) {
    if (v !== undefined && !Number.isFinite(v))
      throw new LedgerSearchError(`${k} が数値ではありません`);
  }
  if (
    q.amountMin !== undefined &&
    q.amountMax !== undefined &&
    q.amountMin > q.amountMax
  )
    throw new LedgerSearchError("amountMin が amountMax より大きいです");
  if (countConditions(q) < minConditions)
    throw new LedgerSearchError(`検索項目が ${minConditions} 個以上必要です`);
}

/** 条件にすべて合う記録を、日付・金額・id の順で返す。 */
export function searchLedger(
  records: readonly LedgerRecord[],
  q: LedgerQuery,
  minConditions = 1,
): LedgerRecord[] {
  validateQuery(q, minConditions);
  const name =
    q.counterparty !== undefined ? normalizeName(q.counterparty) : "";
  return records
    .filter((r) => {
      if (q.dateFrom !== undefined && r.date < q.dateFrom) return false;
      if (q.dateTo !== undefined && r.date > q.dateTo) return false;
      if (q.amountMin !== undefined && r.amount < q.amountMin) return false;
      if (q.amountMax !== undefined && r.amount > q.amountMax) return false;
      if (name !== "" && !normalizeName(r.counterparty).includes(name))
        return false;
      return true;
    })
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.amount - b.amount ||
        a.id.localeCompare(b.id),
    );
}
