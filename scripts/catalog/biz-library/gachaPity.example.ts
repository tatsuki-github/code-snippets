import { expectation, pull, rateAt } from './gachaPity';

// シード付きの乱数（mulberry32）。本番はサーバー側の安全な乱数を使う
const seededRandom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const cfg = { baseRate: 0.006, softStart: 74, softStep: 0.06, hardPity: 90 };
console.log(rateAt(0, cfg), rateAt(80, cfg), rateAt(89, cfg)); // 0.006 → 上がっていく → 1
console.log(expectation(cfg).expectedPulls); // 当たるまでの平均回数

let state = { misses: 0, guaranteedFeatured: false };
const rand = seededRandom(1);
for (let i = 0; i < 200; i++) { const r = pull(state, cfg, rand, 0.5); state = r.state; if (r.won) console.log(`${i + 1} 回目: ${r.featured ? 'ピックアップ' : '通常'}`); }
