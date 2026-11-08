import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'manager' | 'agent';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'agent', rolePriority: ['admin', 'manager', 'agent'] });
