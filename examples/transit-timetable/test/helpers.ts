import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient } from '../src/lib/apiTestKit';

export const PW = 'correct horse battery';
export const jst = (s: string) => new Date(`${s}+09:00`);
export async function world(start = '2026-11-09T09:00:00') {
  let t = jst(start);
  const clock = { set: (s: string) => { t = jst(s); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 10 * 365 * 24 * 3600, now: () => t, log: () => {} });
  built.users.createWithRole('op@x.example.com', await hashPassword(PW), 'operator');
  const op = createTestClient(built.app);
  op.setToken((await op.post('/api/auth/login', { email: 'op@x.example.com', password: PW })).body.accessToken);
  for (const [id, name] of [['A', '駅A'], ['B', '駅B'], ['C', '駅C']]) await op.post('/api/stops', { id, name });
  // 駅A → 駅B → 駅C の便。平日は 23:50 発と 24:20 発(深夜)、5:10 発。休日は 6:00 発と 25:10 発(深夜)
  const csv = (rows: string[]) => 'trip_id,route,days,seq,stop_id,time\n' + rows.join('\n') + '\n';
  const standard = csv([
    'w1,本線,weekday/saturday,1,A,5:10', 'w1,本線,weekday/saturday,2,B,5:20', 'w1,本線,weekday/saturday,3,C,5:35',
    'w2,本線,weekday/saturday,1,A,23:50', 'w2,本線,weekday/saturday,2,B,24:00', 'w2,本線,weekday/saturday,3,C,24:15',
    'w3,本線,weekday/saturday,1,A,24:20', 'w3,本線,weekday/saturday,2,B,24:30', 'w3,本線,weekday/saturday,3,C,24:45',
    'h1,本線,holiday,1,A,6:00', 'h1,本線,holiday,2,B,6:10', 'h1,本線,holiday,3,C,6:25',
    'h2,本線,holiday,1,A,25:10', 'h2,本線,holiday,2,B,25:20', 'h2,本線,holiday,3,C,25:35',
  ]);
  const extras = { csv, standard };
  return { db, ...built, op, clock, ...extras };
}
