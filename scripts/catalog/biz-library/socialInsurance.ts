/**
 * 社会保険料（健康保険・介護保険・厚生年金）の標準報酬月額の等級判定・標準賞与額・労使折半の保険料計算。外部ライブラリ不要。
 * 等級表と保険料率は毎年（都道府県ごと・協会けんぽ／健保組合ごとに）変わるため、このコードには固定せず、引数で渡す。
 * - findGrade: 報酬月額から等級表の行（標準報酬月額）を引く
 * - standardBonus: 標準賞与額（1,000 円未満切り捨て・上限あり）
 * - splitPremium: 標準報酬 × 保険料率 を労使で折半する。被保険者負担は 50 銭以下切り捨て・50 銭超切り上げ（給与から控除する場合の通例）、事業主負担は総額 − 被保険者負担
 * - monthlyPremiums: 健康保険・介護保険（40〜64 歳）・厚生年金（70 歳未満）の月額保険料をまとめて出す
 * 金額は円の整数。率は % で指定し、小数 3 桁まで（例 9.98）。
 */
export class SocialInsuranceError extends Error {}
const fail = (m: string): never => { throw new SocialInsuranceError(m); };

/** from 以上 to 未満の報酬月額が standard の等級（最上位は to = null）。 */
export type GradeRow = { grade: number; standard: number; from: number; to: number | null };

/** 等級表の検査: 等級・標準報酬が昇順で、報酬の範囲が隙間なく連続し、最後だけ上限なし。 */
export function validateGradeTable(table: readonly GradeRow[]): void {
  if (!table.length) fail('等級表が空です');
  table.forEach((row, i) => {
    const prev = table[i - 1];
    if (!Number.isSafeInteger(row.standard) || row.standard <= 0 || !Number.isSafeInteger(row.from) || row.from < 0) fail(`等級 ${row.grade} の値が不正です`);
    if (prev && (row.grade <= prev.grade || row.standard <= prev.standard || prev.to !== row.from)) fail(`等級 ${row.grade} が前の等級と連続していません`);
    if ((row.to === null) !== (i === table.length - 1) || (row.to !== null && row.to <= row.from)) fail(`等級 ${row.grade} の範囲が不正です`);
  });
}

export function findGrade(table: readonly GradeRow[], monthlyPay: number): GradeRow {
  validateGradeTable(table);
  if (!Number.isSafeInteger(monthlyPay) || monthlyPay < 0) fail('報酬月額は 0 以上の整数（円）で指定してください');
  return table.find((row) => monthlyPay >= row.from && (row.to === null || monthlyPay < row.to)) ?? table[0]!;
}

/** 標準賞与額: 1,000 円未満を切り捨て、cap（年度の累計上限や 1 回の上限など、呼び出し側で決めた額）を超えない。 */
export function standardBonus(bonus: number, cap: number): number {
  if (!Number.isSafeInteger(bonus) || bonus < 0 || !Number.isSafeInteger(cap) || cap < 0) fail('賞与と上限は 0 以上の整数（円）で指定してください');
  return Math.min(Math.floor(bonus / 1000) * 1000, cap);
}

const permille = (ratePercent: number) => {
  const v = Math.round(ratePercent * 1000);
  if (!Number.isFinite(ratePercent) || ratePercent < 0 || ratePercent > 100 || Math.abs(v - ratePercent * 1000) > 1e-6) fail('保険料率は 0〜100 の % で、小数 3 桁までにしてください');
  return v;
};

/** 標準報酬（月額または賞与）× 率 を労使で分ける。 */
export function splitPremium(standard: number, ratePercent: number) {
  if (!Number.isSafeInteger(standard) || standard < 0) fail('標準報酬は 0 以上の整数（円）で指定してください');
  const totalSen = (standard * permille(ratePercent)) / 1000; // 銭（1/100 円）。率が 3 桁まででも標準が 1 円単位なので整数になる
  if (!Number.isSafeInteger(totalSen)) fail('保険料の計算結果が整数の銭になりません（標準報酬が 1 円単位の整数か確認してください）');
  const whole = Math.floor(totalSen / 200);
  const employee = totalSen - whole * 200 <= 100 ? whole : whole + 1; // 折半額の 50 銭以下は切り捨て、50 銭超は切り上げ
  const total = Math.floor(totalSen / 100);
  return { total, employee, employer: total - employee };
}

export type Rates = { health: number; care: number; pension: number };
export type MonthlyInput = {
  monthlyPay: number; age: number; healthTable: readonly GradeRow[]; pensionTable: readonly GradeRow[]; rates: Rates;
};
/** 健康保険（全員）・介護保険（40 歳以上 65 歳未満）・厚生年金（70 歳未満）の月額保険料。 */
export function monthlyPremiums(input: MonthlyInput) {
  const { monthlyPay, age, healthTable, pensionTable, rates } = input;
  if (!Number.isSafeInteger(age) || age < 0 || age > 120) fail('年齢は 0〜120 の整数で指定してください');
  const health = findGrade(healthTable, monthlyPay);
  const hasCare = age >= 40 && age < 65;
  const hasPension = age < 70;
  const pension = hasPension ? findGrade(pensionTable, monthlyPay) : null;
  const healthPart = splitPremium(health.standard, rates.health);
  const carePart = hasCare ? splitPremium(health.standard, rates.care) : null;
  const pensionPart = pension ? splitPremium(pension.standard, rates.pension) : null;
  const parts = [healthPart, carePart, pensionPart].filter((p): p is NonNullable<typeof p> => p !== null);
  return {
    healthGrade: health.grade, healthStandard: health.standard, pensionGrade: pension?.grade ?? null, pensionStandard: pension?.standard ?? null,
    health: healthPart, care: carePart, pension: pensionPart,
    employee: parts.reduce((s, p) => s + p.employee, 0), employer: parts.reduce((s, p) => s + p.employer, 0),
  };
}
