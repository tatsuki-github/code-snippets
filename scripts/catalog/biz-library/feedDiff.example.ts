import { diffFeed } from './feedDiff';

const previous = new Map([['A-001', 12_000], ['A-002', 8_500], ['A-003', 30_000]]);
const d = diffFeed(previous, [
  { key: 'A-001', price: 12_000, group: 'monitor' },   // 変更なし
  { key: 'A-002', price: 12_900, group: 'monitor' },   // +51.8% → warning(急変)
  { key: 'A-004', price: 9_800, group: 'monitor' },    // 新規
  { key: 'A-005', price: 0, group: 'monitor' },        // 価格が 0 → error
]);
console.log(d.added, d.changed, d.removed); // 追加 / 変更(前回比つき) / 削除(A-003)
console.log(d.anomalies.map((a) => `${a.severity}:${a.kind}:${a.key}`));
console.log(d.blocked); // error があるので true → 反映せず、元データを直してから取り込み直す
// warning だけなら、担当者が内容を確認して「承認」したときに反映する(確認した事実と担当者を記録する)
