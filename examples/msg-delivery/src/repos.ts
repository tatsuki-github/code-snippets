import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';
import type { MagicRecord, MagicStore } from './lib/magicLink';

export type OrgRole = 'owner' | 'member';
export type AccountRole = 'admin' | 'editor' | 'viewer';
export type Membership = { orgId: string; orgRole: OrgRole; accountRoles: { accountId: string; role: AccountRole }[] };
export type NewMember = { orgId: string; orgRole: OrgRole; accountRoles: { accountId: string; role: AccountRole }[] };

/** ユーザー作成と同じトランザクションで、組織への所属とアカウントのロールを付ける(途中で失敗したら全て戻る)。 */
export const userStore = (db: DatabaseSync) =>
  sqliteUserStore<NewMember | undefined>(db, {
    defaultRole: 'member',
    onCreate: (d, userId, m) => {
      if (!m) return;
      d.prepare('INSERT INTO org_members (user_id, org_id, org_role) VALUES (?, ?, ?)').run(userId, m.orgId, m.orgRole);
      for (const r of m.accountRoles) d.prepare('INSERT INTO account_roles (account_id, user_id, role) VALUES (?, ?, ?)').run(r.accountId, userId, r.role);
    },
  });

export function membershipOf(db: DatabaseSync, userId: number): Membership | null {
  const m = db.prepare("SELECT m.org_id, m.org_role FROM org_members m JOIN orgs o ON o.id = m.org_id WHERE m.user_id = ? AND o.status = 'active'").get(userId) as { org_id: string; org_role: OrgRole } | undefined;
  if (!m) return null;
  const roles = db.prepare('SELECT account_id, role FROM account_roles WHERE user_id = ?').all(userId) as { account_id: string; role: AccountRole }[];
  return { orgId: m.org_id, orgRole: m.org_role, accountRoles: roles.map((r) => ({ accountId: r.account_id, role: r.role })) };
}

/** 招待リンク(magicLink)の保存先。招待の ID と組織を列に持ち、取り出しは DELETE ... RETURNING で 1 回だけ。 */
export function invitationStore(db: DatabaseSync, ctx: { invitedBy: () => number; orgId: () => string; now: () => Date }): MagicStore & { revoke(orgId: string, id: string): boolean } {
  return {
    async put(hash, rec) {
      const org = (rec.payload as { orgId?: string } | undefined)?.orgId ?? ctx.orgId();
      db.prepare('INSERT INTO invitations (token_hash, id, org_id, email, payload, expires_at, invited_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(hash, crypto.randomUUID(), org, rec.email, JSON.stringify(rec.payload ?? {}), rec.expiresAt, ctx.invitedBy(), ctx.now().toISOString());
    },
    async take(hash) {
      const r = db.prepare('DELETE FROM invitations WHERE token_hash = ? RETURNING email, payload, expires_at').get(hash) as { email: string; payload: string; expires_at: number } | undefined;
      return r ? ({ email: r.email, expiresAt: r.expires_at, payload: JSON.parse(r.payload) } satisfies MagicRecord) : null;
    },
    revoke: (orgId, id) => db.prepare('DELETE FROM invitations WHERE id = ? AND org_id = ?').run(id, orgId).changes > 0,
  };
}
