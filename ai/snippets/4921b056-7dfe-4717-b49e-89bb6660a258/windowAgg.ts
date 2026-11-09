/**
 * イベントの時間窓集計（ログ・メトリクスの取り込み）。イベント時刻で固定長の窓（タンブリング）に集計し、遅れて届いた分と重複を扱う。
 * - ウォーターマーク = これまでに見たイベント時刻の最大 − 許容する遅れ(lateness)。窓の終わりがウォーターマーク以下になったら、その窓を確定して出す
 * - 確定済みの窓に属するイベントは late（遅れすぎ）として別に返す。捨てずに、後で補正（再処理）できる
 * - 同じ id のイベントは 1 回だけ数える（at-least-once の配送や再送で重複する）。重複の判定は未確定の窓の中だけ（確定した窓のイベントは late になる）
 * - 状態（process の結果の state）は JSON にして保存でき、バッチをまたいで引き継げる。到着順に処理する（到着順で late の判定が変わる）
 * 窓は UTC のエポックからの固定幅（windowMs）で切る。日本時間の日・時で切るなら offsetMs に +9 時間を渡す。時刻は ISO 8601（タイムゾーン付き）。
 */
export type Event = { id: string; at: string; key: string; value: number };
export type Acc = { key: string; start: number; end: number; count: number; sum: number; min: number; max: number; ids: string[] };
export type State = { watermark: number | null; open: Record<string, Acc> };
export type Closed = Omit<Acc, 'ids'>;
export type Options = { windowMs: number; latenessMs: number; offsetMs?: number };
export type Result = { state: State; closed: Closed[]; late: Event[]; duplicates: Event[]; invalid: { event: Event; reason: string }[] };

export const emptyState = (): State => ({ watermark: null, open: {} });

function checkOptions(o: Options): void {
  if (!Number.isSafeInteger(o.windowMs) || o.windowMs < 1) throw new RangeError('windowMs must be a positive integer');
  if (!Number.isSafeInteger(o.latenessMs) || o.latenessMs < 0) throw new RangeError('latenessMs must be a non-negative integer');
  if (o.offsetMs !== undefined && !Number.isSafeInteger(o.offsetMs)) throw new RangeError('offsetMs must be an integer');
}
/** t を含む窓の開始（エポック ms）。 */
export function windowStart(t: number, o: Pick<Options, 'windowMs' | 'offsetMs'>): number {
  const off = o.offsetMs ?? 0;
  return Math.floor((t + off) / o.windowMs) * o.windowMs - off;
}
const toMs = (s: string) => (/(?:Z|[+-]\d{2}:?\d{2})$/.test(s) ? Date.parse(s) : NaN);
const toClosed = ({ ids: _ids, ...rest }: Acc): Closed => rest;
const order = (a: Closed, b: Closed) => a.start - b.start || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

/** イベントを到着順に処理する。state は書き換えず、新しい state を返す。 */
export function process(state: State, events: readonly Event[], o: Options): Result {
  checkOptions(o);
  const open: Record<string, Acc> = {};
  for (const [k, v] of Object.entries(state.open)) open[k] = { ...v, ids: [...v.ids] };
  let watermark = state.watermark;
  const closed: Closed[] = []; const late: Event[] = []; const duplicates: Event[] = []; const invalid: Result['invalid'] = [];
  const closeUpTo = () => {
    if (watermark === null) return;
    for (const [k, a] of Object.entries(open)) if (a.end <= watermark) { closed.push(toClosed(a)); delete open[k]; }
  };
  for (const e of events) {
    const t = toMs(e.at);
    if (Number.isNaN(t)) { invalid.push({ event: e, reason: 'at must be ISO 8601 with a time zone' }); continue; }
    if (!Number.isFinite(e.value)) { invalid.push({ event: e, reason: 'value must be a finite number' }); continue; }
    const start = windowStart(t, o);
    const end = start + o.windowMs;
    if (watermark !== null && end <= watermark) { late.push(e); continue; } // 窓はすでに確定した
    const slot = `${e.key}\u0000${start}`;
    const acc = open[slot];
    if (acc?.ids.includes(e.id)) { duplicates.push(e); }
    else if (acc) { acc.count++; acc.sum += e.value; acc.min = Math.min(acc.min, e.value); acc.max = Math.max(acc.max, e.value); acc.ids.push(e.id); }
    else open[slot] = { key: e.key, start, end, count: 1, sum: e.value, min: e.value, max: e.value, ids: [e.id] };
    // ウォーターマークはイベント時刻の最大から遅れの許容を引いた値（受理したイベントだけで進める）
    const w = t - o.latenessMs;
    if (watermark === null || w > watermark) { watermark = w; closeUpTo(); }
  }
  closed.sort(order);
  return { state: { watermark, open }, closed, late, duplicates, invalid };
}

/** ストリームの終わり: 未確定の窓をすべて確定する。 */
export function flush(state: State): { state: State; closed: Closed[] } {
  const closed = Object.values(state.open).map(toClosed).sort(order);
  return { state: { watermark: state.watermark, open: {} }, closed };
}
