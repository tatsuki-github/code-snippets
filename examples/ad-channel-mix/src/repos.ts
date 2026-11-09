import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'marketer';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'marketer', rolePriority: ['admin', 'marketer'] });
