import { detectViolations, individualsLimits, pChart, xbarRLimits } from './controlChart';

// 部品の寸法（mm）を 1 ロット 5 個ずつ測った 6 ロット → 管理限界を作る
const groups = [[10.0, 10.1, 9.9, 10.0, 10.1], [10.0, 10.0, 10.2, 9.9, 10.0], [9.9, 10.1, 10.0, 10.0, 10.1], [10.1, 10.0, 9.9, 10.0, 10.0], [10.0, 10.1, 10.0, 9.9, 10.1], [10.0, 10.0, 10.1, 10.0, 9.9]];
const { xbar, range } = xbarRLimits(groups);
console.log(xbar, range);

// 日々の測定値の異常を探す
const limits = individualsLimits([10.0, 10.1, 9.9, 10.0, 10.1, 10.0, 9.9, 10.0]);
console.log(detectViolations([10.0, 10.1, 10.9, 10.0], limits));

// 不良率: 検査数が日ごとに違う
console.log(pChart([3, 5, 2, 15], [200, 250, 180, 220]).points.map((p) => p.out));
