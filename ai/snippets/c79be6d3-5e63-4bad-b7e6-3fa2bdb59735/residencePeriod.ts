/**
 * 在留期間の管理（外国人材の受け入れ企業・登録支援機関・人材紹介）。在留期限の確認、更新の申請の時期、特例期間、通算の上限。
 * - renewalWindow: 在留期間の更新の申請は、満了日の 3 か月前から満了日まで（3 か月未満の在留期間は、許可された日から）。申請できる最初の日と最後の日を返す
 * - canWork: ある日に就労させてよいか。在留期限の日まではよい。期限までに更新を申請していれば、処分（許可・不許可）が出るか、満了日から 2 か月を過ぎるまでの早いほうまで（特例期間）
 * - totalStay / remainingToCap: 通算の在留期間（年月日の和）と上限（例: 特定技能 1 号は通算 5 年 = 60 か月）までの残り。30 日を 1 か月に繰り上げる近似
 * - expiryAlerts: 期限が近い順に、期限切れ・更新の申請を始める時期・間もなく期限、を分ける
 * 日付は 'YYYY-MM-DD'（日本時間の暦の日付）。在留期間は満了日を含む。制度の細部（上限の数え方、特例期間）は在留資格・年度で変わるため、最終判断は出入国在留管理庁の案内で確認する。
 */
const DAY = 86_400_000;
function dayNum(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const t = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  if (!m || new Date(t).toISOString().slice(0, 10) !== s) throw new RangeError(`invalid date: ${s}`);
  return t / DAY;
}
const dateOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
function addMonths(s: string, n: number): string {
  dayNum(s);
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12); const nm = (total % 12) + 1;
  return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(Math.min(d, new Date(Date.UTC(ny, nm, 0)).getUTCDate())).padStart(2, '0')}`;
}

/** 更新の申請ができる最初の日（満了日の 3 か月前。3 か月未満の期間は、期間の開始日）と、最後の日（満了日）。 */
export function renewalWindow(periodStart: string, validUntil: string): { opensOn: string; closesOn: string } {
  if (dayNum(validUntil) < dayNum(periodStart)) throw new RangeError('validUntil must not be before periodStart');
  const three = addMonths(validUntil, -3);
  return { opensOn: dayNum(three) < dayNum(periodStart) ? periodStart : three, closesOn: validUntil };
}

export type Application = { appliedOn: string; /** 許可・不許可の処分があった日 */ decidedOn?: string | null };
/** 特例期間の最後の日（申請があるとき）。満了日までに申請していなければ null。処分があればその日、無ければ満了日から 2 か月後のうち早いほう。 */
export function specialPeriodEnd(validUntil: string, application: Application | null | undefined): string | null {
  if (!application || dayNum(application.appliedOn) > dayNum(validUntil)) return null;
  const limit = addMonths(validUntil, 2);
  if (application.decidedOn && dayNum(application.decidedOn) < dayNum(limit)) return application.decidedOn;
  return limit;
}

/** その日に就労させてよいか。在留期限の日までは可。期限を過ぎても、特例期間の中（申請中）は可。 */
export function canWork(validUntil: string, on: string, application?: Application | null): { ok: boolean; reason: 'valid' | 'special_period' | 'expired' | 'decided' } {
  if (dayNum(on) <= dayNum(validUntil)) return { ok: true, reason: 'valid' };
  const end = specialPeriodEnd(validUntil, application);
  if (end === null) return { ok: false, reason: 'expired' };
  if (application?.decidedOn && dayNum(on) >= dayNum(application.decidedOn)) return { ok: false, reason: 'decided' };
  return dayNum(on) <= dayNum(end) ? { ok: true, reason: 'special_period' } : { ok: false, reason: 'expired' };
}

export type Period = { from: string; to: string };
/** 期間（両端を含む）の年月日の和。30 日を 1 か月に繰り上げる。 */
export function totalStay(periods: readonly Period[]): { months: number; days: number } {
  let months = 0; let days = 0;
  for (const p of periods) {
    if (dayNum(p.to) < dayNum(p.from)) throw new RangeError('period must not end before it starts');
    // from から to の翌日までを、暦の月数と残りの日数に分ける
    const endExclusive = dateOf(dayNum(p.to) + 1);
    let m = 0;
    while (dayNum(addMonths(p.from, m + 1)) <= dayNum(endExclusive)) m++;
    months += m; days += dayNum(endExclusive) - dayNum(addMonths(p.from, m));
  }
  months += Math.floor(days / 30); days %= 30;
  return { months, days };
}
/** 上限（月数）までの残り（0 以上）。通算の重なる期間は呼び出し側で除く。 */
export function remainingToCap(periods: readonly Period[], capMonths: number): { usedMonths: number; usedDays: number; remainingMonths: number; remainingDays: number; exceeded: boolean } {
  if (!Number.isInteger(capMonths) || capMonths < 1) throw new RangeError('capMonths must be a positive integer');
  const t = totalStay(periods);
  const used = t.months * 30 + t.days; const cap = capMonths * 30; const rest = Math.max(0, cap - used);
  return { usedMonths: t.months, usedDays: t.days, remainingMonths: Math.floor(rest / 30), remainingDays: rest % 30, exceeded: used > cap };
}

export type AlertKind = 'expired' | 'apply_now' | 'window_soon' | 'ok';
export type Alert = { id: string; kind: AlertKind; validUntil: string; daysLeft: number };
/** 期限が近い順の一覧。expired = 期限を過ぎて特例期間でもない、apply_now = 更新の申請ができる期間に入っている（まだ申請していない）、window_soon = 申請の開始まで warnDays 日以内。 */
export function expiryAlerts(people: readonly { id: string; periodStart: string; validUntil: string; application?: Application | null }[], today: string, warnDays = 30): Alert[] {
  const t = dayNum(today);
  return people.map((p) => {
    const w = renewalWindow(p.periodStart, p.validUntil);
    const left = dayNum(p.validUntil) - t;
    const working = canWork(p.validUntil, today, p.application);
    let kind: AlertKind = 'ok';
    if (!working.ok) kind = 'expired';
    else if (!p.application && t >= dayNum(w.opensOn)) kind = 'apply_now';
    else if (!p.application && dayNum(w.opensOn) - t <= warnDays) kind = 'window_soon';
    return { id: p.id, kind, validUntil: p.validUntil, daysLeft: left };
  }).filter((a) => a.kind !== 'ok').sort((a, b) => a.daysLeft - b.daysLeft || (a.id < b.id ? -1 : 1));
}
