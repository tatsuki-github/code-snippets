/**
 * 従量課金の料金計算（通信・電気・ガス・クラウド・API 課金）。段階料金・全量料金・課金単位・基本料に含まれる使用量・月額の上限（頭打ち）・プランの比較。
 * - tieredCharge: graduated = 使用量を段階ごとに分けて、それぞれの単価をかける（超過分だけ高くなる）。volume = 到達した段階の単価を使用量の全部にかける
 * - 課金単位 block: 使用量を block の倍数に切り上げてから計算する（通話は 30 秒ごとに 22 円、データは 1MB 単位など）
 * - 単価は「per 単位あたり price 円」の整数の組（0.5 円/単位は price: 1, per: 2、30 秒ごと 22 円は block: 30 と price: 22, per: 30。per を忘れると 1 秒 22 円になる）。段階を足し合わせた分数のまま最後に 1 回だけ端数処理するので、段階ごとに丸めて足すのとは 1 円ずれる
 * - planCharge: 基本料 + 含まれる使用量を超えた分の従量料金。上限（cap）があれば頭打ち。recommendPlan: 過去の使用量でどのプランが最も安いか
 * 金額は円の整数、使用量は整数（秒・MB・kWh など）。税は含めない。
 */
export type Rounding = 'floor' | 'round' | 'ceil';
export type Tier = { /** この段階の上限（含む）。最後の段階は null */ upTo: number | null; price: number; /** 何単位あたりの price か（既定 1） */ per?: number };
export type Plan = { id: string; base: number; /** 基本料に含まれる使用量 */ includedUsage?: number; tiers: readonly Tier[]; mode?: 'graduated' | 'volume'; block?: number; /** 月額の上限（頭打ち） */ cap?: number; rounding?: Rounding };

function checkTiers(tiers: readonly Tier[]): void {
  if (tiers.length === 0) throw new RangeError('tiers must not be empty');
  let prev = 0;
  tiers.forEach((t, i) => {
    const last = i === tiers.length - 1;
    if (last ? t.upTo !== null : t.upTo === null) throw new RangeError(last ? 'the last tier must have upTo: null' : 'only the last tier can have upTo: null');
    if (t.upTo !== null && (!Number.isSafeInteger(t.upTo) || t.upTo <= prev)) throw new RangeError('tier upTo must be increasing positive integers');
    if (!Number.isSafeInteger(t.price) || t.price < 0) throw new RangeError('tier price must be a non-negative integer');
    if (!Number.isSafeInteger(t.per ?? 1) || (t.per ?? 1) < 1) throw new RangeError('tier per must be a positive integer');
    if (t.upTo !== null) prev = t.upTo;
  });
}
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));
function roundFrac(num: bigint, den: bigint, mode: Rounding): number {
  const q = num / den; const r = num % den;
  if (r === 0n || mode === 'floor') return Number(q);
  if (mode === 'ceil') return Number(q + 1n);
  return Number(r * 2n >= den ? q + 1n : q);
}

export type Charge = { charge: number; billedUsage: number; breakdown: { upTo: number | null; qty: number; price: number; per: number }[] };
export function tieredCharge(usage: number, tiers: readonly Tier[], o: { mode?: 'graduated' | 'volume'; block?: number; rounding?: Rounding } = {}): Charge {
  if (!Number.isSafeInteger(usage) || usage < 0) throw new RangeError('usage must be a non-negative integer');
  const block = o.block ?? 1;
  if (!Number.isSafeInteger(block) || block < 1) throw new RangeError('block must be a positive integer');
  checkTiers(tiers);
  const billed = Math.ceil(usage / block) * block;
  const breakdown: Charge['breakdown'] = [];
  let num = 0n; let den = 1n;
  const add = (qty: number, t: Tier) => {
    const per = BigInt(t.per ?? 1);
    num = num * per + BigInt(qty) * BigInt(t.price) * den; // num/den + qty*price/per
    den *= per;
    const g = gcd(num < 0n ? -num : num, den); if (g > 1n) { num /= g; den /= g; }
  };
  if ((o.mode ?? 'graduated') === 'volume') {
    const t = tiers.find((x) => x.upTo === null || billed <= x.upTo)!;
    add(billed, t);
    breakdown.push({ upTo: t.upTo, qty: billed, price: t.price, per: t.per ?? 1 });
  } else {
    let prev = 0;
    for (const t of tiers) {
      const top = t.upTo === null ? billed : Math.min(billed, t.upTo);
      const qty = Math.max(0, top - prev);
      if (qty > 0) { add(qty, t); breakdown.push({ upTo: t.upTo, qty, price: t.price, per: t.per ?? 1 }); }
      if (t.upTo !== null) prev = t.upTo;
    }
  }
  return { charge: roundFrac(num, den, o.rounding ?? 'floor'), billedUsage: billed, breakdown };
}

export type PlanCharge = { base: number; included: number; overUsage: number; overage: number; total: number; capped: boolean };
export function planCharge(usage: number, plan: Plan): PlanCharge {
  if (!Number.isSafeInteger(plan.base) || plan.base < 0) throw new RangeError('plan.base must be a non-negative integer');
  const included = plan.includedUsage ?? 0;
  if (!Number.isSafeInteger(included) || included < 0) throw new RangeError('includedUsage must be a non-negative integer');
  if (plan.cap !== undefined && (!Number.isSafeInteger(plan.cap) || plan.cap < plan.base)) throw new RangeError('cap must be an integer not less than base');
  if (!Number.isSafeInteger(usage) || usage < 0) throw new RangeError('usage must be a non-negative integer');
  const overUsage = Math.max(0, usage - included);
  const overage = overUsage === 0 ? 0 : tieredCharge(overUsage, plan.tiers, { mode: plan.mode, block: plan.block, rounding: plan.rounding }).charge;
  const uncapped = plan.base + overage;
  const capped = plan.cap !== undefined && uncapped > plan.cap;
  return { base: plan.base, included, overUsage, overage, total: capped ? plan.cap! : uncapped, capped };
}

/** 過去の月ごとの使用量でプールのプランを比べる。安い順（同額なら基本料の安いもの、次に id）。 */
export function recommendPlan(monthlyUsage: readonly number[], plans: readonly Plan[]): { id: string; total: number; perMonth: number; months: number }[] {
  if (monthlyUsage.length === 0) throw new RangeError('monthlyUsage must not be empty');
  if (plans.length === 0) throw new RangeError('plans must not be empty');
  return plans
    .map((p) => { const total = monthlyUsage.reduce((s, u) => s + planCharge(u, p).total, 0); return { id: p.id, total, perMonth: Math.floor(total / monthlyUsage.length), months: monthlyUsage.length, base: p.base }; })
    .sort((a, b) => a.total - b.total || a.base - b.base || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map(({ base: _b, ...r }) => r);
}
