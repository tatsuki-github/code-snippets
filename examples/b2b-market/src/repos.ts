import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'member';
/** ユーザー作成と同じトランザクションで組織に所属させる。 */
export const userStore = (db: DatabaseSync) =>
  sqliteUserStore<string | undefined>(db, {
    defaultRole: 'member', rolePriority: ['admin', 'member'],
    onCreate: (d, userId, orgId) => { if (orgId) d.prepare('INSERT INTO memberships (user_id, org_id) VALUES (?, ?)').run(userId, orgId); },
  });

export type Org = { id: string; kind: 'brand' | 'retailer' | 'operator'; name: string; creditLimit: number; payMonthsAfter: number; payDay: number; commissionBp: number; status: 'active' | 'suspended'; invoiceRegNo: string | null };
type OrgRow = { id: string; kind: Org['kind']; name: string; credit_limit: number; pay_months_after: number; pay_day: number; commission_bp: number; status: Org['status']; invoice_reg_no: string | null };
export const toOrg = (r: OrgRow): Org => ({ id: r.id, kind: r.kind, name: r.name, creditLimit: r.credit_limit, payMonthsAfter: r.pay_months_after, payDay: r.pay_day, commissionBp: r.commission_bp, status: r.status, invoiceRegNo: r.invoice_reg_no });
export const orgOfUser = (db: DatabaseSync, userId: number): Org | null => {
  const r = db.prepare('SELECT o.* FROM organizations o JOIN memberships m ON m.org_id = o.id WHERE m.user_id = ?').get(userId) as OrgRow | undefined;
  return r ? toOrg(r) : null;
};
export const getOrg = (db: DatabaseSync, id: string): Org | null => {
  const r = db.prepare('SELECT * FROM organizations WHERE id = ?').get(id) as OrgRow | undefined;
  return r ? toOrg(r) : null;
};
