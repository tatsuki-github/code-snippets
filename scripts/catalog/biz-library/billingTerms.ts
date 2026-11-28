/**
 * 請求の締め日・支払サイトの計算（月末締め翌月末払い・20日締め翌々月10日払いなど）。
 * 日付は 'YYYY-MM-DD' の文字列だけを扱う（タイムゾーンの影響を受けない）。外部ライブラリ不要。
 */
export type CloseDay = number | 'end'; // 1〜31 または 'end'（月末）。31 は月末と同じ扱い
export type HolidayRule = 'none' | 'next' | 'prev'; // 支払日が休日のとき: そのまま / 翌営業日 / 前営業日
export type PaymentTerms = {
  closeDay: CloseDay;
  /** 締め日の何か月後に払うか（翌月払い=1、翌々月払い=2、当月払い=0） */
  monthsLater: number;
  /** 支払日。1〜31 または 'end'。月に無い日（2/30 など）は月末に丸める */
  payDay: CloseDay;
  holiday?: HolidayRule;
};
export class BillingTermsError extends Error {}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad = (n: number) => String(n).padStart(2, '0');
const toStr = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** 実在する日付だけを通す（2026-02-30 や 2026-13-01 は例外） */
export function parseDate(s: string): { y: number; m: number; d: number } {
  const x = DATE_RE.exec(s);
  if (!x) throw new BillingTermsError(`日付は YYYY-MM-DD で指定してください: ${s}`);
  const [y, m, d] = [Number(x[1]), Number(x[2]), Number(x[3])];
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) throw new BillingTermsError(`存在しない日付です: ${s}`);
  return { y, m, d };
}
function checkDay(day: CloseDay, label: string): number {
  if (day === 'end') return 31;
  if (!Number.isInteger(day) || day < 1 || day > 31) throw new BillingTermsError(`${label}は 1〜31 か 'end' で指定してください: ${String(day)}`);
  return day;
}
const addMonths = (y: number, m: number, n: number) => {
  const t = y * 12 + (m - 1) + n;
  return { y: Math.floor(t / 12), m: (t % 12) + 1 };
};
/** その月の「締め日」の実日付（31 日締めの 2 月は 28/29 日） */
const dayIn = (y: number, m: number, day: number) => Math.min(day, daysInMonth(y, m));

export function addDays(date: string, n: number): string {
  const { y, m, d } = parseDate(date);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return toStr(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
export const isWeekend = (date: string) => {
  const { y, m, d } = parseDate(date);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 || w === 6;
};

/** 取引日が属する請求の締め日。20日締めなら 3/20 の取引は 3/20、3/21 の取引は 4/20 */
export function closingDateFor(txDate: string, closeDay: CloseDay): string {
  const { y, m, d } = parseDate(txDate);
  const cd = checkDay(closeDay, '締め日');
  if (d <= dayIn(y, m, cd)) return toStr(y, m, dayIn(y, m, cd));
  const n = addMonths(y, m, 1);
  return toStr(n.y, n.m, dayIn(n.y, n.m, cd));
}

/** 締め日から、その請求に含まれる期間（前回の締め日の翌日〜今回の締め日） */
export function billingPeriod(closing: string, closeDay: CloseDay): { from: string; to: string } {
  const { y, m } = parseDate(closing);
  const cd = checkDay(closeDay, '締め日');
  const p = addMonths(y, m, -1);
  return { from: addDays(toStr(p.y, p.m, dayIn(p.y, p.m, cd)), 1), to: closing };
}

/** 支払期日。休日（土日と isHoliday の祝日・休業日）にあたるなら規則に従って動かす */
export function paymentDueDate(closing: string, terms: Omit<PaymentTerms, 'closeDay'>, isHoliday: (date: string) => boolean = () => false): string {
  if (!Number.isInteger(terms.monthsLater) || terms.monthsLater < 0) throw new BillingTermsError('monthsLater は 0 以上の整数にしてください');
  const pd = checkDay(terms.payDay, '支払日');
  const { y, m } = parseDate(closing);
  const t = addMonths(y, m, terms.monthsLater);
  let due = toStr(t.y, t.m, dayIn(t.y, t.m, pd));
  const rule = terms.holiday ?? 'none';
  if (rule === 'none') return due;
  const step = rule === 'next' ? 1 : -1;
  for (let i = 0; i < 366 && (isWeekend(due) || isHoliday(due)); i++) due = addDays(due, step);
  return due;
}

/** 取引日から、締め日・請求期間・支払期日を一度に出す */
export function scheduleFor(txDate: string, terms: PaymentTerms, isHoliday?: (date: string) => boolean) {
  const closing = closingDateFor(txDate, terms.closeDay);
  return { closing, ...billingPeriod(closing, terms.closeDay), due: paymentDueDate(closing, terms, isHoliday) };
}

/** 「月末締め翌月末払い」「20日締め翌々月10日払い」などの表記を解釈する */
export function parseTermsText(text: string): PaymentTerms {
  const s = text.normalize('NFKC').replace(/\s+/g, '');
  const x = /^(月末|末日|\d{1,2}日)締め?(当月|翌月|翌々月|翌翌月|\d+か月後|\d+ヶ月後)(月末|末日|末|\d{1,2}日)払い?$/.exec(s);
  if (!x) throw new BillingTermsError(`解釈できない支払条件です: ${text}`);
  const day = (v: string): CloseDay => (v === '月末' || v === '末日' || v === '末' ? 'end' : Number(v.replace('日', '')));
  const rel = x[2]!;
  const monthsLater = rel === '当月' ? 0 : rel === '翌月' ? 1 : rel === '翌々月' || rel === '翌翌月' ? 2 : Number(/\d+/.exec(rel)![0]);
  const terms = { closeDay: day(x[1]!), monthsLater, payDay: day(x[3]!) };
  checkDay(terms.closeDay, '締め日');
  checkDay(terms.payDay, '支払日');
  return terms;
}
