import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'manager' | 'supervisor';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'supervisor', rolePriority: ['manager', 'supervisor'] });
