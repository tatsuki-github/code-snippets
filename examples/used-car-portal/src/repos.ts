import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'dealer' | 'member';
/** 販売店スタッフは作成と同じトランザクションで販売店に所属させる。一般利用者(member)は自己登録で作られる。 */
export const userStore = (db: DatabaseSync) =>
  sqliteUserStore<string | undefined>(db, {
    defaultRole: 'member', rolePriority: ['admin', 'dealer', 'member'],
    onCreate: (d, userId, dealerId) => { if (dealerId) d.prepare('INSERT INTO dealer_staff (user_id, dealer_id) VALUES (?, ?)').run(userId, dealerId); },
  });
export const dealerOfUser = (db: DatabaseSync, userId: number): string | null =>
  (db.prepare("SELECT s.dealer_id FROM dealer_staff s JOIN dealers d ON d.id = s.dealer_id WHERE s.user_id = ? AND d.status = 'active'").get(userId) as { dealer_id: string } | undefined)?.dealer_id ?? null;
