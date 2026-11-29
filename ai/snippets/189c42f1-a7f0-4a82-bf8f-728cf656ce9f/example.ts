import { gainExp, progressOf, totalForLevel } from './levelCurve';

const curve = { type: 'power', base: 100, exponent: 1.5, maxLevel: 50 } as const;
console.log(totalForLevel(10, curve)); // レベル 10 に必要な累計
console.log(progressOf(1234, curve)); // 現在のレベルと進捗
console.log(gainExp(1234, 500, curve).levelsGained); // 上がったレベル（報酬の付与用）
