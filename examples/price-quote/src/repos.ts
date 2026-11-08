import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'buyer' | 'appraiser' | 'approver';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'appraiser', rolePriority: ['admin', 'approver', 'buyer', 'appraiser'] });
