/**
 * 契約の自動更新と解約通知の期限の計算。外部ライブラリ不要。日付は YYYY-MM-DD（暦の日付）で扱い、時刻・時差の影響を受けない。
 * 契約期間は「開始日から N か月後の前日まで」。次の更新は期間の翌日から。月の加算は月末に丸める（1/31 の 1 か月後は 2/28 または 2/29）が、
 * 更新ごとにずれないよう、常に最初の開始日から数える。解約の通知期限は「契約終了日の noticeDays 日前まで（その日を含む）」。
 */
export class ContractError extends Error {}
const fail = (m: string): never => { throw new ContractError(m); };

const toUtc = (iso: string): number => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return fail(`日付は YYYY-MM-DD で指定してください: ${iso}`);
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (new Date(t).toISOString().slice(0, 10) !== iso) fail(`存在しない日付です: ${iso}`);
  return t;
};
const toIso = (t: number) => new Date(t).toISOString().slice(0, 10);
const DAY = 86_400_000;

/** iso の months か月後（月末に丸める）。 */
export function addMonths(iso: string, months: number): string {
  const t = new Date(toUtc(iso));
  const day = t.getUTCDate();
  const target = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return toIso(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(day, lastDay)));
}

export type Contract = { start: string; termMonths: number; /** 自動更新。false なら最初の期間で終わる。 */ autoRenew: boolean; renewalTermMonths?: number; /** 解約の通知は、契約終了日の何日前までか。 */ noticeDays: number };
export type ContractPeriod = { index: number; start: string; end: string; noticeDeadline: string };

function check(c: Contract) {
  toUtc(c.start);
  const positive = (n: number) => Number.isInteger(n) && n >= 1;
  if (!positive(c.termMonths) || (c.renewalTermMonths !== undefined && !positive(c.renewalTermMonths)) || !Number.isInteger(c.noticeDays) || c.noticeDays < 0) fail('期間は 1 以上、通知日数は 0 以上の整数で指定してください');
}

/** index 番目（0 始まり）の契約期間。 */
export function periodAt(c: Contract, index: number): ContractPeriod {
  check(c);
  const renew = c.renewalTermMonths ?? c.termMonths;
  const offset = (i: number) => (i === 0 ? 0 : c.termMonths + renew * (i - 1));
  const start = addMonths(c.start, offset(index));
  const end = toIso(toUtc(addMonths(c.start, offset(index + 1))) - DAY);
  return { index, start, end, noticeDeadline: toIso(toUtc(end) - c.noticeDays * DAY) };
}

export type RenewalStatus = 'ok' | 'due-soon' | 'notice-passed' | 'expired' | 'not-started';
export type RenewalCheck = ContractPeriod & { status: RenewalStatus; daysUntilDeadline: number; /** 通知期限を過ぎて自動更新される場合の次の期間。 */ renewsInto: ContractPeriod | null };

/** 今日の時点で、いまの契約期間・通知期限までの日数・状態を返す。remindDays 以内なら due-soon。 */
export function checkRenewal(c: Contract, today: string, o: { remindDays?: number } = {}): RenewalCheck {
  check(c);
  const now = toUtc(today);
  if (now < toUtc(c.start)) return { ...periodAt(c, 0), status: 'not-started', daysUntilDeadline: Math.round((toUtc(periodAt(c, 0).noticeDeadline) - now) / DAY), renewsInto: null };
  let period = periodAt(c, 0);
  while (toUtc(period.end) < now) {
    if (!c.autoRenew) return { ...period, status: 'expired', daysUntilDeadline: Math.round((toUtc(period.noticeDeadline) - now) / DAY), renewsInto: null };
    period = periodAt(c, period.index + 1);
  }
  const days = Math.round((toUtc(period.noticeDeadline) - now) / DAY);
  const remind = o.remindDays ?? 30;
  if (days < 0) return { ...period, status: 'notice-passed', daysUntilDeadline: days, renewsInto: c.autoRenew ? periodAt(c, period.index + 1) : null };
  return { ...period, status: days <= remind ? 'due-soon' : 'ok', daysUntilDeadline: days, renewsInto: null };
}
