import { furusatoLimit, medicalDeduction, selfMedicationDeduction } from './personalTaxDeductions';

console.log(medicalDeduction({ paid: 300_000, reimbursed: 50_000, totalIncome: 4_000_000 })); // 150000（10 万円を引く）
console.log(medicalDeduction({ paid: 300_000, totalIncome: 1_000_000 })); // 250000（所得の 5% = 5 万円を引く）
console.log(selfMedicationDeduction({ purchased: 50_000 })); // 38000
console.log(furusatoLimit({ residentTaxIncomePortion: 200_000, marginalIncomeTaxPercent: 10 })); // 目安の上限額（自己負担 2,000 円）
