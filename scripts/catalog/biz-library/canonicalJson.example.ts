import { canonicalize, deepEqualCanonical, diffJson, hashOf } from './canonicalJson';

// キー順・空白が違っても同じバイト列＝同じハッシュ
console.log(hashOf({ b: 2, a: [1, { y: 1, x: 2 }] }) === hashOf({ a: [1, { x: 2, y: 1 }], b: 2 })); // true
console.log(canonicalize({ n: -0, s: '日本語' })); // {"n":0,"s":"日本語"}

// 黙って落とすとハッシュが環境で変わる値は例外（undefined / NaN / Date / Map / 循環参照 など）
try { canonicalize({ at: new Date() }); } catch (e) { console.log((e as Error).message); } // unsupported object (Date) (at .at)

// 凍結した結果と再実行の結果を比べる
const before = { overall: 'Passed', items: [1, 2] };
const after = { overall: 'Failed', items: [1, 2, 3] };
console.log(deepEqualCanonical(before, after)); // false
console.log(diffJson(before, after)); // [{ path: '/items/2', op: 'add', after: 3 }, { path: '/overall', op: 'replace', before: 'Passed', after: 'Failed' }]
