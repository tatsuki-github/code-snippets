/**
 * オンライン状態（プレゼンス）とハートビートの死活監視。チャットの「オンライン」表示、IoT デバイスの生存確認、
 * ワーカーの稼働監視に。最後の通信時刻から online / away / offline を判定し、状態が変わったときのイベントを返す。外部ライブラリ不要。
 */
export type PresenceStatus = 'online' | 'away' | 'offline';
export type PresenceEvent = { id: string; from: PresenceStatus; to: PresenceStatus; at: number };
type Row = { lastSeen: number; lastActive: number; status: PresenceStatus; meta?: unknown };

export class PresenceTracker {
  private readonly rows = new Map<string, Row>();
  /**
   * awayAfterMs: 操作がなくなってから「離席」にするまで、offlineAfterMs: 通信が途絶えてから「オフライン」にするまで。
   * 通常はハートビートの間隔の 2〜3 倍にして、一時的な遅れでちらつかないようにする。
   */
  constructor(private readonly o: { awayAfterMs: number; offlineAfterMs: number }) {
    if (!(o.awayAfterMs > 0) || !(o.offlineAfterMs > 0)) throw new RangeError('時間は正の数にしてください');
  }
  private compute(r: Row, now: number): PresenceStatus {
    if (now - r.lastSeen >= this.o.offlineAfterMs) return 'offline';
    if (now - r.lastActive >= this.o.awayAfterMs) return 'away';
    return 'online';
  }
  /** 通信（ハートビート）を受けた。active: 利用者が実際に操作している（false ならバックグラウンドの生存通知だけ） */
  heartbeat(id: string, now: number, opts: { active?: boolean; meta?: unknown } = {}): PresenceEvent | null {
    const prev = this.rows.get(id);
    const row: Row = { lastSeen: now, lastActive: opts.active === false ? prev?.lastActive ?? now : now, status: prev?.status ?? 'offline', meta: opts.meta ?? prev?.meta };
    const next = this.compute(row, now);
    const ev = row.status !== next ? { id, from: row.status, to: next, at: now } : null;
    row.status = next;
    this.rows.set(id, row);
    return ev;
  }
  /** 明示的な切断（ログアウト・ページを閉じた） */
  disconnect(id: string, now: number): PresenceEvent | null {
    const r = this.rows.get(id);
    if (!r || r.status === 'offline') return null;
    const ev = { id, from: r.status, to: 'offline' as const, at: now };
    r.status = 'offline';
    r.lastSeen = -Infinity;
    return ev;
  }
  /** 定期的に呼ぶ。時間の経過で状態が変わった分（通信が途絶えた・離席した）を返す */
  sweep(now: number): PresenceEvent[] {
    const out: PresenceEvent[] = [];
    for (const [id, r] of this.rows) {
      const next = this.compute(r, now);
      if (next !== r.status) { out.push({ id, from: r.status, to: next, at: now }); r.status = next; }
    }
    return out;
  }
  status(id: string, now: number): PresenceStatus {
    const r = this.rows.get(id);
    return r ? this.compute(r, now) : 'offline';
  }
  list(now: number, status?: PresenceStatus): { id: string; status: PresenceStatus; lastSeen: number; meta?: unknown }[] {
    return [...this.rows].map(([id, r]) => ({ id, status: this.compute(r, now), lastSeen: r.lastSeen, meta: r.meta })).filter((x) => !status || x.status === status);
  }
  /** 長く offline の記録を捨てる（メモリの肥大を防ぐ） */
  forgetOlderThan(ms: number, now: number): number {
    let n = 0;
    for (const [id, r] of this.rows) if (r.status === 'offline' && now - r.lastSeen > ms) { this.rows.delete(id); n++; }
    return n;
  }
}
