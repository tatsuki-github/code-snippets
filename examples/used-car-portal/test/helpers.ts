import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';

export const PW = 'correct horse battery';

// ---- テスト用の画像(JPEG は GPS 入りの EXIF と向き 6 を持つ)
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const seg = (marker: number, payload: number[]) => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 255, ...payload];
export function jpegWithGps(o: { w?: number; h?: number; padding?: number } = {}): Uint8Array {
  const w16 = (n: number) => [n >> 8, n & 255], w32 = (n: number) => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  const entries = [[0x0112, 3, 1, 6 << 16], [0x8825, 4, 1, 26]];
  const exif = [...ascii('Exif'), 0, 0, 0x4d, 0x4d, 0, 0x2a, ...w32(8), ...w16(entries.length), ...entries.flatMap(([t, ty, c, v]) => [...w16(t!), ...w16(ty!), ...w32(c!), ...w32(v!)]), 0, 0, 0, 0, ...ascii('GPS-LAT-32.79N')];
  const h = o.h ?? 300, w = o.w ?? 400;
  return Uint8Array.from([0xff, 0xd8, ...seg(0xe0, [...ascii('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]), ...seg(0xe1, exif), ...seg(0xc0, [8, ...w16(h), ...w16(w), 1, 1, 0x11, 0]), ...seg(0xda, [1, 1, 0, 0, 63, 0]), 1, 2, 3, ...new Array(o.padding ?? 0).fill(7), 0xff, 0xd9]);
}
export function png(w = 10, h = 20): Uint8Array {
  const be = (n: number) => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  const chunk = (type: string, data: number[]) => [...be(data.length), ...ascii(type), ...data, 0, 0, 0, 0];
  return Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk('IHDR', [...be(w), ...be(h), 8, 2, 0, 0, 0]), ...chunk('tEXt', ascii('Comment\0secret')), ...chunk('IDAT', [1, 2, 3, 4]), ...chunk('IEND', [])]);
}

export async function world(o: { start?: string; rate?: { register?: number } } = {}) {
  let t = new Date(o.start ?? '2026-11-09T01:00:00Z');
  const clock = { get: () => t, set: (iso: string) => { t = new Date(iso); }, advance: (ms: number) => { t = new Date(t.getTime() + ms); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 365 * 24 * 3600, now: () => t, log: () => {}, rate: { global: 1_000_000, ...o.rate } });
  const client = () => createTestClient(built.app);
  const login = async (email: string): Promise<TestClient> => {
    const c = client();
    const r = await c.post('/api/auth/login', { email, password: PW });
    if (r.status !== 200) throw new Error(`login failed ${r.status} ${JSON.stringify(r.body)}`);
    c.setToken(r.body.accessToken);
    return c;
  };
  const addUser = async (email: string, role: 'admin' | 'dealer' | 'member', dealerId?: string) => void built.users.createWithRole(email, await hashPassword(PW), role, dealerId);
  await addUser('op@example.com', 'admin');
  const op = await login('op@example.com');
  const mkDealer = async (name: string, prefecture: string) => (await op.post('/api/dealers', { name, prefecture })).body.dealer.id as string;
  const dA = await mkDealer('熊本オート', '熊本県');
  const dB = await mkDealer('東京モータース', '東京都');
  await addUser('a@example.com', 'dealer', dA); await addUser('b@example.com', 'dealer', dB);
  await addUser('m1@example.com', 'member'); await addUser('m2@example.com', 'member');
  const [a, b, m1, m2] = await Promise.all(['a', 'b', 'm1', 'm2'].map((n) => login(`${n}@example.com`)));
  const car = (o: object = {}) => ({ chassisNo: 'ZVW30-1234567', maker: 'toyota', model: 'プリウス', body: 'sedan', year: 2019, mileageKm: 42000, color: 'white', hybrid: true, prefecture: '熊本県', price: 1_100_000, fees: 100_000, description: '禁煙車・ワンオーナー', ...o });
  let n = 0;
  /** 車両を作って写真を付けて公開する。 */
  const publish = async (dealer: TestClient, o: object = {}) => {
    const id = (await dealer.post('/api/vehicles', car({ chassisNo: `TST-${String(1000 + ++n)}`, ...o }))).body.vehicle.id as string;
    await upload(dealer, id);
    const r = await dealer.post(`/api/vehicles/${id}/publish`);
    if (r.status !== 200) throw new Error(`publish failed ${r.status} ${JSON.stringify(r.body)}`);
    return id;
  };
  const upload = (dealer: TestClient, id: string, bytes: Uint8Array = jpegWithGps(), type = 'image/jpeg') => dealer.request('POST', `/api/vehicles/${id}/photos`, bytes, { 'content-type': type });
  return { db, ...built, client, login, addUser, op, a, b, m1, m2, dA, dB, car, publish, upload, clock };
}
export type World = Awaited<ReturnType<typeof world>>;
