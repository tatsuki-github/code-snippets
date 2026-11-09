import { canSpend, expectedSpend, pacingStatus, serveProbability } from './budgetPacing';

// 日予算 100,000 円。夜(19〜22 時)に配信が集中する曲線
const weights = Array.from({ length: 24 }, (_, h) => (h >= 19 && h <= 22 ? 5 : h < 7 ? 0.2 : 1));
const expected = expectedSpend(100000, 12 * 60, weights); // 正午までに使っているはずの額
const { ratio, status } = pacingStatus(30000, expected);
console.log(expected, ratio.toFixed(2), status, serveProbability(ratio)); // 使いすぎなら配信の確率を絞る
console.log(canSpend(99900, 200, 100000)); // false: 日予算を超える配信はしない
