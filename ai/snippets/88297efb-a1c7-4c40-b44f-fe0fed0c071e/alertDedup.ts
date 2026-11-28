/**
 * アラートの重複抑制と集約（アラート疲れの防止）。同じ原因のアラートを指紋（fingerprint）でまとめ、
 * 最初の 1 回だけ通知し、続く同じアラートは数だけ数える。一定数・一定時間続いたら再通知（エスカレーション）、
 * 静かになったら解決として閉じる。外部ライブラリ不要。
 */
export type AlertAction = 'notify' | 'suppress' | 'escalate' | 'reopen';
export type AlertState = { fingerprint: string; firstAt: number; lastAt: number; count: number; notifiedAt: number; escalations: number; severity: string };
export type AlertInput = { fingerprint: string; at: number; severity?: string };

const RANK: Record<string, number> = { info: 0, warning: 1, error: 2, critical: 3 };

export class AlertDeduper {
  private readonly open = new Map<string, AlertState>();
  /**
   * resolveAfterMs: この時間アラートが来なければ解決とみなす（既定 30 分）
   * renotifyEveryMs: 続いている間、この間隔で再通知する（既定 1 時間。0 なら再通知しない）
   * escalateAtCount: 回数がこの数に達したら一度だけ escalate（既定なし）
   */
  constructor(private readonly o: { resolveAfterMs?: number; renotifyEveryMs?: number; escalateAtCount?: number } = {}) {}
  /** アラートを受け取り、通知すべきかを返す。深刻度が上がったときは、抑制中でも通知する */
  receive(a: AlertInput): { action: AlertAction; state: AlertState } {
    const resolveAfter = this.o.resolveAfterMs ?? 30 * 60_000;
    const cur = this.open.get(a.fingerprint);
    const severity = a.severity ?? 'error';
    if (!cur || a.at - cur.lastAt >= resolveAfter) {
      const state = { fingerprint: a.fingerprint, firstAt: a.at, lastAt: a.at, count: 1, notifiedAt: a.at, escalations: 0, severity };
      this.open.set(a.fingerprint, state);
      return { action: cur ? 'reopen' : 'notify', state };
    }
    cur.lastAt = a.at;
    cur.count++;
    if ((RANK[severity] ?? 0) > (RANK[cur.severity] ?? 0)) {
      cur.severity = severity;
      cur.notifiedAt = a.at;
      return { action: 'escalate', state: cur };
    }
    if (this.o.escalateAtCount && cur.count >= this.o.escalateAtCount && cur.escalations === 0) {
      cur.escalations = 1;
      cur.notifiedAt = a.at;
      return { action: 'escalate', state: cur };
    }
    const every = this.o.renotifyEveryMs ?? 3_600_000;
    if (every > 0 && a.at - cur.notifiedAt >= every) {
      cur.notifiedAt = a.at;
      return { action: 'notify', state: cur };
    }
    return { action: 'suppress', state: cur };
  }
  /** 一定時間来なくなったアラートを解決として閉じ、その一覧を返す（定期的に呼ぶ） */
  sweep(now: number): AlertState[] {
    const resolveAfter = this.o.resolveAfterMs ?? 30 * 60_000;
    const done: AlertState[] = [];
    for (const [k, s] of this.open) if (now - s.lastAt >= resolveAfter) { done.push(s); this.open.delete(k); }
    return done;
  }
  openAlerts(): AlertState[] {
    return [...this.open.values()];
  }
}

/** 指紋の作り方の補助: サービス名・種別・場所など「同じ原因」を決める項目から文字列を作る（UUID と 4 桁以上の数字（ID・ミリ秒）は同一視し、500 のようなステータスコードは区別する） */
export function fingerprintOf(parts: Record<string, string | undefined>): string {
  return Object.keys(parts).sort().filter((k) => parts[k]).map((k) => `${k}=${parts[k]!.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<uuid>').replace(/\d{4,}/g, '#')}`).join('|');
}
