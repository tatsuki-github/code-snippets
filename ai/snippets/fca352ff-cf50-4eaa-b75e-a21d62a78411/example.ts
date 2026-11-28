import { drawPrize, drawWinners, seedFrom, seededRandom } from './weightedLottery';

// 公開できるシード（締切時刻と抽選 ID）で、後から誰でも同じ結果を再現できる
const rand = seededRandom(seedFrom('campaign-2026-spring|2026-04-30T23:59:59+09:00'));
console.log(drawWinners([{ id: 'u1' }, { id: 'u2', weight: 3 }, { id: 'u3' }, { id: 'u4' }], 2, rand)); // u2 は 3 倍当たりやすい

console.log(drawPrize([{ name: '1等', probability: 0.01 }, { name: '2等', probability: 0.09 }, { name: 'はずれ', probability: 0.9 }], seededRandom(42)));
