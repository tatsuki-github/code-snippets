import {
  burndown,
  forecastSprints,
  sprintCapacity,
  velocityStats,
} from "./sprintForecast";

const past = [21, 18, 24, 20, 23]; // 過去 5 スプリントの完了ポイント
console.log(velocityStats(past)); // 平均 21.2・直近 3 回の平均 22.3
console.log(forecastSprints(100, past)); // 楽観 5・標準 5・悲観 6 スプリント
console.log(
  sprintCapacity({ memberDays: [10, 10, 8, 9], pointsPerPersonDay: 0.8 }),
); // 次スプリントの目安
console.log(burndown(30, 10, [30, 28, 27, 22]).slice(0, 5)); // 4 日目までの理想線と実績
