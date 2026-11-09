import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'employee' | 'approver' | 'accounting' | 'admin';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'admin', rolePriority: ['employee', 'approver', 'accounting', 'admin'] });
