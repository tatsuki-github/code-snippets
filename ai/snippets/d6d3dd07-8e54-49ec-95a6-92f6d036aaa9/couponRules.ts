/**
 * クーポンの利用条件・割引額・併用の判定（商業施設・小売・飲食のアプリ）。
 * - evaluateCoupon: 条件をすべて調べ、使えない理由を全部返す（最初の 1 つで止めない）。使えるなら割引額も返す
 *     条件: 有効期間（開始以上・終了未満）・曜日と時間帯（日本時間。日をまたぐ時間帯は始まりの日の枠）・対象の店舗・対象会員（セグメント）・初回購入のみ・買い上げ金額の下限（カート全体）・
 *     対象カテゴリの商品があること・1 人あたりの回数と 1 日の回数・全体の枚数の上限
 * - 割引額: 割合（対象商品の小計 × 割合、端数切り捨て、上限額あり）または定額（対象商品の小計を超えない）。金額は円（税込）の整数
 * - bestCombination: 使えるクーポンの中から、併用のルール（同じ排他グループは 1 枚だけ・単独専用のクーポンは他と併用しない）のもとで割引の合計が最大になる組み合わせを選ぶ。
 *     合計はカートの小計を超えない。候補が多いときは割引の大きい 12 枚から選ぶ（総当たり）
 */
export type Item = { sku: string; category: string; /** 単価（円・税込）。 */ price: number; qty: number };
export type TimeWindow = { /** 0=日〜6=土（日本時間）。 */ days: number[]; from: string; to: string };
export type Coupon = {
  id: string; kind: 'percent' | 'fixed'; value: number; maxDiscount?: number; minSpend?: number;
  validFrom?: number; /** この時刻より前（未満）まで有効。 */ validUntil?: number; windows?: TimeWindow[]; stores?: string[]; categories?: string[]; segments?: string[];
  firstPurchaseOnly?: boolean; perUserLimit?: number; perUserPerDayLimit?: number; totalQuota?: number; exclusiveGroup?: string; exclusive?: boolean;
};
export type Usage = { userTotal: number; userToday: number; totalUsed: number };
/** usage はクーポンごとに違う(回数・枚数はクーポン単位)ので、1 つの値か、クーポン ID から取る関数で渡す。複数のクーポンを扱う bestCombination では関数を渡す。 */
export type Context = { now: number; store: string; items: Item[]; user: { segments: string[]; purchases: number }; usage: Usage | ((couponId: string) => Usage) };
export type Reason = 'not_started' | 'expired' | 'outside_hours' | 'wrong_store' | 'segment_mismatch' | 'not_first_purchase' | 'below_min_spend' | 'no_eligible_items' | 'user_limit' | 'user_daily_limit' | 'quota_exhausted';
export type Evaluation = { eligible: boolean; reasons: Reason[]; discount: number };

const hm = (s: string): number => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s); if (!m) throw new RangeError(`invalid time: ${s}`); return Number(m[1]) * 60 + Number(m[2]); };
const jst = (ms: number) => new Date(ms + 9 * 3600_000);
function checkCoupon(c: Coupon) {
  if (!Number.isFinite(c.value) || c.value <= 0) throw new RangeError(`${c.id}: value must be positive`);
  if (c.kind === 'percent' && c.value > 100) throw new RangeError(`${c.id}: percent must be <= 100`);
  if (c.kind === 'fixed' && !Number.isInteger(c.value)) throw new RangeError(`${c.id}: fixed value must be an integer`);
  for (const w of c.windows ?? []) { hm(w.from); hm(w.to); if (w.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) throw new RangeError(`${c.id}: invalid days`); }
}
function checkItems(items: readonly Item[]) { for (const i of items) if (!Number.isInteger(i.price) || i.price < 0 || !Number.isInteger(i.qty) || i.qty < 1) throw new RangeError(`invalid item: ${i.sku}`); }
const sub = (items: readonly Item[]) => items.reduce((s, i) => s + i.price * i.qty, 0);

