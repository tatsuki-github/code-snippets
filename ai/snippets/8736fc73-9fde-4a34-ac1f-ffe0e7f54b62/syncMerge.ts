/**
 * オフライン同期のマージ（複数の端末が別々に編集したレコードの競合解決）。外部ライブラリ不要。
 * - HLC（ハイブリッド論理時計）: 端末の時計がずれていても、因果の順序を保つタイムスタンプ
 * - mergeRecords: 項目ごとの Last-Write-Wins（削除は墓石 tombstone で伝える）
 * - threeWayMerge: 共通の祖先（base）から、双方の変更を項目ごとに統合し、同じ項目を別の値にした競合を返す
 */
export type Hlc = { wall: number; counter: number; node: string };
export const hlcCompare = (a: Hlc, b: Hlc) => a.wall - b.wall || a.counter - b.counter || (a.node < b.node ? -1 : a.node > b.node ? 1 : 0);
export const hlcString = (h: Hlc) => `${String(h.wall).padStart(15, '0')}-${String(h.counter).padStart(5, '0')}-${h.node}`;

/** 端末ごとの時計。send: 自分の更新に付ける時刻、receive: 他端末から届いた時刻を取り込む */
export class HlcClock {
  private last: Hlc;
  constructor(readonly node: string, private readonly now: () => number = Date.now) {
    if (!node) throw new Error('node が空です');
    this.last = { wall: 0, counter: 0, node };
  }
  send(): Hlc {
    const wall = Math.max(this.now(), this.last.wall);
    this.last = { wall, counter: wall === this.last.wall ? this.last.counter + 1 : 0, node: this.node };
    return this.last;
  }
  receive(remote: Hlc): Hlc {
    const wall = Math.max(this.now(), this.last.wall, remote.wall);
    const counter = wall === this.last.wall && wall === remote.wall ? Math.max(this.last.counter, remote.counter) + 1 : wall === this.last.wall ? this.last.counter + 1 : wall === remote.wall ? remote.counter + 1 : 0;
    this.last = { wall, counter, node: this.node };
    return this.last;
  }
}

export type Field = { value: unknown; at: Hlc; deleted?: boolean };
export type SyncRecord = Record<string, Field>;
/** 項目ごとに新しい方を採用する。どの順序・何回マージしても同じ結果になる（可換・冪等） */
export function mergeRecords(a: SyncRecord, b: SyncRecord): SyncRecord {
  const out: SyncRecord = { ...a };
  for (const [k, f] of Object.entries(b)) {
    const cur = out[k];
    if (!cur || hlcCompare(f.at, cur.at) > 0) out[k] = f;
  }
  return out;
}
/** 墓石を除いた、画面に出す値 */
export function visibleValues(r: SyncRecord): Record<string, unknown> {
  return Object.fromEntries(Object.entries(r).filter(([, f]) => !f.deleted).map(([k, f]) => [k, f.value]));
}

export type Conflict = { field: string; base: unknown; local: unknown; remote: unknown };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/**
 * 3 点マージ。base からの変更を項目ごとに比べ、片方だけ変えた項目はそれを採用、同じ値に変えたなら採用、
 * 別の値に変えたら競合として返す（merged には prefer 側の値を入れておく）。
 */
export function threeWayMerge(base: Record<string, unknown>, local: Record<string, unknown>, remote: Record<string, unknown>, prefer: 'local' | 'remote' = 'remote') {
  const merged: Record<string, unknown> = {};
  const conflicts: Conflict[] = [];
  for (const k of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) {
    const [b, l, r] = [base[k], local[k], remote[k]];
    const pick = same(l, b) ? r : same(r, b) ? l : same(l, r) ? l : (conflicts.push({ field: k, base: b, local: l, remote: r }), prefer === 'local' ? l : r);
    if (pick !== undefined) merged[k] = pick;
  }
  return { merged, conflicts };
}
