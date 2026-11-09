/**
 * ポイントの付与・利用・失効・返品の戻し（ポイントサービス・会員プログラム）。付与ごと（ロット）に有効期限を持つ。
 * - expiryOf: 付与日から n か月後（月末にそろえる）。toMonthEnd なら、その月の末日までを有効とする（「付与から 12 か月後の月末まで有効」）
 * - spend: 有効期限の近いロットから先に使う（同じ期限なら付与の早い順、ロット ID 順）。足りなければ使わず shortfall を返す
 * - balance / expiringSoon / dueToExpire: 残高、近く失効する額（日付ごと）、いま失効させるロット
 * - reverse: 返品で使ったポイントを戻す。元のロットがまだ有効なら元のロットへ、失効済みなら新しい有効期限で戻す（または戻さない）
 * 有効期限の日までは使える（期限日の翌日に失効）。日付は 'YYYY-MM-DD'（日本時間の暦の日付）。ポイントは整数。純粋関数で、ロットの配列を受け取り新しい配列を返す。
 */
export type Lot = { id: string; grantedOn: string; expiresOn: string; /** 付与したポイント */ points: number; /** 残り */ remaining: number };
export type Allocation = { lotId: string; points: number };
export type ExpiryRule = { months: number; toMonthEnd?: boolean };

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
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}
const monthEnd = (s: string) => { const [y, m] = s.split('-').map(Number) as [number, number]; return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`; };

export function expiryOf(grantedOn: string, rule: ExpiryRule): string {
  if (!Number.isInteger(rule.months) || rule.months < 1) throw new RangeError('months must be a positive integer');
  const d = addMonths(grantedOn, rule.months);
  return rule.toMonthEnd ? monthEnd(d) : d;
}

function checkLots(lots: readonly Lot[]): void {
  const ids = new Set<string>();
  for (const l of lots) {
    if (ids.has(l.id)) throw new RangeError(`duplicate lot id: ${l.id}`);
    ids.add(l.id);
    dayNum(l.grantedOn); dayNum(l.expiresOn);
    if (!Number.isSafeInteger(l.points) || l.points < 0 || !Number.isSafeInteger(l.remaining) || l.remaining < 0 || l.remaining > l.points) throw new RangeError(`invalid points: ${l.id}`);
  }
}
const valid = (l: Lot, on: string) => l.remaining > 0 && l.grantedOn <= on && on <= l.expiresOn;
const byUse = (a: Lot, b: Lot) => (a.expiresOn < b.expiresOn ? -1 : a.expiresOn > b.expiresOn ? 1 : a.grantedOn < b.grantedOn ? -1 : a.grantedOn > b.grantedOn ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export const balance = (lots: readonly Lot[], on: string): number => { checkLots(lots); dayNum(on); return lots.filter((l) => valid(l, on)).reduce((s, l) => s + l.remaining, 0); };

export function spend(lots: readonly Lot[], amount: number, on: string): { ok: true; lots: Lot[]; allocations: Allocation[] } | { ok: false; shortfall: number; available: number } {
  checkLots(lots); dayNum(on);
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new RangeError('amount must be a positive integer');
  const usable = lots.filter((l) => valid(l, on)).sort(byUse);
  const available = usable.reduce((s, l) => s + l.remaining, 0);
  if (available < amount) return { ok: false, shortfall: amount - available, available };
  let left = amount; const allocations: Allocation[] = [];
  const used = new Map<string, number>();
  for (const l of usable) { if (left === 0) break; const take = Math.min(l.remaining, left); allocations.push({ lotId: l.id, points: take }); used.set(l.id, take); left -= take; }
  return { ok: true, lots: lots.map((l) => (used.has(l.id) ? { ...l, remaining: l.remaining - used.get(l.id)! } : { ...l })), allocations };
}

/** 失効させるロット（期限の翌日以降で、残りがあるもの）。 */
export const dueToExpire = (lots: readonly Lot[], on: string): { lotId: string; points: number; expiresOn: string }[] => {
  checkLots(lots); dayNum(on);
  return lots.filter((l) => l.remaining > 0 && l.expiresOn < on).sort(byUse).map((l) => ({ lotId: l.id, points: l.remaining, expiresOn: l.expiresOn }));
};
/** 失効の処理後のロット（残りを 0 にする）。 */
export const expireLots = (lots: readonly Lot[], on: string): Lot[] => { const due = new Set(dueToExpire(lots, on).map((d) => d.lotId)); return lots.map((l) => (due.has(l.id) ? { ...l, remaining: 0 } : { ...l })); };

/** on から days 日以内（on を含む）に失効するポイントを、失効日ごとに。 */
export function expiringSoon(lots: readonly Lot[], on: string, days: number): { expiresOn: string; points: number }[] {
  checkLots(lots);
  if (!Number.isInteger(days) || days < 0) throw new RangeError('days must be a non-negative integer');
  const limit = dateOf(dayNum(on) + days);
  const by = new Map<string, number>();
  for (const l of lots) if (valid(l, on) && l.expiresOn <= limit) by.set(l.expiresOn, (by.get(l.expiresOn) ?? 0) + l.remaining);
  return [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([expiresOn, points]) => ({ expiresOn, points }));
}

/**
 * 返品などで使ったポイントを戻す。元のロットがまだ有効なら元のロットの残りに戻し、失効済みなら
 * expired = 'renew' で新しいロット（newLotId、有効期限 = 戻す日から rule）を作る。'forfeit' なら戻さない（forfeited に返す）。
 */
export function reverse(lots: readonly Lot[], allocations: readonly Allocation[], on: string, o: { expired: 'renew' | 'forfeit'; rule?: ExpiryRule; newLotId?: string }): { lots: Lot[]; restored: number; renewed: number; forfeited: number } {
  checkLots(lots); dayNum(on);
  const byId = new Map(lots.map((l) => [l.id, l]));
  const next = lots.map((l) => ({ ...l }));
  let restored = 0; let forfeited = 0; let renewPoints = 0;
  for (const a of allocations) {
    const l = byId.get(a.lotId);
    if (!l) throw new RangeError(`unknown lot: ${a.lotId}`);
    if (!Number.isSafeInteger(a.points) || a.points <= 0) throw new RangeError('allocation points must be a positive integer');
    const idx = next.findIndex((x) => x.id === a.lotId)!;
    if (next[idx]!.remaining + a.points > l.points) throw new RangeError(`cannot restore more than granted: ${a.lotId}`);
    if (on <= l.expiresOn) { next[idx]!.remaining += a.points; restored += a.points; }
    else if (o.expired === 'forfeit') forfeited += a.points;
    else renewPoints += a.points;
  }
  if (renewPoints > 0) {
    if (!o.rule || !o.newLotId) throw new RangeError('rule and newLotId are required to renew expired points');
    if (byId.has(o.newLotId)) throw new RangeError(`duplicate lot id: ${o.newLotId}`);
    next.push({ id: o.newLotId, grantedOn: on, expiresOn: expiryOf(on, o.rule), points: renewPoints, remaining: renewPoints });
  }
  return { lots: next, restored, renewed: renewPoints, forfeited };
}
