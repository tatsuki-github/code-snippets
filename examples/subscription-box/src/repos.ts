import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'support';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'support', rolePriority: ['admin', 'support'] });
