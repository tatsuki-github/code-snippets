/**
 * 招待リンク（有効期限・使用回数・メールやドメインの限定・失効）。推測できないトークンを発行し、保存するのはハッシュだけ。
 * 使用は 1 回ずつ原子的に数える。Node.js 専用（node:crypto）。外部ライブラリ不要。
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export type Invite = { id: string; hash: string; createdBy: string; expiresAt: number; maxUses: number; uses: number; revoked: boolean; email?: string; domain?: string; role?: string };
export interface InviteStore {
  get(hash: string): Invite | undefined;
  put(inv: Invite): void;
}
export class MemoryInviteStore implements InviteStore {
  readonly rows = new Map<string, Invite>();
  get(hash: string) { return this.rows.get(hash); }
  put(inv: Invite) { this.rows.set(inv.hash, inv); }
}
export type RedeemResult = { ok: true; invite: Omit<Invite, 'hash'> } | { ok: false; reason: 'unknown' | 'expired' | 'revoked' | 'used_up' | 'email_mismatch' | 'domain_mismatch' };

const sha = (t: string) => createHash('sha256').update(t).digest('hex');

export class InviteService {
  constructor(private readonly store: InviteStore, private readonly now: () => number = Date.now) {}
  /** 発行。返す token は 1 度だけ表示して、保存はしない（URL に載せる）。email を指定すると本人だけが使える */
  create(o: { createdBy: string; ttlMs: number; maxUses?: number; email?: string; domain?: string; role?: string }): { token: string; invite: Omit<Invite, 'hash'> } {
    if (!(o.ttlMs > 0)) throw new RangeError('ttlMs は正の数にしてください');
    const maxUses = o.maxUses ?? 1;
    if (!Number.isInteger(maxUses) || maxUses < 1) throw new RangeError('maxUses は 1 以上の整数にしてください');
    const token = randomBytes(24).toString('base64url');
    const { hash, ...invite } = { id: randomBytes(6).toString('hex'), hash: sha(token), createdBy: o.createdBy, expiresAt: this.now() + o.ttlMs, maxUses, uses: 0, revoked: false, email: o.email?.toLowerCase(), domain: o.domain?.toLowerCase(), role: o.role };
    this.store.put({ ...invite, hash });
    return { token, invite };
  }
  /** 検査だけ（使用回数は増やさない）。登録画面の表示前の確認に */
  peek(token: string, email?: string): RedeemResult {
    const inv = this.store.get(sha(token));
    return inv ? this.verify(inv, email) : { ok: false, reason: 'unknown' };
  }
  /** 使用する（回数を 1 増やす）。保存側は同じ検査と加算を原子的に行うこと（DB では UPDATE ... WHERE uses < max_uses） */
  redeem(token: string, email?: string): RedeemResult {
    const inv = this.store.get(sha(token));
    if (!inv) return { ok: false, reason: 'unknown' };
    const r = this.verify(inv, email);
    if (!r.ok) return r;
    inv.uses++;
    this.store.put(inv);
    const { hash, ...rest } = inv;
    void hash;
    return { ok: true, invite: rest };
  }
  revoke(id: string): boolean {
    for (const inv of (this.store as MemoryInviteStore).rows?.values?.() ?? []) if (inv.id === id) { inv.revoked = true; this.store.put(inv); return true; }
    return false;
  }
  private verify(inv: Invite, email?: string): RedeemResult {
    if (inv.revoked) return { ok: false, reason: 'revoked' };
    if (inv.expiresAt <= this.now()) return { ok: false, reason: 'expired' };
    if (inv.uses >= inv.maxUses) return { ok: false, reason: 'used_up' };
    if (inv.email && (email ?? '').toLowerCase() !== inv.email) return { ok: false, reason: 'email_mismatch' };
    if (inv.domain && !(email ?? '').toLowerCase().endsWith(`@${inv.domain}`)) return { ok: false, reason: 'domain_mismatch' };
    const { hash, ...rest } = inv;
    void hash;
    return { ok: true, invite: rest };
  }
}
/** 定数時間の文字列比較（トークンやハッシュの比較に） */
export const safeEqual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
