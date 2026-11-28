import { deviationValue, judge, percentileRank, ranks } from './scoreStats';

const scores = [40, 50, 60, 60, 90];
console.log(deviationValue(60, scores), ranks(scores), percentileRank(60, scores));

// 国語 100 点（配点 1）・数学 100 点（配点 2）。数学は 40 点以上が必須、ボーダーは 60 点
console.log(judge({ 国語: 70, 数学: 55 }, [{ name: '国語', max: 100 }, { name: '数学', max: 100, weight: 2, minimum: 40 }], 60));
