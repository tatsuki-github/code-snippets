// 労働保険の年度更新: 賃金総額（千円未満切り捨て）× 保険料率で、労災保険料・雇用保険料・一般拠出金を出し、
// 前年度の概算保険料との差（確定精算）と、今年度の概算保険料を求める。料率は毎年改定されるため引数で渡す。自己完結。

export interface LaborRates {
  /** 労災保険率（業種ごと。例 0.003 = 3/1000） */
  workersComp: number;
  /** 雇用保険率の事業主負担と労働者負担の合計（事業の種類で変わる） */
  employmentTotal: number;
  /** 雇用保険のうち労働者負担分（賃金からの控除用） */
  employmentWorker: number;
  /** 一般拠出金率（石綿健康被害救済法。全業種共通） */
  generalContribution: number;
}

export interface WageTotals {
  /** 労災保険の対象の賃金総額（全従業員・役員除く。賞与を含む） */
  workersCompWages: number;
  /** 雇用保険の対象の賃金総額（被保険者のみ） */
  employmentWages: number;
}

export interface LaborInsuranceResult {
  workersCompBase: number;
  employmentBase: number;
  workersCompPremium: number;
  employmentPremium: number;
  /** 労働者負担分（雇用保険の賃金からの控除総額の目安） */
  employmentWorkerPortion: number;
  generalContribution: number;
  total: number;
}

export class LaborInsuranceError extends Error {}

/** 賃金総額は千円未満を切り捨てる（算定基礎） */
export function floorToThousand(yen: number): number {
  if (!Number.isFinite(yen) || yen < 0)
    throw new LaborInsuranceError("賃金総額は 0 以上の数値にしてください");
  return Math.floor(yen / 1000) * 1000;
}

function checkRates(r: LaborRates): void {
  for (const [k, v] of Object.entries(r))
    if (!(v >= 0 && v < 1))
      throw new LaborInsuranceError(`料率が不正です: ${k}`);
  if (r.employmentWorker > r.employmentTotal)
    throw new LaborInsuranceError("労働者負担が雇用保険率の合計を超えています");
}

export function calcLaborInsurance(
  w: WageTotals,
  rates: LaborRates,
): LaborInsuranceResult {
  checkRates(rates);
  const wcBase = floorToThousand(w.workersCompWages);
  const emBase = floorToThousand(w.employmentWages);
  const wc = Math.floor(wcBase * rates.workersComp);
  const em = Math.floor(emBase * rates.employmentTotal);
  const worker = Math.floor(emBase * rates.employmentWorker);
  const gen = Math.floor(wcBase * rates.generalContribution);
  return {
    workersCompBase: wcBase,
    employmentBase: emBase,
    workersCompPremium: wc,
    employmentPremium: em,
    employmentWorkerPortion: worker,
    generalContribution: gen,
    total: wc + em + gen,
  };
}

export interface AnnualRenewal {
  /** 前年度の確定保険料（労災 + 雇用。一般拠出金は別） */
  confirmedPremium: number;
  /** 前年度に納めた概算保険料 */
  paidProvisional: number;
  /** 確定保険料 − 概算保険料。正なら不足（追加納付）、負なら還付（今年度の充当） */
  settlement: number;
  /** 今年度の概算保険料（前年度の賃金総額が見込みと同じとして）+ 一般拠出金 */
  newProvisional: number;
  /** 申告で納める合計 = 不足分（または充当後）+ 今年度の概算 + 一般拠出金 */
  payable: number;
}

/** 年度更新: 前年度の確定精算と今年度の概算保険料を合算する。賃金見込みが前年度の 50% 以上 200% 以下でなければ、見込みの賃金総額を別に渡すこと。 */
export function annualRenewal(
  lastYearWages: WageTotals,
  rates: LaborRates,
  paidProvisional: number,
  expectedWages: WageTotals = lastYearWages,
): AnnualRenewal {
  if (!(paidProvisional >= 0))
    throw new LaborInsuranceError("paidProvisional は 0 以上");
  const confirmed = calcLaborInsurance(lastYearWages, rates);
  const next = calcLaborInsurance(expectedWages, rates);
  const confirmedPremium =
    confirmed.workersCompPremium + confirmed.employmentPremium;
  const settlement = confirmedPremium - paidProvisional;
  const newProvisional = next.workersCompPremium + next.employmentPremium;
  // 還付（負）は今年度の概算に充当する。充当後が負なら 0 とする
  const payable =
    Math.max(0, newProvisional + settlement) + confirmed.generalContribution;
  return {
    confirmedPremium,
    paidProvisional,
    settlement,
    newProvisional,
    payable,
  };
}
