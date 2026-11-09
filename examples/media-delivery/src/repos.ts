import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'viewer';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'viewer', rolePriority: ['admin', 'viewer'] });
