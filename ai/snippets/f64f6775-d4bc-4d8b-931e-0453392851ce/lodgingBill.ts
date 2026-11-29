// 宿泊料金の計算: 1 人あたりの宿泊料（大人・子ども区分の掛け率）にサービス料、消費税（宿泊料 + サービス料に課税）、
// 入湯税・宿泊税（消費税の対象外・自治体の定額）を加えた請求額を出す。自己完結（外部依存なし）。税率・税額は引数で渡す。

export interface GuestGroup {
  /** 区分の名前（"大人" "小学生" "幼児" など） */
  label: string;
  count: number;
  /** 大人料金に対する掛け率（大人 1、小学生 0.7、幼児 0 など） */
  rateFactor: number;
  /** 入湯税の対象か（12 歳未満は非課税とする自治体が多い） */
  hotSpringTaxable: boolean;
}

export interface LodgingInput {
  /** 大人 1 人 1 泊の宿泊料（円・税抜・サービス料抜き） */
  adultRatePerNight: number;
  nights: number;
  groups: readonly GuestGroup[];
  /** サービス料率（0.1 = 10%。なければ 0） */
  serviceChargeRate?: number;
  /** 消費税率（既定 0.1） */
  consumptionTaxRate?: number;
  /** 入湯税（1 人 1 泊・円。既定 0） */
  hotSpringTaxPerNight?: number;
  /** 宿泊税: 1 人 1 泊の宿泊料の区分で決まる額の表。upTo 以下の区分の額。なければ 0 */
  lodgingTaxTable?: readonly { upTo: number; amount: number }[];
}

export interface LodgingBill {
  roomCharge: number;
  serviceCharge: number;
  consumptionTax: number;
  hotSpringTax: number;
  lodgingTax: number;
  total: number;
}

export class LodgingError extends Error {}

export function lodgingBill(input: LodgingInput): LodgingBill {
  const { adultRatePerNight: rate, nights, groups } = input;
  if (!(rate >= 0) || !Number.isInteger(nights) || nights < 1)
    throw new LodgingError("宿泊料は 0 以上、泊数は 1 以上の整数");
  if (groups.length === 0) throw new LodgingError("宿泊者がいません");
  const taxRate = input.consumptionTaxRate ?? 0.1;
  const svc = input.serviceChargeRate ?? 0;
  if (!(taxRate >= 0 && taxRate < 1) || !(svc >= 0 && svc < 1))
    throw new LodgingError("税率・サービス料率が不正です");
  let room = 0;
  let hotSpringHeads = 0;
  let lodgingTax = 0;
  for (const g of groups) {
    if (!Number.isInteger(g.count) || g.count < 0 || !(g.rateFactor >= 0))
      throw new LodgingError(`人数・掛け率が不正です: ${g.label}`);
    const perPerson = Math.floor(rate * g.rateFactor);
    room += perPerson * g.count * nights;
    if (g.hotSpringTaxable) hotSpringHeads += g.count;
    if (input.lodgingTaxTable && g.count > 0 && perPerson > 0) {
      const row = input.lodgingTaxTable.find((r) => perPerson <= r.upTo);
      if (!row)
        throw new LodgingError(
          "宿泊税の表に該当する区分がありません（最後の upTo は Infinity にする）",
        );
      lodgingTax += row.amount * g.count * nights;
    }
  }
  const serviceCharge = Math.floor(room * svc);
  const consumptionTax = Math.floor((room + serviceCharge) * taxRate);
  const hotSpringTax =
    hotSpringHeads * nights * (input.hotSpringTaxPerNight ?? 0);
  return {
    roomCharge: room,
    serviceCharge,
    consumptionTax,
    hotSpringTax,
    lodgingTax,
    total: room + serviceCharge + consumptionTax + hotSpringTax + lodgingTax,
  };
}
