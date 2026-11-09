import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'reader';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'reader', rolePriority: ['admin', 'reader'] });
