/**
 * 回数券・チケットの残数管理（ジム・サロン・教室・施設の利用券）。購入ごとに有効期限があり、使うときは期限が近いものから消化する。
 * 残数、まもなく失効する分、使用の取り消し（返却）、欠席した日の振替の期限を扱う。日付は 'YYYY-MM-DD'。外部ライブラリ不要。
 */
export type Lot = { id: string; count: number; expiresOn: string; used: number };
export class TicketError extends Error {}

const add = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const check = (d: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) !== d) throw new TicketError(`日付は実在する YYYY-MM-DD にしてください: ${d}`);
  return d;
};

export class TicketBook {
  private readonly lots: Lot[] = [];
  private readonly usage: { lotId: string; date: string; n: number; ref?: string }[] = [];
  /** 購入（追加）。expiresOn の当日まで使える */
  add(id: string, count: number, expiresOn: string): void {
    if (!Number.isInteger(count) || count < 1) throw new TicketError('枚数は 1 以上の整数にしてください');
    if (this.lots.some((l) => l.id === id)) throw new TicketError(`購入 ID が重複しています: ${id}`);
    this.lots.push({ id, count, expiresOn: check(expiresOn), used: 0 });
  }
  private valid(date: string) {
    return this.lots.filter((l) => l.expiresOn >= date && l.count - l.used > 0).sort((a, b) => a.expiresOn.localeCompare(b.expiresOn) || a.id.localeCompare(b.id));
  }
  /** date 時点で使える残数 */
  balance(date: string): number {
    return this.valid(check(date)).reduce((s, l) => s + (l.count - l.used), 0);
  }
  /** 使用。期限が近い購入分から消化する。残数が足りなければ何も消費せず例外 */
  use(n: number, date: string, ref?: string): { lotId: string; n: number }[] {
    if (!Number.isInteger(n) || n < 1) throw new TicketError('使用枚数は 1 以上の整数にしてください');
    if (this.balance(date) < n) throw new TicketError(`残数が足りません（残り ${this.balance(date)} 枚）`);
    const taken: { lotId: string; n: number }[] = [];
    let need = n;
    for (const l of this.valid(date)) {
      if (need === 0) break;
      const k = Math.min(need, l.count - l.used);
      l.used += k;
      need -= k;
      taken.push({ lotId: l.id, n: k });
      this.usage.push({ lotId: l.id, date, n: k, ref });
    }
    return taken;
  }
  /** 使用の取り消し（ref で指定）。期限が過ぎていても枚数は戻す（期限の延長は呼び出し側で add する） */
  refund(ref: string): number {
    let back = 0;
    for (let i = this.usage.length - 1; i >= 0; i--) {
      const u = this.usage[i]!;
      if (u.ref !== ref) continue;
      this.lots.find((l) => l.id === u.lotId)!.used -= u.n;
      back += u.n;
      this.usage.splice(i, 1);
    }
    if (!back) throw new TicketError(`その使用記録はありません: ${ref}`);
    return back;
  }
  /** days 日以内に失効する残数（案内メールの対象）。購入ごと */
  expiringSoon(date: string, days: number): { lotId: string; remaining: number; expiresOn: string }[] {
    const limit = add(check(date), days);
    return this.valid(date).filter((l) => l.expiresOn <= limit).map((l) => ({ lotId: l.id, remaining: l.count - l.used, expiresOn: l.expiresOn }));
  }
}

/** 欠席の振替: 欠席日から windowDays 日以内に振替を受け付ける。月あたりの上限も判定できる */
export function rescheduleAllowed(missedDate: string, requestDate: string, o: { windowDays: number; usedThisMonth?: number; maxPerMonth?: number }): { ok: boolean; deadline: string; reason?: 'window_passed' | 'monthly_limit' } {
  const deadline = add(check(missedDate), o.windowDays);
  if (check(requestDate) > deadline) return { ok: false, deadline, reason: 'window_passed' };
  if (o.maxPerMonth !== undefined && (o.usedThisMonth ?? 0) >= o.maxPerMonth) return { ok: false, deadline, reason: 'monthly_limit' };
  return { ok: true, deadline };
}
