import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'inspector';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'inspector', rolePriority: ['admin', 'inspector'] });
