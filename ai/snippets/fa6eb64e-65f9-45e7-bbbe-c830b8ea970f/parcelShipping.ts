// 宅配便の運賃計算: 3 辺合計（サイズ）と重量のうち大きい方の区分で、発送先の地域の料金表を引く。
// 料金表・区分は運送会社の最新の表を引数で渡す（改定に備える）。自己完結（外部依存なし）。

export interface ParcelTier {
  /** 区分の名前（例: "60"） */
  name: string;
  /** 3 辺合計の上限（cm） */
  maxSizeCm: number;
  /** 重量の上限（kg） */
  maxWeightKg: number;
}

export interface RateTable {
  /** 小さい区分から大きい順に並べる */
  tiers: readonly ParcelTier[];
  /** 地域 → 区分名 → 運賃（円・税抜） */
  fares: Readonly<Record<string, Readonly<Record<string, number>>>>;
}

export interface Parcel {
  /** 縦・横・高さ（cm） */
  dimsCm: readonly [number, number, number];
  weightKg: number;
}

export interface ShippingOptions {
  /** 容積重量に使う係数（cm³ あたり kg）。航空便などで指定（例: 1/5000）。既定は使わない */
  volumetricFactor?: number;
  /** クール便などの加算（円・税抜） */
  surcharge?: number;
}

export class ShippingError extends Error {}

export interface ShippingQuote {
  tier: string;
  sizeCm: number;
  chargeableWeightKg: number;
  fare: number;
  surcharge: number;
  total: number;
}

export function quoteParcel(
  parcel: Parcel,
  region: string,
  table: RateTable,
  opts: ShippingOptions = {},
): ShippingQuote {
  if (parcel.dimsCm.length !== 3 || parcel.dimsCm.some((d) => !(d > 0)))
    throw new ShippingError("3 辺はすべて正の数にしてください");
  if (!(parcel.weightKg > 0))
    throw new ShippingError("重量は正の数にしてください");
  const fares = table.fares[region];
  if (!fares) throw new ShippingError(`料金表にない地域です: ${region}`);
  const sizeCm = parcel.dimsCm[0] + parcel.dimsCm[1] + parcel.dimsCm[2];
  let weight = parcel.weightKg;
  if (opts.volumetricFactor !== undefined) {
    if (!(opts.volumetricFactor > 0))
      throw new ShippingError("volumetricFactor は正の数");
    weight = Math.max(
      weight,
      parcel.dimsCm[0] *
        parcel.dimsCm[1] *
        parcel.dimsCm[2] *
        opts.volumetricFactor,
    );
  }
  const tier = table.tiers.find(
    (t) => sizeCm <= t.maxSizeCm && weight <= t.maxWeightKg,
  );
  if (!tier)
    throw new ShippingError(
      `取り扱える大きさ・重さを超えています（3 辺合計 ${sizeCm}cm・${weight}kg）`,
    );
  const fare = fares[tier.name];
  if (fare === undefined)
    throw new ShippingError(
      `料金表に ${region} の ${tier.name} 区分がありません`,
    );
  const surcharge = opts.surcharge ?? 0;
  return {
    tier: tier.name,
    sizeCm,
    chargeableWeightKg: weight,
    fare,
    surcharge,
    total: fare + surcharge,
  };
}

/** 複数個口の合計。個口ごとに計算して足す。 */
export function quoteShipment(
  parcels: readonly Parcel[],
  region: string,
  table: RateTable,
  opts: ShippingOptions = {},
): { quotes: ShippingQuote[]; total: number } {
  if (parcels.length === 0) throw new ShippingError("荷物がありません");
  const quotes = parcels.map((p) => quoteParcel(p, region, table, opts));
  return { quotes, total: quotes.reduce((s, q) => s + q.total, 0) };
}