export function evaluateCoupon(c: Coupon, ctx: Context): Evaluation {
  checkCoupon(c); checkItems(ctx.items);
  const r: Reason[] = [];
  if (c.validFrom !== undefined && ctx.now < c.validFrom) r.push('not_started');
  if (c.validUntil !== undefined && ctx.now >= c.validUntil) r.push('expired');
  if (c.windows?.length) {
    const t = jst(ctx.now); const day = t.getUTCDay(); const min = t.getUTCHours() * 60 + t.getUTCMinutes();
    // 日をまたぐ時間帯(22:00〜02:00)は、始まりの日の枠として扱う: 金曜の枠なら 金曜 22:00〜土曜 02:00
    const ok = c.windows.some((w) => { const f = hm(w.from), e = hm(w.to); return f <= e ? w.days.includes(day) && min >= f && min < e : (w.days.includes(day) && min >= f) || (w.days.includes((day + 6) % 7) && min < e); });
    if (!ok) r.push('outside_hours');
  }
  if (c.stores?.length && !c.stores.includes(ctx.store)) r.push('wrong_store');
  if (c.segments?.length && !c.segments.some((s) => ctx.user.segments.includes(s))) r.push('segment_mismatch');
  if (c.firstPurchaseOnly && ctx.user.purchases > 0) r.push('not_first_purchase');
  const total = sub(ctx.items);
  if (c.minSpend !== undefined && total < c.minSpend) r.push('below_min_spend');
  const eligibleItems = c.categories?.length ? ctx.items.filter((i) => c.categories!.includes(i.category)) : ctx.items;
  const base = sub(eligibleItems);
  if (eligibleItems.length === 0 || base === 0) r.push('no_eligible_items');
  const usage = typeof ctx.usage === 'function' ? ctx.usage(c.id) : ctx.usage;
  if (c.perUserLimit !== undefined && usage.userTotal >= c.perUserLimit) r.push('user_limit');
  if (c.perUserPerDayLimit !== undefined && usage.userToday >= c.perUserPerDayLimit) r.push('user_daily_limit');
  if (c.totalQuota !== undefined && usage.totalUsed >= c.totalQuota) r.push('quota_exhausted');
  if (r.length) return { eligible: false, reasons: r, discount: 0 };
  const raw = c.kind === 'percent' ? Math.floor((base * c.value) / 100) : Math.min(c.value, base);
  return { eligible: true, reasons: [], discount: Math.min(raw, c.maxDiscount ?? Infinity, base) };
}

export function bestCombination(coupons: readonly Coupon[], ctx: Context): { picked: string[]; discount: number; evaluations: Record<string, Evaluation> } {
  const ids = new Set<string>(); for (const c of coupons) { if (ids.has(c.id)) throw new RangeError(`duplicate coupon id: ${c.id}`); ids.add(c.id); }
  const evaluations: Record<string, Evaluation> = Object.create(null);
  for (const c of coupons) evaluations[c.id] = evaluateCoupon(c, ctx);
  const cands = coupons.filter((c) => evaluations[c.id]!.eligible).sort((a, b) => evaluations[b.id]!.discount - evaluations[a.id]!.discount || (a.id < b.id ? -1 : 1)).slice(0, 12);
  const cap = sub(ctx.items); let best: { picked: Coupon[]; discount: number } = { picked: [], discount: 0 };
  for (let mask = 1; mask < 1 << cands.length; mask++) {
    const pick = cands.filter((_, i) => mask & (1 << i));
    if (pick.length > 1 && pick.some((c) => c.exclusive)) continue;
    const groups = pick.map((c) => c.exclusiveGroup).filter((g): g is string => !!g);
    if (new Set(groups).size !== groups.length) continue;
    const d = Math.min(cap, pick.reduce((s, c) => s + evaluations[c.id]!.discount, 0));
    if (d > best.discount || (d === best.discount && d > 0 && pick.length < best.picked.length)) best = { picked: pick, discount: d };
  }
  return { picked: best.picked.map((c) => c.id), discount: best.discount, evaluations };
}
