import { collect, splitByItems, splitEven, splitWeighted } from './billSplit';

console.log(splitEven(10000, 3)); // [3334, 3333, 3333]（端数 1 円は先頭から）
console.log(splitWeighted(30000, [3, 2, 1])); // 部長:課長:新人 = 3:2:1 → [15000, 10000, 5000]
const shares = splitEven(10000, 3);
console.log(collect(shares, { unit: 100 })); // 3400+3400+3400 = 10200、余り 200 は幹事の預かり
console.log(collect(shares, { unit: 100, payer: 0 })); // 幹事(0)が差額を持つ: [3200, 3400, 3400] 合計 10000
console.log(splitByItems([{ amount: 3000 }, { amount: 1500, eaters: ['A', 'B'] }, { amount: 1001, eaters: ['C'] }], ['A', 'B', 'C'])); // 全員で割る・2 人で割る・1 人だけ
