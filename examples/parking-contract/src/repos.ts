import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'staff';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'staff', rolePriority: ['admin', 'staff'] });
