import type { DatabaseSync } from 'node:sqlite';
import { sqliteUserStore } from './lib/sqliteUserStore';

export type Role = 'admin' | 'teacher' | 'guardian';
export const userStore = (db: DatabaseSync) => sqliteUserStore(db, { defaultRole: 'guardian', rolePriority: ['admin', 'teacher', 'guardian'] });
