import { addVersion, splitByVersion, valueAt, validateTimeline, type Timeline } from './effectiveDated';

type Rates = { standard: number; reduced: number };
let rates: Timeline<Rates> = [
  { validFrom: '2014-04-01', value: { standard: 8, reduced: 8 }, source: '消費税法(8%)' },
  { validFrom: '2019-10-01', value: { standard: 10, reduced: 8 }, source: '軽減税率制度' },
];
console.log(validateTimeline(rates)); // []
console.log(valueAt(rates, '2019-09-30')); // { standard: 8, reduced: 8 }  ← 取引日で引く（請求日ではない）
console.log(valueAt(rates, '2019-10-01')); // { standard: 10, reduced: 8 }

// 改正の登録: 今日以前の施行日（遡及）は明示しないと拒否される
rates = addVersion(rates, { validFrom: '2027-04-01', value: { standard: 12, reduced: 8 }, source: '○○法改正' }, { today: '2026-11-08' });

// 月の途中で変わる期間は、版ごとの区間に分けて計算する
console.log(splitByVersion(rates, '2027-03-15', '2027-04-14').map((s) => [s.from, s.to, s.days, s.version.value.standard])); // 3/15〜3/31(17日) 10% と 4/1〜4/14(14日) 12%
