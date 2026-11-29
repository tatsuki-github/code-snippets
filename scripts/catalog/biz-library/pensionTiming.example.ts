import { breakEvenAge, pensionAt } from "./pensionTiming";

const at65 = 1_200_000; // 65 歳から受け取る場合の年額（ねんきん定期便の見込み額）
console.log(pensionAt(at65, 60)); // 繰上げ: 24% 減（60 か月 × 0.4%）
console.log(pensionAt(at65, 70)); // 繰下げ: 42% 増（60 か月 × 0.7%）
console.log(breakEvenAge(70, 0)); // 繰下げた場合に累計で追い付く年齢（約 82 歳）
console.log(breakEvenAge(60, 0)); // 繰上げた場合に累計で逆転される年齢（約 81 歳）
