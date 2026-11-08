import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'accountant' | 'approver';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'accountant', rolePriority: ['admin', 'approver', 'accountant'] });
