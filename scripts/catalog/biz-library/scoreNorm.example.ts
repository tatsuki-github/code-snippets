import { band, deviationValue, isReliable, normalize, stats } from './scoreNorm';

const rows = [{ id: 'a', score: 80 }, { id: 'b', score: 65 }, { id: 'c', score: 65 }, { id: 'd', score: 40 }, { id: 'e', score: 50 }];
const { stats: st, rows: scored } = normalize(rows);
console.log(st.mean, scored[0]); // a: 偏差値・パーセンタイル・順位・スタナイン
console.log(deviationValue(70, stats([40, 50, 60, 70, 80]))); // 5 人の中の 70 点 → 57.1
console.log(isReliable(rows.length)); // false(5 人では偏差値の参考値止まり)
console.log(band(72, [{ min: 0, label: 'C' }, { min: 60, label: 'B' }, { min: 70, label: 'A' }]).label); // A
