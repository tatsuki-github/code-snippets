import { canShow, pruneImpressions, validateRule, type CapRule } from './frequencyCap';

const rule: CapRule = { mode: 'max_per_window', max: 2, windowSec: 7 * 86_400 }; // 1 週間に 2 回まで
console.log(validateRule(rule)); // []（保存前に検証）

const now = Date.now();
let history = [now - 86_400_000, now - 3_600_000]; // 昨日と 1 時間前に表示済み
const r = canShow(rule, history, now);
console.log(r); // { ok: false, reason: 'window', nextEligibleAt: 昨日の表示から 7 日後 }

if (canShow({ mode: 'per_period', periodSec: 86_400 }, history, now).ok) {
  history = pruneImpressions(rule, [...history, now], now); // 表示したら履歴に追加し、古いものを捨てる
}
