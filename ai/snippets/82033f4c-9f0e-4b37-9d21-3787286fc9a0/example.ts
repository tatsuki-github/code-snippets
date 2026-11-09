import { nextGrade, premium, refundOnCancel } from './insuranceRating';

// 1 年契約(年間 60,000 円)を 3 か月と 1 日目で解約 → 4 か月目の区分(55%)を保険会社が受け取り、残りを返す
console.log(refundOnCancel(60000, '2026-04-01', '2027-03-31', '2026-07-02')); // { refund: 27000, retained: 33000, rate: 0.55 }
console.log(nextGrade(10, { threeDown: 1 }), nextGrade(10, {}), nextGrade(20, {}), nextGrade(2, { threeDown: 1 })); // 7 11 20 1
console.log(premium(80000, [0.62, 1.1, 0.95])); // 係数を掛け合わせてから 1 回だけ切り捨て
