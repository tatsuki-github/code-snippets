import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'member';
/** 運営(admin)は店舗に属さない。店舗のスタッフ(member)は作成と同じトランザクションで店舗に所属させる。 */
export const userStore = (db: DatabaseSync) =>
  sqliteUserStore<string | undefined>(db, {
    defaultRole: 'member', rolePriority: ['admin', 'member'],
    onCreate: (d, userId, shopId) => { if (shopId) d.prepare('INSERT INTO memberships (user_id, shop_id) VALUES (?, ?)').run(userId, shopId); },
  });
export const shopOfUser = (db: DatabaseSync, userId: number): string | null => (db.prepare('SELECT m.shop_id FROM memberships m JOIN shops s ON s.id = m.shop_id WHERE m.user_id = ? AND s.status = \'active\'').get(userId) as { shop_id: string } | undefined)?.shop_id ?? null;
