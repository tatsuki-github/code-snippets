import { summarizeInvoice } from './jpTax';

const s = summarizeInvoice([
  { amount: 1980, rate: 10 },
  { amount: 3333, rate: 10 },
  { amount: 1200, rate: 8 }, // 軽減税率の食品
]);
console.log(s.byRate); // 税率ごとの小計・税額・税込合計（端数処理は税率ごとに 1 回）
console.log(s.total);

console.log(summarizeInvoice([{ amount: 1100, rate: 10 }], { priceMode: 'inclusive' }).tax); // 100（税込入力）
