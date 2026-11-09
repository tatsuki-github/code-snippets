import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'member';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'member', rolePriority: ['admin', 'member'] });
