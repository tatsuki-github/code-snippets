import { classifyFlaky, compareRuns, passAtK, wilsonInterval } from './testStats';

console.log(wilsonInterval(8, 10)); // 合格率 0.8、信頼区間は約 0.49〜0.94(10 件ではこれだけ幅がある)
console.log(passAtK(10, 3, 5).toFixed(3)); // 10 回中 3 回正解 → 5 回試せば 0.917
console.log(classifyFlaky([true, true, false, true]).kind); // flaky

// プロンプトを変えた前後の評価(同じ 40 問)。悪化 8 問・改善 1 問なら有意な悪化
const base = Array.from({ length: 40 }, (_, i) => i >= 8);
const cand = Array.from({ length: 40 }, (_, i) => (i < 8 ? false : i !== 20) || i === 0);
console.log(compareRuns(base, cand).verdict);
