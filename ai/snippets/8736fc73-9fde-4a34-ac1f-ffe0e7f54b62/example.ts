import { HlcClock, mergeRecords, threeWayMerge, visibleValues } from './syncMerge';

// 端末 A（スマホ）と端末 B（PC）が、オフラインで同じ顧客レコードを編集した
const a = new HlcClock('phone'), b = new HlcClock('pc');
const fromPhone = { phone: { value: '090-1111-2222', at: a.send() } };
const fromPc = { phone: { value: '03-1234-5678', at: b.send() }, memo: { value: '来週訪問', at: b.send() } };
console.log(visibleValues(mergeRecords(fromPhone, fromPc))); // 新しい方の phone と memo（どちらから先に流してもよい）

// 履歴のある文書なら 3 点マージで競合を人に見せる
console.log(threeWayMerge({ title: '旧', note: 'a' }, { title: '新A', note: 'a' }, { title: '新B', note: 'b' }));
// merged: { title: '新B', note: 'b' }, conflicts: [title]
