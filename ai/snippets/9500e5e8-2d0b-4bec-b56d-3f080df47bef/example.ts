import { assignVariant, requiredSampleSize, srmCheck, zTestProportions } from './abExperiment';

// 1) 割り付け: 同じユーザーは何度呼んでも同じ群（保存不要）
const variants = [{ name: 'control', weight: 50 }, { name: 'new-checkout', weight: 50 }];
console.log(assignVariant('user-123', 'checkout-2026-04', variants));

// 2) 開始前: 現在の購入率 10% を 12% に上げたいなら 1 群あたり何人必要か
console.log(requiredSampleSize(0.1, 0.02)); // 約 3,800 人

// 3) 終了後: まず割り付けの偏りを確認してから、差を検定する
console.log(srmCheck([5030, 4970], [50, 50]).mismatch); // false
const r = zTestProportions({ visitors: 5030, conversions: 503 }, { visitors: 4970, conversions: 596 });
console.log(r.significant, r.pValue, r.ci);
