import { bonusWithholding, monthlyWithholding, taxableBase, type BonusRow, type MonthlyRow } from './withholdingTax';

// 実際の表は国税庁「給与所得の源泉徴収税額表」の公表値から作る。以下は説明用の簡略表
const monthly: MonthlyRow[] = [
  { from: 0, to: 100_000, tax: [0, 0, 0, 0, 0, 0, 0, 0] },
  { from: 100_000, to: 300_000, tax: [3_000, 2_000, 1_000, 0, 0, 0, 0, 0] },
  { from: 300_000, to: null, tax: [9_000, 8_000, 7_000, 6_000, 5_000, 4_000, 3_000, 2_000] },
];
const base = taxableBase({ gross: 330_000, socialInsurance: 48_000, nonTaxable: 10_000 }); // 272000
console.log(base, monthlyWithholding(monthly, base, 1, { perExtraDependent: 1_610 })); // 272000 2000

const bonusRates: BonusRow[] = [{ from: 0, to: 300_000, rates: [2.042, 0, 0, 0, 0, 0, 0, 0] }, { from: 300_000, to: null, rates: [4.084, 2.042, 0, 0, 0, 0, 0, 0] }];
console.log(bonusWithholding(bonusRates, 272_000, 0, 500_000)); // { rate: 2.042, tax: 10210 }
