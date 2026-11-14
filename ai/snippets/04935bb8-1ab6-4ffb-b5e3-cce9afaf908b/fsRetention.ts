/**
 * バックアップの世代管理（どれを残し、どれを消すか）と、古いファイルの整理の計画を作る。
 * 方針は restic / Borg の保持ポリシーと同じ考え方: 直近 N 個・過去 N 日・日ごと / 週ごと / 月ごと / 年ごとに「その期間の最新の 1 つ」を N 期間分。
 * - 時刻は UTC 基準で、tzOffsetMinutes（日本は 540）で日の区切りを動かす。週は月曜始まり（ISO 週）。
 * - 何も指定しない方針は例外（全部消す事故を防ぐ）。常に minKeep（既定 1）個の最新は残す。未来の時刻のもの（時計のずれ）は消さない。
 * - 計画は fsPlan の delete（ごみ箱へ）。実行は applyPlan（dry-run → 実行 → undo）。
 */
import type { FsOp } from './fsPlan';

export type RetentionItem = { path: string; /** 作成・更新時刻（ミリ秒）。 */ time: number };
export type RetentionPolicy = {
  /** 直近の N 個を残す。 */
  keepLast?: number;
  /** この期間（ミリ秒）より新しいものを残す。 */
  keepWithinMs?: number;
  /** 日・週・月・年ごとの最新を、それぞれ N 期間分残す。 */
  daily?: number;
  weekly?: number;
  monthly?: number;
  yearly?: number;
  /** どんな方針でも、最新のこの個数は残す（既定 1）。 */
  minKeep?: number;
};
export type RetentionOptions = { now?: number; tzOffsetMinutes?: number };
export type RetentionResult = { keep: { item: RetentionItem; reasons: string[] }[]; remove: RetentionItem[] };
export class RetentionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RetentionError';
  }
}

const two = (n: number) => String(n).padStart(2, '0');
/** 期間の見出し（同じ期間なら同じ文字列）。 */
export function bucketKey(unit: 'daily' | 'weekly' | 'monthly' | 'yearly', time: number, tzOffsetMinutes = 0): string {
  const d = new Date(time + tzOffsetMinutes * 60_000);
  const y = d.getUTCFullYear();
  if (unit === 'yearly') return String(y);
  if (unit === 'monthly') return `${y}-${two(d.getUTCMonth() + 1)}`;
  if (unit === 'daily') return `${y}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}`;
  // ISO 週（月曜始まり。その週の木曜が属する年の第 N 週）
  const day = new Date(Date.UTC(y, d.getUTCMonth(), d.getUTCDate()));
  const dow = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - dow);
  const jan1 = Date.UTC(day.getUTCFullYear(), 0, 1);
  return `${day.getUTCFullYear()}-W${two(Math.ceil(((day.getTime() - jan1) / 86_400_000 + 1) / 7))}`;
}

/** 方針にしたがって、残すものと消すものに分ける。 */
export function selectRetention(items: readonly RetentionItem[], policy: RetentionPolicy, options: RetentionOptions = {}): RetentionResult {
  const rules = ['keepLast', 'keepWithinMs', 'daily', 'weekly', 'monthly', 'yearly'] as const;
  const valid = (v: unknown) => v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= 0);
  for (const k of [...rules, 'minKeep'] as const) if (!valid(policy[k])) throw new RetentionError(`${k} は 0 以上の数値にしてください`);
  if (!rules.some((k) => (policy[k] ?? 0) > 0)) throw new RetentionError('残す方針が 1 つもありません（keepLast・keepWithinMs・daily・weekly・monthly・yearly のどれかを指定してください）');
  const now = options.now ?? Date.now();
  const tz = options.tzOffsetMinutes ?? 0;
  const sorted = [...items].sort((a, b) => b.time - a.time || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)); // 新しい順（同時刻はパスの昇順）
  const reasons = new Map<RetentionItem, string[]>();
  const mark = (item: RetentionItem, why: string) => reasons.set(item, [...(reasons.get(item) ?? []), why]);
  // 未来の時刻のもの（時計のずれ）は、数え方には入れず、常に残す
  const past = sorted.filter((it) => it.time <= now);
  for (const it of sorted) if (it.time > now) mark(it, '未来の時刻（時計のずれの可能性があるので消さない）');
  past.forEach((it, i) => {
    if (i < (policy.keepLast ?? 0)) mark(it, `直近 ${policy.keepLast} 個`);
    if (policy.keepWithinMs !== undefined && it.time >= now - policy.keepWithinMs) mark(it, '保持期間内');
    if (i < (policy.minKeep ?? 1)) mark(it, `最新の ${policy.minKeep ?? 1} 個は常に残す`);
  });
  const label = { daily: '日', weekly: '週', monthly: '月', yearly: '年' } as const;
  for (const unit of ['daily', 'weekly', 'monthly', 'yearly'] as const) {
    const n = policy[unit] ?? 0;
    if (!n) continue;
    const seen = new Set<string>();
    for (const it of past) {
      const key = bucketKey(unit, it.time, tz);
      if (seen.has(key)) continue; // その期間の最新はすでに選んだ
      if (seen.size >= n) break;
      seen.add(key);
      mark(it, `${label[unit]}ごとの最新（${key}）`);
    }
  }
  return { keep: sorted.filter((i) => reasons.has(i)).map((item) => ({ item, reasons: reasons.get(item)! })), remove: sorted.filter((i) => !reasons.has(i)) };
}

/** 世代管理の計画（消すものを delete にする）。 */
export function planRetention(items: readonly RetentionItem[], policy: RetentionPolicy, options: RetentionOptions = {}): RetentionResult & { ops: FsOp[] } {
  const r = selectRetention(items, policy, options);
  return { ...r, ops: r.remove.map((i): FsOp => ({ op: 'delete', from: i.path })) };
}

/** 古いファイルの整理の計画: 指定の期間より古いものを削除（ごみ箱へ）する。minKeep 個の最新は残す。 */
export function planOlderThan(items: readonly RetentionItem[], olderThanMs: number, options: { now?: number; minKeep?: number } = {}): { ops: FsOp[]; remove: RetentionItem[] } {
  if (!(olderThanMs > 0)) throw new RetentionError('olderThanMs は 0 より大きい数値にしてください');
  const now = options.now ?? Date.now();
  const newest = [...items].sort((a, b) => b.time - a.time || (a.path < b.path ? -1 : 1));
  const protectedItems = new Set(newest.slice(0, options.minKeep ?? 0));
  const remove = newest.filter((i) => i.time < now - olderThanMs && !protectedItems.has(i)).sort((a, b) => (a.path < b.path ? -1 : 1));
  return { remove, ops: remove.map((i): FsOp => ({ op: 'delete', from: i.path })) };
}
