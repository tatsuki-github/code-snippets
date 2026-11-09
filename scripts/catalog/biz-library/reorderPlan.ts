/**
 * 発注点・安全在庫・発注量の計算（定期・不定期の補充。小売・物流・部品調達）。(s, S) 方式:
 * - 在庫ポジション = 手持ち + 発注済みで未入荷 − 欠品中の注文（入荷待ちを数えないと、毎日同じ発注を重ねる）
 * - 発注点 s = 平均需要 × リードタイム + 安全在庫、発注up-to水準 S = 平均需要 × (リードタイム + 発注間隔) + 安全在庫
 * - 安全在庫 = z × √((L + R) × σ² + 平均² × σL²)（z はサービスレベル＝品切れしない確率から、σ は日次需要の標準偏差、σL はリードタイムのばらつき）
 * - 発注量 = S − 在庫ポジション を ロット単位に切り上げ、最小発注数（MOQ）を満たし、最大在庫を超えないよう切り下げる
 * 日次の需要は 0 の日も含めて渡す（売れた日だけだと平均が過大になる）。純粋関数。
 */
export function zForServiceLevel(p: number): number {
  if (!(p > 0 && p < 1)) throw new RangeError('serviceLevel must be between 0 and 1 (exclusive)');
  // Acklam の近似（相対誤差 1e-9 程度）
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) / ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1); }
  if (p > 1 - lo) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) / ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1); }
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q) / (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1);
}

/** 日次需要の平均と標準偏差（不偏。1 日分だけなら 0）。0 の日も含める。 */
export function demandStats(daily: readonly number[]): { mean: number; sd: number; days: number } {
  if (daily.length === 0) throw new RangeError('daily must not be empty');
  for (const x of daily) if (!Number.isFinite(x) || x < 0) throw new RangeError('demand must be a non-negative number');
  const n = daily.length;
  const mean = daily.reduce((s, x) => s + x, 0) / n;
  const sd = n > 1 ? Math.sqrt(daily.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : 0;
  return { mean, sd, days: n };
}

export function safetyStock(o: { sd: number; mean: number; leadDays: number; reviewDays?: number; serviceLevel: number; leadSd?: number }): number {
  const L = o.leadDays + (o.reviewDays ?? 0);
  if (!(o.leadDays >= 0) || !(L > 0)) throw new RangeError('leadDays must be non-negative and lead + review must be positive');
  if (!(o.sd >= 0) || !(o.mean >= 0) || !((o.leadSd ?? 0) >= 0)) throw new RangeError('sd, mean and leadSd must be non-negative');
  return zForServiceLevel(o.serviceLevel) * Math.sqrt(L * o.sd ** 2 + o.mean ** 2 * (o.leadSd ?? 0) ** 2);
}

export type ReplenishInput = {
  onHand: number; onOrder: number; backordered?: number;
  mean: number; sd: number; leadDays: number; reviewDays?: number; serviceLevel: number; leadSd?: number;
  /** 最小発注数。発注するなら少なくともこれだけ */
  moq?: number;
  /** 発注単位（ケース入数など）。発注量はこの倍数 */
  lot?: number;
  /** 最大在庫（手持ち + 発注済み + 今回の発注 がこれを超えない） */
  maxStock?: number;
};
export type Replenishment = {
  position: number; safety: number; reorderPoint: number; orderUpTo: number;
  shouldOrder: boolean; qty: number;
  /** 発注点を割っているのに発注しない/減らした理由 */
  blockedBy?: 'max_stock' | 'rounding';
};

const ceilTo = (x: number, unit: number) => Math.ceil(x / unit - 1e-9) * unit;
const floorTo = (x: number, unit: number) => Math.floor(x / unit + 1e-9) * unit;

export function replenish(i: ReplenishInput): Replenishment {
  for (const [k, x] of Object.entries({ onHand: i.onHand, onOrder: i.onOrder, backordered: i.backordered ?? 0 })) if (!Number.isFinite(x) || x < 0) throw new RangeError(`${k} must be a non-negative number`);
  const lot = i.lot ?? 1;
  const moq = i.moq ?? 0;
  if (!(lot > 0)) throw new RangeError('lot must be positive');
  if (!(moq >= 0)) throw new RangeError('moq must be non-negative');
  if (i.maxStock !== undefined && !(i.maxStock >= 0)) throw new RangeError('maxStock must be non-negative');
  const R = i.reviewDays ?? 0;
  const safety = safetyStock(i);
  const reorderPoint = i.mean * i.leadDays + safety;
  const orderUpTo = i.mean * (i.leadDays + R) + safetyStock({ ...i, reviewDays: R });
  const position = i.onHand + i.onOrder - (i.backordered ?? 0);
  const base = { position, safety, reorderPoint, orderUpTo };
  if (position > reorderPoint) return { ...base, shouldOrder: false, qty: 0 };
  let qty = ceilTo(Math.max(0, orderUpTo - position), lot);
  if (qty > 0 && qty < moq) qty = ceilTo(moq, lot);
  if (qty === 0) return { ...base, shouldOrder: false, qty: 0 };
  if (i.maxStock !== undefined) {
    const room = i.maxStock - (i.onHand + i.onOrder);
    if (qty > room) {
      const capped = floorTo(Math.max(0, room), lot);
      if (capped < moq || capped <= 0) return { ...base, shouldOrder: false, qty: 0, blockedBy: 'max_stock' };
      return { ...base, shouldOrder: true, qty: capped, blockedBy: 'max_stock' };
    }
  }
  return { ...base, shouldOrder: true, qty };
}

/** 経済発注量（EOQ）。年間需要・1 回の発注費用・1 個 1 年の保管費から。 */
export function eoq(annualDemand: number, orderCost: number, holdingCostPerUnitYear: number): number {
  if (!(annualDemand >= 0) || !(orderCost >= 0) || !(holdingCostPerUnitYear > 0)) throw new RangeError('invalid EOQ parameters');
  return Math.sqrt((2 * annualDemand * orderCost) / holdingCostPerUnitYear);
}
