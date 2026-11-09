import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'manager' | 'learner';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'learner', rolePriority: ['admin', 'manager', 'learner'] });
