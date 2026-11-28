/**
 * リフレッシュトークンのローテーション（使い捨て・盗用検知）。使うたびに新しいトークンへ交換し、
 * 使用済みのトークンが再び使われたら、盗まれたとみなして同じ系列（family）をすべて失効させる。
 * 通信の再試行による「二重送信」は猶予時間内なら同じ結果を返して救う。保存するのは SHA-256 ハッシュだけ。Node.js 専用（node:crypto）。
 */
import { createHash, randomBytes } from 'node:crypto';

export type TokenRow = { hash: string; familyId: string; userId: string; expiresAt: number; usedAt: number | null; replacedBy: string | null; revoked: boolean };
export interface TokenStore {
  get(hash: string): TokenRow | undefined;
  put(row: TokenRow): void;
  /** 同じ系列の全トークンを失効 */
  revokeFamily(familyId: string): void;
}
export class MemoryTokenStore implements TokenStore {
  readonly rows = new Map<string, TokenRow>();
  get(hash: string) { return this.rows.get(hash); }
  put(row: TokenRow) { this.rows.set(row.hash, row); }
  revokeFamily(familyId: string) { for (const r of this.rows.values()) if (r.familyId === familyId) r.revoked = true; }
}

export type RotateResult =
  | { ok: true; token: string; userId: string; expiresAt: number }
  | { ok: false; reason: 'unknown' | 'expired' | 'revoked' | 'replayed' | 'reuse_detected' };

const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');

export class RefreshTokens {
  /** ttlMs: トークンの有効期間（既定 30 日）。graceMs: 使用済みトークンの再送を許す猶予（既定 10 秒） */
  constructor(private readonly store: TokenStore, private readonly o: { ttlMs?: number; graceMs?: number; now?: () => number } = {}) {}
  private now() { return (this.o.now ?? Date.now)(); }

  /** ログイン時に新しい系列を始める */
  issue(userId: string): { token: string; expiresAt: number } {
    return this.create(userId, newToken().slice(0, 16));
  }
  private create(userId: string, familyId: string) {
    const token = newToken();
    const expiresAt = this.now() + (this.o.ttlMs ?? 30 * 86_400_000);
    this.store.put({ hash: sha(token), familyId, userId, expiresAt, usedAt: null, replacedBy: null, revoked: false });
    return { token, expiresAt };
  }

  rotate(token: string): RotateResult {
    const row = this.store.get(sha(token));
    if (!row) return { ok: false, reason: 'unknown' };
    if (row.revoked) return { ok: false, reason: 'revoked' };
    const now = this.now();
    if (row.expiresAt <= now) return { ok: false, reason: 'expired' };
    if (row.usedAt !== null) {
      // 猶予内の再送（通信の再試行など）: 新しいトークンは平文を持たないので渡し直せない。失敗させるが、系列は失効させない
      if (now - row.usedAt <= (this.o.graceMs ?? 10_000)) return { ok: false, reason: 'replayed' };
      this.store.revokeFamily(row.familyId); // 使用済みの再利用 = 盗用の疑い
      return { ok: false, reason: 'reuse_detected' };
    }
    row.usedAt = now;
    const next = this.create(row.userId, row.familyId);
    row.replacedBy = sha(next.token);
    this.store.put(row);
    return { ok: true, token: next.token, userId: row.userId, expiresAt: next.expiresAt };
  }

  /** ログアウト: そのトークンの系列を失効 */
  revoke(token: string): boolean {
    const row = this.store.get(sha(token));
    if (!row) return false;
    this.store.revokeFamily(row.familyId);
    return true;
  }
}
