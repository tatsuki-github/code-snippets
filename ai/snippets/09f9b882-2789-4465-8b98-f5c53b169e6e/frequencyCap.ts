/**
 * 表示頻度の上限（ポップアップ・バナー・通知を同じ人に何度も出さない）。過去の表示時刻の一覧と現在時刻から「いま出してよいか」と「次に出せる時刻」を返す純粋関数。
 * 保存先（Cookie・端末の保存領域・DB）は呼び出し側で決める。表示のたびに pruneImpressions で古い履歴を捨てて、履歴が増え続けないようにする。
 */
export type CapRule =
  | { mode: 'always' }                                         // 毎回
  | { mode: 'once' }                                           // 生涯で 1 回
  | { mode: 'per_period'; periodSec: number }                  // 前回の表示から periodSec 秒あける
  | { mode: 'max_per_window'; max: number; windowSec: number } // 直近 windowSec 秒の間に max 回まで
  | { mode: 'per_session'; max: number; sessionGapSec?: number }; // 1 回の訪問（表示の間隔が sessionGapSec=30 分以上あくと別の訪問）につき max 回まで
export type CapResult = { ok: true } | { ok: false; reason: 'once' | 'period' | 'window' | 'session'; nextEligibleAt: number | null };

const positive = (n: number) => Number.isFinite(n) && n > 0;
/** 規則の検証（保存前に呼ぶ）。誤りの一覧（空なら OK）。 */
export function validateRule(rule: CapRule): string[] {
  switch (rule.mode) {
    case 'always': case 'once': return [];
    case 'per_period': return positive(rule.periodSec) && rule.periodSec <= 3.2e8 ? [] : ['periodSec must be a positive number (up to 10 years)'];
    case 'max_per_window': return Number.isInteger(rule.max) && rule.max >= 1 && positive(rule.windowSec) && rule.windowSec <= 3.2e8 ? [] : ['max must be an integer >= 1 and windowSec positive'];
    case 'per_session': return Number.isInteger(rule.max) && rule.max >= 1 && (rule.sessionGapSec === undefined || positive(rule.sessionGapSec)) ? [] : ['max must be an integer >= 1'];
    default: return ['unknown mode'];
  }
}

/** いま表示してよいか。impressions は過去の表示時刻（ミリ秒）。未来の時刻（端末の時計ずれ・改ざん）は無視する。 */
export function canShow(rule: CapRule, impressions: readonly number[], nowMs: number): CapResult {
  const errs = validateRule(rule);
  if (errs.length) throw new RangeError(errs[0]);
  const past = impressions.filter((t) => Number.isFinite(t) && t <= nowMs).sort((a, b) => a - b);
  switch (rule.mode) {
    case 'always': return { ok: true };
    case 'once': return past.length === 0 ? { ok: true } : { ok: false, reason: 'once', nextEligibleAt: null };
    case 'per_period': {
      const last = past[past.length - 1];
      if (last === undefined || nowMs - last >= rule.periodSec * 1000) return { ok: true };
      return { ok: false, reason: 'period', nextEligibleAt: last + rule.periodSec * 1000 };
    }
    case 'max_per_window': {
      const from = nowMs - rule.windowSec * 1000;
      const inside = past.filter((t) => t > from);
      if (inside.length < rule.max) return { ok: true };
      return { ok: false, reason: 'window', nextEligibleAt: inside[inside.length - rule.max]! + rule.windowSec * 1000 }; // 古い方から数えて窓を出る時刻
    }
    case 'per_session': {
      const gap = (rule.sessionGapSec ?? 1800) * 1000;
      let start = past.length;
      for (let i = past.length - 1; i >= 0; i--) {
        if (i === past.length - 1 ? nowMs - past[i]! < gap : past[i + 1]! - past[i]! < gap) start = i;
        else break;
      }
      const inSession = past.length - start;
      if (inSession < rule.max) return { ok: true };
      return { ok: false, reason: 'session', nextEligibleAt: past[past.length - 1]! + gap }; // 次の訪問（間隔があく）まで
    }
  }
}
/** 規則の判定に必要な期間より古い履歴を捨てる。keepMax で件数の上限も掛ける（改ざんされた巨大な履歴への対策）。 */
export function pruneImpressions(rule: CapRule, impressions: readonly number[], nowMs: number, keepMax = 100): number[] {
  const horizonSec = rule.mode === 'per_period' ? rule.periodSec : rule.mode === 'max_per_window' ? rule.windowSec : rule.mode === 'per_session' ? (rule.sessionGapSec ?? 1800) * Math.max(rule.max, 1) + 86_400 : rule.mode === 'once' ? Infinity : 0;
  return impressions.filter((t) => Number.isFinite(t) && t <= nowMs && nowMs - t <= horizonSec * 1000).sort((a, b) => a - b).slice(-keepMax);
}
