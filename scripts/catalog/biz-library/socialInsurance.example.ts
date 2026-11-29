import { monthlyPremiums, standardBonus, splitPremium, type GradeRow } from './socialInsurance';

// 等級表と保険料率は年度・都道府県・保険者ごとに変わる。実際の値は協会けんぽ・日本年金機構の公表値を使う（ここは説明用の抜粋）
const health: GradeRow[] = [
  { grade: 1, standard: 58_000, from: 0, to: 63_000 },
  { grade: 2, standard: 68_000, from: 63_000, to: 73_000 },
  { grade: 3, standard: 300_000, from: 73_000, to: null }, // 簡略化のため最上位を 30 万円とした例
];
const pension: GradeRow[] = health;

console.log(splitPremium(300_000, 9.98)); // { total: 29940, employee: 14970, employer: 14970 }

const r = monthlyPremiums({ monthlyPay: 310_000, age: 45, healthTable: health, pensionTable: pension, rates: { health: 9.98, care: 1.6, pension: 18.3 } });
console.log(r.employee, r.employer); // 本人負担の合計・会社負担の合計（健康 + 介護 + 厚生年金）

console.log(standardBonus(1_234_567, 5_730_000)); // 1234000
