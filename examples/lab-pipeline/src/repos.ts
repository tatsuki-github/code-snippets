import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'tech' | 'reviewer' | 'worker';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'tech', rolePriority: ['admin', 'reviewer', 'tech', 'worker'] });
