import { downsample, rollup } from './timeseriesRollup';

const min = 60_000;
const readings = Array.from({ length: 600 }, (_, i) => ({ t: i * min, v: 20 + Math.sin(i / 30) * 5 })); // 10 時間・1 分ごと
console.log(rollup(readings, 60 * min).slice(0, 2)); // 1 時間ごとの平均・最小・最大
console.log(downsample(readings, 100).length); // グラフ用に 100 点へ（山と谷は残る）
