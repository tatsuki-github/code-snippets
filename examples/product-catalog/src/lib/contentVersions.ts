/**
 * 版管理つきの公開予約（商品情報・記事・規約など。承認した版を、日時を指定して公開／非公開にする）。
 * - liveVersion: いまの時刻に公開されている版。承認済みで公開日時が来ている版のうち、公開日時が最も新しいもの。非公開日時が来たらその版は終わる
 * - timeline: 公開される期間の一覧（どの版が いつからいつまで 公開か。後の版が公開されたら前の版は終わる）
 * - validateSchedule: 予約の矛盾を調べる（同じ公開日時の承認済みが複数・非公開が公開より前・非公開のあと後継がなく公開が途切れる・承認されないまま公開日時が来た版）
 * - diffFields / completeness: 版どうしの項目の差分、必須項目の入力状況
 * 時刻は ISO 8601（タイムゾーン付き）。公開日時ちょうどから公開、非公開日時ちょうどで終わる（[公開, 非公開) の半開区間）。
 */
export type Version = {
  id: string;
  number: number;
  status: 'draft' | 'submitted' | 'approved';
  /** 承認済みの版にだけ意味がある。これ以降に公開 */
  publishAt?: string | null;
  /** この日時で非公開にする（省略なら次の版が公開されるまで） */
  unpublishAt?: string | null;
};
export type Interval = { versionId: string; number: number; from: string; /** null = 次の版・非公開が決まるまで */ to: string | null };
export type Issue = { code: 'same_publish_time' | 'unpublish_before_publish' | 'gap_after_unpublish' | 'publish_without_approval'; versionIds: string[]; message: string };

const t = (s: string, what: string): number => {
  const ms = /(?:Z|[+-]\d{2}:?\d{2})$/.test(s) ? Date.parse(s) : NaN;
  if (Number.isNaN(ms)) throw new RangeError(`invalid ${what} (ISO 8601 with time zone): ${s}`);
  return ms;
};
const iso = (ms: number) => new Date(ms).toISOString();

function check(vs: readonly Version[]): void {
  const ids = new Set<string>(); const nums = new Set<number>();
  for (const v of vs) {
    if (ids.has(v.id)) throw new RangeError(`duplicate version id: ${v.id}`);
    if (nums.has(v.number)) throw new RangeError(`duplicate version number: ${v.number}`);
    ids.add(v.id); nums.add(v.number);
    if (v.publishAt) t(v.publishAt, 'publishAt');
    if (v.unpublishAt) t(v.unpublishAt, 'unpublishAt');
  }
}
const approved = (vs: readonly Version[]) => vs.filter((v) => v.status === 'approved' && v.publishAt);

/** 公開される期間の一覧（開始の早い順）。unpublishAt が publishAt 以前の版は公開されない。 */
export function timeline(versions: readonly Version[]): Interval[] {
  check(versions);
  const list = approved(versions).filter((v) => !v.unpublishAt || t(v.unpublishAt, 'unpublishAt') > t(v.publishAt!, 'publishAt'))
    .sort((a, b) => t(a.publishAt!, 'publishAt') - t(b.publishAt!, 'publishAt') || b.number - a.number);
  const out: Interval[] = [];
  for (let i = 0; i < list.length; i++) {
    const v = list[i]!;
    const from = t(v.publishAt!, 'publishAt');
    // 同じ公開日時なら版番号の大きいほうが優先（小さいほうは一瞬も公開されない）
    if (i > 0 && t(list[i - 1]!.publishAt!, 'publishAt') === from) continue;
    const nextFrom = list.slice(i + 1).map((x) => t(x.publishAt!, 'publishAt')).find((x) => x > from);
    const own = v.unpublishAt ? t(v.unpublishAt, 'unpublishAt') : undefined;
    const end = own !== undefined && (nextFrom === undefined || own < nextFrom) ? own : nextFrom;
    out.push({ versionId: v.id, number: v.number, from: iso(from), to: end === undefined ? null : iso(end) });
  }
  return out;
}

/** at に公開されている版（無ければ null）。 */
export function liveVersion(versions: readonly Version[], at: string): Version | null {
  const now = t(at, 'at');
  const hit = timeline(versions).find((i) => t(i.from, 'from') <= now && (i.to === null || now < t(i.to, 'to')));
  return hit ? versions.find((v) => v.id === hit.versionId)! : null;
}

/** 予約の矛盾。now を渡すと、承認されないまま公開日時が来た版（公開されずに残っている）も報告する。 */
export function validateSchedule(versions: readonly Version[], now?: string): Issue[] {
  check(versions);
  const out: Issue[] = [];
  const ap = approved(versions);
  const byTime = new Map<number, Version[]>();
  for (const v of ap) (byTime.get(t(v.publishAt!, 'publishAt')) ?? byTime.set(t(v.publishAt!, 'publishAt'), []).get(t(v.publishAt!, 'publishAt'))!).push(v);
  for (const [, g] of byTime) if (g.length > 1) out.push({ code: 'same_publish_time', versionIds: g.map((v) => v.id).sort(), message: '同じ公開日時の承認済みの版が複数あります' });
  for (const v of ap) if (v.unpublishAt && t(v.unpublishAt, 'unpublishAt') <= t(v.publishAt!, 'publishAt')) out.push({ code: 'unpublish_before_publish', versionIds: [v.id], message: `版 ${v.number}: 非公開の日時が公開の日時以前です` });
  const tl = timeline(versions);
  tl.forEach((i, k) => { if (i.to !== null && !tl[k + 1]) out.push({ code: 'gap_after_unpublish', versionIds: [i.versionId], message: `版 ${i.number}: ${i.to} 以降に公開される版がありません` }); else if (i.to !== null && t(tl[k + 1]!.from, 'from') > t(i.to, 'to')) out.push({ code: 'gap_after_unpublish', versionIds: [i.versionId], message: `版 ${i.number}: ${i.to} から ${tl[k + 1]!.from} まで公開される版がありません` }); });
  if (now !== undefined) {
    const n = t(now, 'now');
    for (const v of versions) if (v.status !== 'approved' && v.publishAt && t(v.publishAt, 'publishAt') <= n) out.push({ code: 'publish_without_approval', versionIds: [v.id], message: `版 ${v.number}: 公開日時を過ぎましたが承認されていません` });
  }
  return out.sort((a, b) => a.code.localeCompare(b.code) || a.versionIds.join().localeCompare(b.versionIds.join()));
}

/** 項目の差分（追加・削除・変更）。値は JSON として比べる。 */
export function diffFields(a: Record<string, unknown>, b: Record<string, unknown>): { added: string[]; removed: string[]; changed: { field: string; from: unknown; to: unknown }[] } {
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  const added: string[] = []; const removed: string[] = []; const changed: { field: string; from: unknown; to: unknown }[] = [];
  for (const k of keys) {
    if (!(k in a)) added.push(k);
    else if (!(k in b)) removed.push(k);
    else if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) changed.push({ field: k, from: a[k], to: b[k] });
  }
  return { added, removed, changed };
}

/** 必須項目の入力状況。null・undefined・空文字・空白だけ・空配列は未入力。0 と false は入力済み。 */
export function completeness(fields: Record<string, unknown>, required: readonly string[]): { missing: string[]; filled: number; total: number; percent: number } {
  const empty = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);
  const missing = required.filter((k) => empty(fields[k]));
  const total = required.length;
  return { missing, filled: total - missing.length, total, percent: total === 0 ? 100 : Math.floor(((total - missing.length) * 100) / total) };
}
