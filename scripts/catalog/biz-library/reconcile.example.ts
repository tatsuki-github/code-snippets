import { findCombination, reconcile } from './reconcile';

const ours = [{ id: 'o1', key: 'ch_1', amount: 1000, group: 'ORD-1' }, { id: 'o2', key: 'ch_2', amount: 500, group: 'ORD-2' }];
const theirs = [{ id: 't1', key: 'ch_1', amount: 1000, group: 'ORD-1' }, { id: 't2', key: 'ch_2', amount: 450, group: 'ORD-2' }, { id: 't3', key: 'ch_9', amount: 1000, group: 'ORD-1' }];
const r = reconcile(ours, theirs);
console.log(r.matched.length, r.mismatched[0]?.diff, r.onlyTheirs.map((x) => x.key), r.groupMismatches); // 1 -50 ['ch_9'] ORD-1 が決済側で 2 件

// 3 件の請求がまとめて 1,800 円入金された
console.log(findCombination(1800, [{ id: 'a', amount: 1000 }, { id: 'b', amount: 500 }, { id: 'c', amount: 300 }, { id: 'd', amount: 2000 }]));
