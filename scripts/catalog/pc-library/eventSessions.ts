/**
 * 行動ログの分析: セッション化・ファネル・継続率（コホート）
 *
 * - sessionize: 利用者ごとに時刻順に並べ、無操作が gapMs（既定 30 分）を超えたら別のセッションにする。
 *   日付の変わり目で切る（splitAtMidnight）こともできる。セッションごとの開始・終了・件数・最初と最後のイベント
 * - funnel: 「閲覧 → カート → 購入」のような順番つきの段階を、windowMs 以内に順に通った利用者を数える（段階ごとの到達数と転換率）
 * - retention: 初回の利用日（または期間）でまとめたコホートごとに、N 日後・N 週後に戻ってきた利用者の割合
 * - 時刻はミリ秒か ISO 文字列。日・週の区切りはタイムゾーンのオフセット（既定は日本時間 +9 時間）で決める
 */

export interface Event {
  userId: string;
  /** ミリ秒か ISO 文字列 */
  at: number | string;
  name: string;
}

const ms = (at: number | string) => (typeof at === 'number' ? at : Date.parse(at));
const DAY = 86_400_000;

export interface Session {
  userId: string;
  sessionId: string;
  start: number;
  end: number;
  durationMs: number;
  events: number;
  first: string;
  last: string;
}

function byUser(events: Iterable<Event>): Map<string, { at: number; name: string }[]> {
  const m = new Map<string, { at: number; name: string }[]>();
  for (const e of events) {
    const t = ms(e.at);
    if (!Number.isFinite(t)) throw new RangeError(`時刻が読めません: ${String(e.at)}`);
    const list = m.get(e.userId);
    if (list) list.push({ at: t, name: e.name });
    else m.set(e.userId, [{ at: t, name: e.name }]);
  }
  for (const list of m.values()) list.sort((a, b) => a.at - b.at);
  return m;
}

/** 日付（タイムゾーンのオフセット込み）の通し番号 */
export const dayIndex = (t: number, tzOffsetMin = 540) => Math.floor((t + tzOffsetMin * 60_000) / DAY);

export function sessionize(events: Iterable<Event>, { gapMs = 30 * 60_000, splitAtMidnight = false, tzOffsetMin = 540 }: { gapMs?: number; splitAtMidnight?: boolean; tzOffsetMin?: number } = {}): Session[] {
  const out: Session[] = [];
  for (const [userId, list] of byUser(events)) {
    let cur: Session | null = null;
    let n = 0;
    for (const e of list) {
      const newSession = !cur || e.at - cur.end > gapMs || (splitAtMidnight && dayIndex(e.at, tzOffsetMin) !== dayIndex(cur.end, tzOffsetMin));
      if (newSession) {
        if (cur) out.push(cur);
        cur = { userId, sessionId: `${userId}#${++n}`, start: e.at, end: e.at, durationMs: 0, events: 0, first: e.name, last: e.name };
      }
      cur!.end = e.at;
      cur!.durationMs = cur!.end - cur!.start;
      cur!.events++;
      cur!.last = e.name;
    }
    if (cur) out.push(cur);
  }
  return out.sort((a, b) => a.start - b.start || (a.userId < b.userId ? -1 : 1));
}

export interface FunnelStep {
  label: string;
  /** イベント名か、イベントを判定する関数 */
  match: string | ((name: string) => boolean);
}

/**
 * 段階を順に通った利用者を数える。最初の段階から windowMs 以内に次の段階へ進んだものだけ数える。
 * 利用者ごとに最も先まで進んだ試行を採用する（途中でやり直しても良い）
 */
export function funnel(events: Iterable<Event>, steps: FunnelStep[], { windowMs = 7 * DAY }: { windowMs?: number } = {}) {
  if (steps.length === 0) throw new RangeError('steps is empty');
  const is = (s: FunnelStep, name: string) => (typeof s.match === 'string' ? s.match === name : s.match(name));
  const reached = new Array(steps.length).fill(0);
  for (const list of byUser(events).values()) {
    let best = 0;
    for (let i = 0; i < list.length; i++) {
      if (!is(steps[0]!, list[i]!.name)) continue;
      const start = list[i]!.at;
      let level = 1;
      for (let j = i + 1; j < list.length && level < steps.length; j++) {
        if (list[j]!.at - start > windowMs) break;
        if (is(steps[level]!, list[j]!.name)) level++;
      }
      best = Math.max(best, level);
      if (best === steps.length) break;
    }
    for (let k = 0; k < best; k++) reached[k]++;
  }
  return steps.map((s, i) => ({ label: s.label, users: reached[i] as number, fromPrevious: i === 0 ? 1 : reached[i - 1] ? reached[i] / reached[i - 1] : 0, fromFirst: reached[0] ? reached[i] / reached[0] : 0 }));
}

/**
 * 継続率: 初回の期間（日・週）でコホートに分け、period 単位で何期後に戻ってきたかの割合。
 * 返り値の rates[k] は「k 期後に 1 回でも利用した人 / コホートの人数」（k = 0 は 1）
 */
export function retention(events: Iterable<Event>, { period = 'day', periods = 8, tzOffsetMin = 540, weekStartsOn = 1 }: { period?: 'day' | 'week'; periods?: number; tzOffsetMin?: number; weekStartsOn?: 0 | 1 } = {}) {
  // 1970-01-01 は木曜（dayIndex 0）。週の始まりにそろえる
  const pIndex = (t: number) => {
    const d = dayIndex(t, tzOffsetMin);
    return period === 'day' ? d : Math.floor((d + 4 - weekStartsOn) / 7);
  };
  const label = (p: number) => {
    const d = period === 'day' ? p : p * 7 - 4 + weekStartsOn;
    return new Date(d * DAY).toISOString().slice(0, 10);
  };
  const cohorts = new Map<number, { size: number; active: number[] }>();
  for (const list of byUser(events).values()) {
    const first = pIndex(list[0]!.at);
    const seen = new Set(list.map((e) => pIndex(e.at) - first));
    let c = cohorts.get(first);
    if (!c) cohorts.set(first, (c = { size: 0, active: new Array(periods).fill(0) }));
    c.size++;
    for (const k of seen) if (k < periods) c.active[k]!++;
  }
  return [...cohorts].sort(([a], [b]) => a - b).map(([p, c]) => ({ cohort: label(p), users: c.size, rates: c.active.map((n) => n / c.size) }));
}
