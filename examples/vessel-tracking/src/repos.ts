import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'analyst';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'analyst', rolePriority: ['admin', 'analyst'] });
