import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';

export const PW = 'correct horse battery';
export async function setup(o: { now?: () => Date; rate?: { global?: number; shared?: number } } = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), now: o.now, log: () => {}, rate: { global: 100_000, ...o.rate } });
  const client = () => createTestClient(built.app);
  const addUser = async (email: string, role: 'admin' | 'member' = 'member') => void built.users.createWithRole(email, await hashPassword(PW), role);
  const login = async (email: string): Promise<TestClient> => {
    const c = client();
    const r = await c.post('/api/auth/login', { email, password: PW });
    if (r.status !== 200) throw new Error(`login failed: ${r.status}`);
    c.setToken(r.body.accessToken);
    return c;
  };
  return { db, ...built, client, addUser, login };
}

// 熊本市中心部の地点(経度, 緯度)
export const KUMAMOTO_CASTLE: [number, number] = [130.7058, 32.8064];
export const KUMAMOTO_STATION: [number, number] = [130.6889, 32.7903];
export const SUIZENJI: [number, number] = [130.734, 32.791];
export const ASO: [number, number] = [131.085, 32.88];
export const point = (c: [number, number], name = 'p') => ({ type: 'Feature', properties: { name }, geometry: { type: 'Point', coordinates: c } });
export const square = (c: [number, number], d: number, name = 'sq') => ({
  type: 'Feature', properties: { name },
  geometry: { type: 'Polygon', coordinates: [[[c[0] - d, c[1] - d], [c[0] + d, c[1] - d], [c[0] + d, c[1] + d], [c[0] - d, c[1] + d], [c[0] - d, c[1] - d]]] },
});
