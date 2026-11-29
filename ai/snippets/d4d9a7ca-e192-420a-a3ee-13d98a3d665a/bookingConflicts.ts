/**
 * 予約の重複（ダブルブッキング）の検出。会議室・教室・座席・機材・車両などの資源ごとに、時間帯の重なりと同時利用数を検査する。外部ライブラリ不要。
 * 時刻は数値（ミリ秒・分など、単位は呼び出し側で統一）。時間帯は「開始以上・終了未満」で、終了と次の開始が同じなら重ならない。
 * 後片付けや移動の時間（buffer）は、終了の後ろに足して占有とみなす。資源ごとに同時に使える数（capacity、既定 1）を超えた期間と、その関わった予約を返す。
 */
export class BookingError extends Error {}
const fail = (m: string): never => { throw new BookingError(m); };

export type Booking = { id: string; resource: string; start: number; end: number };
export type Overbooked = { resource: string; start: number; end: number; ids: string[] };
export type ConflictOptions = { /** 終了後に占有とみなす時間（後片付け・移動）。既定 0。 */ buffer?: number; /** 資源ごとの同時利用数。数値なら全資源共通。既定 1。 */ capacity?: number | Readonly<Record<string, number>> };

function validate(bookings: readonly Booking[], o: ConflictOptions) {
  const buffer = o.buffer ?? 0;
  if (!Number.isFinite(buffer) || buffer < 0) fail('buffer は 0 以上の数で指定してください');
  const ids = new Set<string>();
  for (const b of bookings) {
    if (!b.id || ids.has(b.id)) fail(`予約 ID が空か重複しています: ${b.id}`);
    ids.add(b.id);
    if (!b.resource || !Number.isFinite(b.start) || !Number.isFinite(b.end) || b.end <= b.start) fail(`予約 ${b.id} の資源または時間帯が不正です（終了は開始より後）`);
  }
  const capacityOf = (resource: string) => {
    const c = typeof o.capacity === 'number' ? o.capacity : (o.capacity?.[resource] ?? 1);
    return Number.isInteger(c) && c >= 1 ? c : fail(`同時利用数は 1 以上の整数で指定してください: ${resource}`);
  };
  return { buffer, capacityOf };
}

/** 同時利用数を超えている期間を、資源ごと・期間ごとに返す（開始順）。 */
export function findOverbooked(bookings: readonly Booking[], o: ConflictOptions = {}): Overbooked[] {
  const { buffer, capacityOf } = validate(bookings, o);
  const byResource = new Map<string, Booking[]>();
  for (const b of bookings) (byResource.get(b.resource) ?? byResource.set(b.resource, []).get(b.resource)!).push(b);
  const out: Overbooked[] = [];
  for (const [resource, list] of byResource) {
    const capacity = capacityOf(resource);
    const events = list.flatMap((b) => [{ t: b.start, delta: 1, id: b.id }, { t: b.end + buffer, delta: -1, id: b.id }])
      .sort((a, b) => a.t - b.t || a.delta - b.delta); // 同時刻は終了（-1）を先に処理する
    const active = new Set<string>();
    let current: Overbooked | null = null;
    for (const e of events) {
      if (e.delta === 1) active.add(e.id); else active.delete(e.id);
      if (active.size > capacity) {
        if (!current) current = { resource, start: e.t, end: e.t, ids: [] };
        for (const id of active) if (!current.ids.includes(id)) current.ids.push(id);
      } else if (current) {
        current.end = e.t;
        current.ids.sort();
        out.push(current);
        current = null;
      }
    }
  }
  return out.sort((a, b) => a.start - b.start || a.resource.localeCompare(b.resource));
}

/** 新しい予約を入れられるか。既存の予約どうしの重複は無視し、新しい予約が関わる重複だけを見る。 */
export function canBook(existing: readonly Booking[], candidate: Booking, o: ConflictOptions = {}): { ok: boolean; conflictsWith: string[] } {
  const hit = findOverbooked([...existing, candidate], o).filter((p) => p.ids.includes(candidate.id));
  const conflictsWith = [...new Set(hit.flatMap((p) => p.ids).filter((id) => id !== candidate.id))].sort();
  return { ok: hit.length === 0, conflictsWith };
}
