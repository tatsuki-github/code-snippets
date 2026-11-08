import { sqliteUserStore } from './lib/sqliteUserStore';
import type { DatabaseSync } from 'node:sqlite';

export type Role = 'admin' | 'member';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'member', rolePriority: ['admin', 'member'] });
