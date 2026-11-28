/**
 * 期限つきの一時権限（Just-In-Time アクセス）。本番データの閲覧・管理者操作などを、理由つきで申請し、
 * 別の人が承認したときだけ、決めた時間だけ付与する。自己承認の禁止・最長時間・緊急時の事後承認（ブレークグラス）・失効・監査の記録を含む。
 * 保存先はメモリ（単一プロセス）。外部ライブラリ不要。
 */
export type GrantStatus = 'pending' | 'approved' | 'denied' | 'revoked' | 'expired';
export type GrantRequest = {
  id: string; userId: string; permission: string; reason: string; requestedAt: number; durationMs: number;
  status: GrantStatus; approver?: string; startsAt?: number; endsAt?: number; emergency?: boolean;
};
export type AuditEntry = { at: number; actor: string; action: string; requestId: string; detail?: string };
export class GrantError extends Error {}

export class TemporaryGrants {
  private readonly requests = new Map<string, GrantRequest>();
  readonly audit: AuditEntry[] = [];
  private seq = 0;
  /** maxDurationMs: 1 回の付与の最長（既定 8 時間）。approvers: 承認できる人（permission ごとの上書きも可） */
  constructor(private readonly o: { maxDurationMs?: number; approvers: (permission: string) => string[]; now?: () => number }) {}
  private now() { return (this.o.now ?? Date.now)(); }
  private log(actor: string, action: string, requestId: string, detail?: string) { this.audit.push({ at: this.now(), actor, action, requestId, detail }); }
  private get(id: string) {
    const r = this.requests.get(id);
    if (!r) throw new GrantError(`申請がありません: ${id}`);
    return r;
  }

  request(userId: string, permission: string, reason: string, durationMs: number): GrantRequest {
    if (reason.trim().length < 10) throw new GrantError('理由は 10 文字以上で具体的に書いてください');
    if (!(durationMs > 0) || durationMs > (this.o.maxDurationMs ?? 8 * 3600_000)) throw new GrantError('期間が最長を超えています');
    const r: GrantRequest = { id: `g${++this.seq}`, userId, permission, reason: reason.trim(), requestedAt: this.now(), durationMs, status: 'pending' };
    this.requests.set(r.id, r);
    this.log(userId, 'request', r.id, `${permission} ${durationMs}ms`);
    return { ...r };
  }
  /** 承認。申請者本人は承認できない。承認した時刻から durationMs の間だけ有効 */
  approve(id: string, approver: string): GrantRequest {
    const r = this.get(id);
    if (r.status !== 'pending') throw new GrantError(`承認待ちではありません（${r.status}）`);
    if (approver === r.userId) throw new GrantError('自分の申請は承認できません');
    if (!this.o.approvers(r.permission).includes(approver)) throw new GrantError('承認の権限がありません');
    r.status = 'approved'; r.approver = approver; r.startsAt = this.now(); r.endsAt = r.startsAt + r.durationMs;
    this.log(approver, 'approve', id);
    return { ...r };
  }
  deny(id: string, approver: string, why = ''): void {
    const r = this.get(id);
    if (r.status !== 'pending') throw new GrantError(`承認待ちではありません（${r.status}）`);
    if (!this.o.approvers(r.permission).includes(approver)) throw new GrantError('承認の権限がありません');
    r.status = 'denied';
    this.log(approver, 'deny', id, why);
  }
  /** 緊急時（ブレークグラス）: 承認を待たずに最大 1 時間だけ付与し、事後に承認者が確認するまで「要確認」として残す */
  breakGlass(userId: string, permission: string, reason: string): GrantRequest {
    if (reason.trim().length < 10) throw new GrantError('理由は 10 文字以上で具体的に書いてください');
    const t = this.now();
    const r: GrantRequest = { id: `g${++this.seq}`, userId, permission, reason: reason.trim(), requestedAt: t, durationMs: 3600_000, status: 'approved', startsAt: t, endsAt: t + 3600_000, emergency: true };
    this.requests.set(r.id, r);
    this.log(userId, 'break-glass', r.id, permission);
    return { ...r };
  }
  /** 事後確認が済んでいない緊急付与（承認者が確認する） */
  pendingReviews(): GrantRequest[] {
    return [...this.requests.values()].filter((r) => r.emergency && !this.audit.some((a) => a.requestId === r.id && a.action === 'review')).map((r) => ({ ...r }));
  }
  review(id: string, reviewer: string, ok: boolean): void {
    const r = this.get(id);
    if (!r.emergency) throw new GrantError('緊急付与ではありません');
    if (reviewer === r.userId || !this.o.approvers(r.permission).includes(reviewer)) throw new GrantError('確認の権限がありません');
    this.log(reviewer, 'review', id, ok ? 'ok' : 'ng');
  }
  revoke(id: string, actor: string): void {
    const r = this.get(id);
    if (r.status !== 'approved') throw new GrantError('付与中ではありません');
    r.status = 'revoked'; r.endsAt = Math.min(r.endsAt ?? this.now(), this.now());
    this.log(actor, 'revoke', id);
  }
  /** いまその権限が有効か（承認済みで、期間内で、失効していない） */
  isActive(userId: string, permission: string): boolean {
    const t = this.now();
    return [...this.requests.values()].some((r) => r.userId === userId && r.permission === permission && r.status === 'approved' && (r.startsAt ?? Infinity) <= t && t < (r.endsAt ?? 0));
  }
  /** 期限が過ぎた付与を expired にして監査へ記録する（定期的に呼ぶ） */
  sweep(): number {
    const t = this.now();
    let n = 0;
    for (const r of this.requests.values()) if (r.status === 'approved' && (r.endsAt ?? 0) <= t) { r.status = 'expired'; this.log('system', 'expire', r.id); n++; }
    return n;
  }
}
