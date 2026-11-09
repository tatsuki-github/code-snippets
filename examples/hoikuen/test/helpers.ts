import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';

export const PW = 'correct horse battery';
export const jst = (s: string) => new Date(`${s}+09:00`);
export const NAMES = ['ひよこ', 'りす', 'うさぎ', 'きりん', 'ぞう', 'らいおん']; // 0〜5 歳児

// ---- テスト用の画像(JPEG は GPS 入りの EXIF と向き 6 を持つ。examples/used-car-portal と同じ作り)
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const seg = (marker: number, payload: number[]) => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 255, ...payload];
export function jpegWithGps(o: { w?: number; h?: number } = {}): Uint8Array {
  const w16 = (n: number) => [n >> 8, n & 255], w32 = (n: number) => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  const entries = [[0x0112, 3, 1, 6 << 16], [0x8825, 4, 1, 26]];
  const exif = [...ascii('Exif'), 0, 0, 0x4d, 0x4d, 0, 0x2a, ...w32(8), ...w16(entries.length), ...entries.flatMap(([t, ty, c, v]) => [...w16(t!), ...w16(ty!), ...w32(c!), ...w32(v!)]), 0, 0, 0, 0, ...ascii('GPS-LAT-32.79N')];
  const h = o.h ?? 300, w = o.w ?? 400;
  return Uint8Array.from([0xff, 0xd8, ...seg(0xe0, [...ascii('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]), ...seg(0xe1, exif), ...seg(0xc0, [8, ...w16(h), ...w16(w), 1, 1, 0x11, 0]), ...seg(0xda, [1, 1, 0, 0, 63, 0]), 1, 2, 3, 0xff, 0xd9]);
}

export async function world(start = '2026-11-09T10:00:00') {
  let t = jst(start);
  const clock = { set: (s: string) => { t = jst(s); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 10 * 365 * 24 * 3600, now: () => t, log: () => {} });
  const login = async (email: string): Promise<TestClient> => {
    const c = createTestClient(built.app);
    const r = await c.post('/api/auth/login', { email, password: PW });
    c.setToken(r.body.accessToken);
    return c;
  };
  const make = async (email: string, role: 'admin' | 'teacher' | 'guardian') => {
    const u = built.users.createWithRole(email, await hashPassword(PW), role);
    if (u === 'email_taken') throw new Error('taken');
    return { c: await login(email), id: Number(u.id) };
  };
  const admin = (await make('admin@x.example.com', 'admin')).c, teacher = (await make('t@x.example.com', 'teacher')).c;
  const classes = async (fy: number) => {
    const ids: number[] = [];
    for (const [age, name] of NAMES.entries()) ids.push((await admin.post('/api/classes', { fiscalYear: fy, classAge: age, name: `${name}${fy}` })).body.id);
    return ids;
  };
  const child = async (name: string, birthDate: string) => {
    const r = await teacher.post('/api/children', { name, birthDate });
    if (r.status !== 201) throw new Error(`admit ${r.status} ${JSON.stringify(r.body)}`);
    return r.body as { id: number; classId: number; className: string; classAge: number };
  };
  /** 保護者を作り、子どもにひも付ける。 */
  const guardian = async (email: string, ...childIds: number[]) => {
    const g = await make(email, 'guardian');
    for (const id of childIds) await admin.post(`/api/children/${id}/guardians`, { userId: g.id });
    return g.c;
  };
  return { db, ...built, admin, teacher, clock, classes, child, guardian };
}
