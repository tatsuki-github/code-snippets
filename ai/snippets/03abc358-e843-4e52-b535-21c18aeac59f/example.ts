import { averageMonthlyWage, distributeWages } from './wageShare';

// 11 月の工賃のプール 52,000 円を作業時間(分)で分ける。最低額は 3,000 円
const r = distributeWages(52000, [{ id: 'A', minutes: 9600 }, { id: 'B', minutes: 4800 }, { id: 'C', minutes: 300 }], { floor: 3000 });
console.log(r.shares, r.floored); // C は 3,000 円に引き上げ、A と B は残りを 2:1 で
console.log(averageMonthlyWage(1_200_000, [20, 20, 21, 21, 22, 22, 22, 22, 23, 23, 23, 23])); // 年間の平均工賃月額
