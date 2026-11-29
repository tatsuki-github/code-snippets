/**
 * 不動産の仲介手数料（宅地建物取引業法の報酬額の上限）の計算。外部ライブラリ不要。金額は円の整数。
 * - saleBrokerFee: 売買の上限（税抜）。取引額のうち 200 万円以下の部分 5%、200 万円超 400 万円以下の部分 4%、400 万円超の部分 3%
 *   （速算: 〜200 万円は 5%、〜400 万円は 4% + 2 万円、400 万円超は 3% + 6 万円）。800 万円以下の低廉な空き家等は、現地調査等の費用を含めて 30 万円（税抜）まで
 * - rentalBrokerFee: 賃貸の上限。貸主・借主の合計で賃料 1 か月分（税抜）。居住用は、依頼者の承諾がなければ一方から 0.5 か月分まで
 * 税込の上限は、税抜の上限に消費税を掛けて 1 円未満を切り捨てる。報酬の上限額を示すもので、実際の額は契約で決める。
 */
export class BrokerFeeError extends Error {}
const fail = (m: string): never => { throw new BrokerFeeError(m); };
const pos = (n: number, what: string) => (Number.isSafeInteger(n) && n > 0 ? n : fail(`${what} は 1 以上の整数（円）で指定してください`));
const withTax = (excl: number, taxPercent: number) => {
  if (!Number.isSafeInteger(taxPercent) || taxPercent < 0 || taxPercent > 100) fail('消費税率は 0〜100 の整数（%）で指定してください');
  return Math.floor((excl * (100 + taxPercent)) / 100);
};

export type SaleFeeOptions = { taxPercent?: number; /** 800 万円以下の宅地建物（低廉な空き家等）の特例を使う。 */ lowCostHome?: boolean };

export function saleBrokerFee(price: number, o: SaleFeeOptions = {}) {
  pos(price, '取引額');
  const normal = price <= 2_000_000 ? Math.floor(price * 0.05) : price <= 4_000_000 ? Math.floor(price * 0.04) + 20_000 : Math.floor(price * 0.03) + 60_000;
  const special = o.lowCostHome === true;
  if (special && price > 8_000_000) fail('低廉な空き家等の特例は、取引額が 800 万円以下のときだけ使えます');
  const excl = special ? Math.max(normal, 300_000) : normal;
  const taxPercent = o.taxPercent ?? 10;
  return { excludingTax: excl, includingTax: withTax(excl, taxPercent) };
}

export type RentalFeeOptions = { taxPercent?: number; /** 居住用の建物。既定 true。 */ residential?: boolean; /** 依頼者（居住用の貸主・借主）の承諾を得て、一方から 1 か月分まで受け取る。 */ consentToFull?: boolean };

export function rentalBrokerFee(monthlyRent: number, o: RentalFeeOptions = {}) {
  pos(monthlyRent, '賃料（月額）');
  const total = monthlyRent;
  const perPartyExcl = o.residential === false || o.consentToFull === true ? total : Math.floor(total / 2);
  const taxPercent = o.taxPercent ?? 10;
  return { totalExcludingTax: total, perPartyMaxExcludingTax: perPartyExcl, perPartyMaxIncludingTax: withTax(perPartyExcl, taxPercent), totalIncludingTax: withTax(total, taxPercent) };
}
