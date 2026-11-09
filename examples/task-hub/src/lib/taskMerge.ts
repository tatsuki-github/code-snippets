/**
 * 複数のツール（Jira・Asana・GitHub Issues・Backlog・社内の依頼）のタスクを 1 つの一覧にまとめる。
 * - normalizeTask: ツールごとの表現（状態・優先度・期限・担当者）を共通の形にする。状態は open / in_progress / blocked / done、優先度は 1（最優先）〜4
 *     ツールごとの対応表（StatusMap・PriorityMap）を渡す。未知の値は open・優先度 3 にし、警告に残す（黙って捨てない）
 * - similarity / findDuplicates: タイトルの近さ（記号・大文字小文字・全角半角・括弧内の ID を無視した文字の 2-gram の Dice 係数）で、別のツールに同じ依頼が重複していないかを探す。
 *     同じツールの中は重複とみなさない（別のタスク）。閾値以上の組をグループにして、まとめる先（最初に作られたもの）を示す
 * - priorityScore: 並べ替え用のスコア。優先度・期限（超過は強く、近いほど高い）・ブロックしている数・滞留日数から求める。完了は 0
 * - dueState: 期限の状態（overdue / today / soon / later / none）
 * 日付は 'YYYY-MM-DD'（日本時間）。時刻はミリ秒（UTC）。
 */
export type Status = 'open' | 'in_progress' | 'blocked' | 'done';
export type Priority = 1 | 2 | 3 | 4;
export type RawTask = { source: string; externalId: string; title: string; status?: string; priority?: string | number; due?: string | null; assignee?: string | null; createdAt?: number; updatedAt?: number; blockedBy?: readonly string[]; url?: string };
export type Task = { key: string; source: string; externalId: string; title: string; status: Status; priority: Priority; due: string | null; assignee: string | null; createdAt: number | null; updatedAt: number | null; blockedBy: string[]; url: string | null; warnings: string[] };
export type StatusMap = Record<string, Status>; export type PriorityMap = Record<string, Priority>;
const lc = (v: string | number | undefined) => String(v ?? '').trim().toLowerCase();

export function normalizeTask(raw: RawTask, maps: { status: StatusMap; priority: PriorityMap }): Task {
  if (!raw.source || !raw.externalId) throw new RangeError('source and externalId are required');
  const warnings: string[] = [];
  const st = maps.status[lc(raw.status)];
  if (!st) warnings.push(`unknown status: ${raw.status ?? '(none)'}`);
  const pr = maps.priority[lc(raw.priority)];
  if (!pr && raw.priority !== undefined) warnings.push(`unknown priority: ${raw.priority}`);
  let due: string | null = null;
  if (raw.due) { if (/^\d{4}-\d{2}-\d{2}/.test(raw.due) && !Number.isNaN(Date.parse(raw.due.slice(0, 10)))) due = raw.due.slice(0, 10); else warnings.push(`invalid due date: ${raw.due}`); }
  return { key: `${raw.source}:${raw.externalId}`, source: raw.source, externalId: raw.externalId, title: raw.title.normalize('NFKC').replace(/\s+/g, ' ').trim(), status: st ?? 'open', priority: pr ?? 3, due, assignee: raw.assignee ? raw.assignee.normalize('NFKC').trim().toLowerCase() : null, createdAt: raw.createdAt ?? null, updatedAt: raw.updatedAt ?? null, blockedBy: [...(raw.blockedBy ?? [])], url: raw.url ?? null, warnings };
}

