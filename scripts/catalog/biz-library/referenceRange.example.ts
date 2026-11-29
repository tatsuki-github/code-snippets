import { flagValue, pickRange, summarizeFlags } from './referenceRange';

// 基準範囲は施設ごとの値を使う（数値は例）
const hb = [
  { sex: 'M' as const, range: { low: 13.7, high: 16.8, criticalLow: 7 } },
  { sex: 'F' as const, range: { low: 11.6, high: 14.8, criticalLow: 7 } },
];
const rule = pickRange(hb, { sex: 'F', age: 34 })!;
const flag = flagValue(10.9, rule.range); // 'low'
console.log(flag, summarizeFlags([{ name: 'Hb', flag }]));
