import { mutualScore, rank, scoreOneWay, type Pref } from './matchScore';

const prefs: Pref[] = [
  { field: 'age', op: 'range', min: 27, max: 35, tolerance: 3, weight: 5 },
  { field: 'area', op: 'in', value: ['東京', '神奈川'], weight: 3 },
  { field: 'interests', op: 'overlap', value: ['music', 'travel'], weight: 2 },
  { field: 'smoker', op: 'eq', value: false, required: true }, // 必須: 満たさなければ候補から外す
];
console.log(scoreOneWay(prefs, { age: 36, area: '東京', interests: ['music'], smoker: false })); // 年齢は 1 つ範囲外 → 0.67、地域 1、趣味 0.5 → 0.7333
console.log(mutualScore(scoreOneWay(prefs, { age: 31, area: '東京', interests: ['music', 'travel'], smoker: false }), { score: 0.5, hardFail: false, matched: [], missed: [] })); // 調和平均 0.6667
const me = { prefs, attrs: { age: 29, area: '東京' } };
console.log(rank(me, [{ id: 'a', attrs: { age: 31, area: '東京', interests: ['music', 'travel'], smoker: false } }, { id: 'b', attrs: { age: 29, area: '大阪', smoker: true } }], { now: Date.now() }).map((r) => r.id)); // b は喫煙者で外れる
