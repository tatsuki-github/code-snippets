import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = __ROLE_UNION__;
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: '__DEFAULT_ROLE__', rolePriority: [__ROLE_LIST__] });
