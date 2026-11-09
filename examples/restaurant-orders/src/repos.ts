import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'manager' | 'waiter';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'waiter', rolePriority: ['manager', 'waiter'] });
