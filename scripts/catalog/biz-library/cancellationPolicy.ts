/**
 * 予約のキャンセル料と返金額（宿泊・イベント・レッスン・レンタル）と、定員つきのキャンセル待ち（繰り上げ）。
 * 日付は 'YYYY-MM-DD'（日数は暦日で数える）。金額は円の整数。外部ライブラリ不要。
 */
export type FeeTier = { fromDaysBefore: number; rate: number }; // 利用日の fromDaysBefore 日前以内（以上）に適用する率
export class PolicyError extends Error {}

const parse = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new PolicyError(`日付は YYYY-MM-DD で指定してください: ${s}`);
  const t = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!);
  if (new Date(t).toISOString().slice(0, 10) !== s) throw new PolicyError(`存在しない日付です: ${s}`);
  return t;
};
export const daysBetween = (from: string, to: string) => Math.round((parse(to) - parse(from)) / 86_400_000);

/**
 * tiers の例: [{fromDaysBefore: 7, rate: 0}, {fromDaysBefore: 3, rate: 0.3}, {fromDaysBefore: 1, rate: 0.5}, {fromDaysBefore: 0, rate: 1}]
 * （7 日前まで無料、3〜6 日前 30%、1〜2 日前 50%、当日と無連絡不参加 100%）。どの段にも当たらない（利用日を過ぎた）場合は最も重い率。
 */
export function cancellationFee(amount: number, useDate: string, cancelDate: string, tiers: FeeTier[]) {
  if (!Number.isInteger(amount) || amount < 0) throw new PolicyError('金額は 0 以上の整数にしてください');
  if (!tiers.length || tiers.some((t) => !(t.rate >= 0 && t.rate <= 1) || !Number.isInteger(t.fromDaysBefore))) throw new PolicyError('段階の定義が不正です（率は 0〜1、日数は整数）');
  const daysBefore = daysBetween(cancelDate, useDate);
  const sorted = [...tiers].sort((a, b) => b.fromDaysBefore - a.fromDaysBefore);
  const tier = sorted.find((t) => daysBefore >= t.fromDaysBefore);
  const rate = tier ? tier.rate : Math.max(...tiers.map((t) => t.rate));
  const fee = Math.floor(amount * rate);
  return { daysBefore, rate, fee, refund: amount - fee };
}

export type WaitlistEvent = { type: 'confirmed' | 'waitlisted' | 'promoted' | 'offer_expired'; id: string };
/** 定員つきの参加者管理。満員ならキャンセル待ちに入り、キャンセルが出たら先頭から繰り上げる（承諾の期限つきにもできる） */
export class Waitlist {
  readonly confirmed = new Set<string>();
  private queue: string[] = [];
  private offers = new Map<string, number>(); // 繰り上げ済みで承諾待ちの id → 期限
  constructor(readonly capacity: number, private readonly offerMs = 0) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new PolicyError('定員は 1 以上の整数にしてください');
  }
  private slotsTaken() { return this.confirmed.size + this.offers.size; }
  join(id: string, now = 0): WaitlistEvent {
    if (this.confirmed.has(id) || this.offers.has(id) || this.queue.includes(id)) throw new PolicyError(`すでに登録されています: ${id}`);
    if (this.slotsTaken() < this.capacity && !this.queue.length) {
      this.confirmed.add(id);
      return { type: 'confirmed', id };
    }
    this.queue.push(id);
    return { type: 'waitlisted', id };
  }
  position(id: string): number | null {
    const i = this.queue.indexOf(id);
    return i < 0 ? null : i + 1;
  }
  /** 確定者・承諾待ち・待ちのどれのキャンセルでも受け付け、空いた枠を待ちの先頭へ回す */
  cancel(id: string, now = 0): WaitlistEvent[] {
    const wasQueued = this.queue.indexOf(id);
    if (wasQueued >= 0) this.queue.splice(wasQueued, 1);
    else if (!this.confirmed.delete(id) && !this.offers.delete(id)) throw new PolicyError(`登録がありません: ${id}`);
    return this.fill(now);
  }
  /** 繰り上げ後、承諾（確定）する */
  accept(id: string): void {
    if (!this.offers.delete(id)) throw new PolicyError(`承諾待ちではありません: ${id}`);
    this.confirmed.add(id);
  }
  /** 承諾の期限が切れた人を外し、次の人へ繰り上げる */
  expire(now: number): WaitlistEvent[] {
    const out: WaitlistEvent[] = [];
    for (const [id, until] of [...this.offers]) if (until <= now) { this.offers.delete(id); out.push({ type: 'offer_expired', id }); }
    return [...out, ...this.fill(now)];
  }
  private fill(now: number): WaitlistEvent[] {
    const out: WaitlistEvent[] = [];
    while (this.slotsTaken() < this.capacity && this.queue.length) {
      const id = this.queue.shift()!;
      if (this.offerMs > 0) this.offers.set(id, now + this.offerMs);
      else this.confirmed.add(id);
      out.push({ type: 'promoted', id });
    }
    return out;
  }
}
