import { hashSplit, stratifiedSample } from './datasetSplit';

const rows = Array.from({ length: 1000 }, (_, i) => ({ id: `r${i}`, customer: `c${i % 100}`, label: i % 10 === 0 ? 'rare' : 'common' }));

// 同じ顧客のデータが学習と評価の両方に入らない（漏れ防止）ように 8:2 に分ける
const { train, test } = hashSplit(rows, { id: (r) => r.id, group: (r) => r.customer, ratios: { train: 0.8, test: 0.2 }, salt: 'v1' });
console.log(train.length, test.length); // おおよそ 800 / 200（グループ単位なので多少ずれる）

// ラベルの比率を保って 50 件を選ぶ（評価用の見本）。同じ seed なら毎回同じ
const sample = stratifiedSample(rows, { id: (r) => r.id, stratum: (r) => r.label, n: 50, seed: 'eval-1' });
console.log(sample.filter((r) => r.label === 'rare').length, sample.length); // 5 50
