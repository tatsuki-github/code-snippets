import { array, assertProperty, check, int, record, string } from './propertyCheck';

// 1. 「並べ替えても件数と合計は変わらない」
assertProperty(array(int()), (xs) => {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted.length === xs.length && sorted.reduce((s, x) => s + x, 0) === xs.reduce((s, x) => s + x, 0);
});

// 2. 壊れた実装を見つけ、最小の反例まで縮める
const buggyDedupe = (xs: number[]) => xs.filter((x, i) => xs[i + 1] !== x); // 隣り合う重複しか消さない
const r = check(array(int(0, 9)), (xs) => new Set(buggyDedupe(xs)).size === buggyDedupe(xs).length, { seed: 42 });
if (!r.ok) console.log('反例', r.counterexample, 'seed', r.seed); // 反例 [7, 0, 7] seed 42（離れた位置の重複。3 要素まで縮む）

// 3. エンコードと復元の往復
const user = record({ id: int(1, 10_000), name: string({ maxLength: 20 }) });
assertProperty(user, (u) => {
  const back = JSON.parse(JSON.stringify(u));
  if (back.name !== u.name) throw new Error(`名前が変わった: ${u.name}`);
});
