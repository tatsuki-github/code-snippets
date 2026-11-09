import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'operator';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'operator', rolePriority: ['admin', 'operator'] });
