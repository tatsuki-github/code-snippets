import { RunningStats, correlation, histogram, linearRegression, madOutliers, mean, median, movingAverage, quantile, resample, stddev } from './statsKit';

const sales = [120, 135, 128, 900, 131, 140, 138]; // 900 は外れ値
console.log(mean(sales), median(sales), stddev(sales, { ddof: 1 }), quantile(sales, 0.9)); // null・NaN・文字列の数字も扱える
console.log(madOutliers(sales)); // [3]（外れ値に引っ張られにくい MAD 方式）
console.log(movingAverage(sales, 3)); // 直近 3 件の平均（最初の 2 件は null）
console.log(histogram(sales, { bins: 4 })); // numpy.histogram と同じ区間の切り方

// 時刻つきのデータを 1 時間ごとにまとめる（値のない時間帯は null）
const hour = 3_600_000;
console.log(resample([{ t: 0, v: 1 }, { t: 1_800_000, v: 3 }, { t: 3 * hour, v: 10 }], { intervalMs: hour, agg: 'mean' }));
console.log(linearRegression([1, 2, 3, 4], [2, 4, 6, 8.5]), correlation([1, 2, 3], [3, 2, 1]));

// 巨大なデータは 1 件ずつ（メモリ一定）。分割して集めた結果は merge で合わせる
const a = new RunningStats();
for (const v of sales.slice(0, 3)) a.add(v);
const b = new RunningStats();
for (const v of sales.slice(3)) b.add(v);
console.log(a.merge(b).mean, a.stddev());
