import { nextTier, tierProgress } from './memberTier';

const tiers = [{ name: 'レギュラー', minValue: 0 }, { name: 'シルバー', minValue: 50_000 }, { name: 'ゴールド', minValue: 150_000 }];

console.log(tierProgress(tiers, 120_000)); // 現在シルバー、あと 30,000 円でゴールド
console.log(nextTier(tiers, 'ゴールド', 20_000)); // 実績はレギュラー相当だが、降格は 1 段: シルバー
console.log(nextTier(tiers, 'レギュラー', 200_000)); // 一気にゴールドへ昇格