/** 比較用に整える: 全角半角・大文字小文字・[ABC-123] や (#45) のような ID・記号・空白を除く。 */
export function titleKey(t: string): string {
  return t.normalize('NFKC').toLowerCase().replace(/[\[(【（][^\])】）]*[\])】）]/g, ' ').replace(/#\d+|[a-z]{2,10}-\d+/g, ' ').replace(/[\p{P}\p{S}\s]+/gu, '');
}
const bigrams = (s: string): Map<string, number> => { const m = new Map<string, number>(); const a = Array.from(s); if (a.length < 2) { if (a.length === 1) m.set(a[0]!, 1); return m; } for (let i = 0; i < a.length - 1; i++) { const g = a[i]! + a[i + 1]!; m.set(g, (m.get(g) ?? 0) + 1); } return m; };
/** タイトルの近さ（0〜1）。2-gram の Dice 係数。 */
export function similarity(a: string, b: string): number {
  const x = titleKey(a), y = titleKey(b);
  if (!x || !y) return 0; if (x === y) return 1;
  const bx = bigrams(x), by = bigrams(y); let inter = 0;
  for (const [g, n] of bx) inter += Math.min(n, by.get(g) ?? 0);
  const total = [...bx.values()].reduce((s, n) => s + n, 0) + [...by.values()].reduce((s, n) => s + n, 0);
  return total === 0 ? 0 : Math.round(((2 * inter) / total) * 10000) / 10000;
}
export type DupGroup = { keep: string; duplicates: string[]; score: number };
export function findDuplicates(tasks: readonly Task[], o: { threshold?: number; ignoreDone?: boolean } = {}): DupGroup[] {
  const th = o.threshold ?? 0.8; if (!(th > 0 && th <= 1)) throw new RangeError('threshold must be in (0, 1]');
  const ts = tasks.filter((t) => !(o.ignoreDone ?? true) || t.status !== 'done');
  if (ts.length > 5000) throw new RangeError('too many tasks');
  const parent = new Map<string, string>(); const find = (k: string): string => { let r = k; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(k, r); return r; };
  for (const t of ts) parent.set(t.key, t.key);
  const best = new Map<string, number>();
  for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
    const a = ts[i]!, b = ts[j]!; if (a.source === b.source) continue;
    const s = similarity(a.title, b.title);
    if (s >= th) { parent.set(find(a.key), find(b.key)); best.set(a.key, Math.max(best.get(a.key) ?? 0, s)); best.set(b.key, Math.max(best.get(b.key) ?? 0, s)); }
  }
  const groups = new Map<string, Task[]>();
  for (const t of ts) { const r = find(t.key); (groups.get(r) ?? groups.set(r, []).get(r)!).push(t); }
  return [...groups.values()].filter((g) => g.length > 1).map((g) => {
    const sorted = [...g].sort((a, b) => (a.createdAt ?? Infinity) - (b.createdAt ?? Infinity) || (a.key < b.key ? -1 : 1));
    return { keep: sorted[0]!.key, duplicates: sorted.slice(1).map((t) => t.key), score: Math.max(...g.map((t) => best.get(t.key) ?? 0)) };
  }).sort((a, b) => (a.keep < b.keep ? -1 : 1));
}

const DAY = 86_400_000;
const dayNum = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))) / DAY;
export const jstDate = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);
export function dueState(due: string | null, nowMs: number, soonDays = 3): { state: 'overdue' | 'today' | 'soon' | 'later' | 'none'; days: number | null } {
  if (!due) return { state: 'none', days: null };
  const days = dayNum(due) - dayNum(jstDate(nowMs));
  return { state: days < 0 ? 'overdue' : days === 0 ? 'today' : days <= soonDays ? 'soon' : 'later', days };
}
/** 並べ替え用のスコア（大きいほど急ぎ）。優先度 1〜4 → 40/30/20/10、期限（超過は 1 日ごとに +3、最大 +30。当日 +25、3 日以内 +15）、ブロックしている数 ×5（最大 20）、滞留（更新から 14 日以上で +5）。完了は 0 */
export function priorityScore(t: Task, nowMs: number, blocking = 0): number {
  if (t.status === 'done') return 0;
  let s = { 1: 40, 2: 30, 3: 20, 4: 10 }[t.priority];
  const d = dueState(t.due, nowMs);
  if (d.state === 'overdue') s += Math.min(30, 10 + 3 * (-d.days!)); else if (d.state === 'today') s += 25; else if (d.state === 'soon') s += 15;
  s += Math.min(20, Math.max(0, blocking) * 5);
  if (t.updatedAt !== null && nowMs - t.updatedAt >= 14 * DAY) s += 5;
  if (t.status === 'blocked') s -= 10; // 自分では進められない
  return Math.max(0, s);
}
