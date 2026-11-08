import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'accounting' | 'approver' | 'clerk';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'clerk', rolePriority: ['admin', 'accounting', 'approver', 'clerk'] });
