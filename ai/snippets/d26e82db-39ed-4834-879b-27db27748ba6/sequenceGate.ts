/**
 * イベントの順序入れ替わり・重複への対策（Webhook・メッセージキュー・オフライン同期）。
 * - OrderedApplier: キーごとに連番の順に適用する。飛んだ番号は待たせ（バッファ）、揃ったらまとめて適用。重複・古いものは捨てる。
 * - acceptIfNewer: 連番ではなく「更新時刻やバージョンが新しいものだけ」採用する（最新の状態だけ要る同期向け）。外部ライブラリ不要。
 */
export type ApplyResult<T> = { applied: T[]; status: 'applied' | 'buffered' | 'duplicate' | 'overflow' };

export class OrderedApplier<T> {
  private readonly next = new Map<string, number>(); // キー → 次に適用する番号
  private readonly buffer = new Map<string, Map<number, T>>();
  /** firstSeq: 各キーの最初の番号（既定 1）、maxBuffered: 1 キーあたりに待たせる最大件数（超えたら overflow） */
  constructor(private readonly o: { firstSeq?: number; maxBuffered?: number } = {}) {}
  /** 1 件受け取り、適用できるようになった分（順番どおり）を返す。apply は適用ごとに呼ばれる */
  handle(key: string, seq: number, payload: T, apply: (p: T, seq: number) => void = () => {}): ApplyResult<T> {
    if (!Number.isInteger(seq)) throw new RangeError('seq は整数にしてください');
    const expected = this.next.get(key) ?? this.o.firstSeq ?? 1;
    if (seq < expected) return { applied: [], status: 'duplicate' };
    const buf = this.buffer.get(key) ?? new Map<number, T>();
    if (seq > expected) {
      if (buf.has(seq)) return { applied: [], status: 'duplicate' };
      if (buf.size >= (this.o.maxBuffered ?? 1000)) return { applied: [], status: 'overflow' }; // 欠番が埋まらない: 呼び出し側で再取得・再同期
      buf.set(seq, payload);
      this.buffer.set(key, buf);
      return { applied: [], status: 'buffered' };
    }
    const applied: T[] = [];
    let cur = expected, item: T | undefined = payload;
    while (item !== undefined) {
      apply(item, cur);
      applied.push(item);
      cur++;
      item = buf.get(cur);
      buf.delete(cur);
    }
    this.next.set(key, cur);
    if (buf.size) this.buffer.set(key, buf);
    else this.buffer.delete(key);
    return { applied, status: 'applied' };
  }
  /** 待たせている欠番（再取得の対象）。キーごとの [次に必要な番号, 待っている番号一覧] */
  gaps(): { key: string; waitingFor: number; buffered: number[] }[] {
    return [...this.buffer].map(([key, b]) => ({ key, waitingFor: this.next.get(key) ?? this.o.firstSeq ?? 1, buffered: [...b.keys()].sort((a, c) => a - c) }));
  }
  /** 欠番を諦めて、バッファの先頭から再開する（取りこぼしを許容する運用向け） */
  skipTo(key: string, apply: (p: T, seq: number) => void = () => {}): T[] {
    const buf = this.buffer.get(key);
    if (!buf?.size) return [];
    const first = Math.min(...buf.keys());
    this.next.set(key, first);
    const payload = buf.get(first)!;
    buf.delete(first);
    return this.handle(key, first, payload, apply).applied;
  }
}

/** 版・更新時刻が新しいものだけ採用する。同じ版は捨てる（冪等）。current は保存済みの最新版 */
export function acceptIfNewer(current: number | null, incoming: number): boolean {
  return current === null || incoming > current;
}
