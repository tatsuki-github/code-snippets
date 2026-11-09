import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fromB64u, generateChallenge, toB64u, verifyAuthentication, verifyRegistration, WebAuthnError, type StoredCredential } from '../scripts/catalog/biz-library/webauthn';
import { consumeMagicToken, createMagicToken, MagicLinkError, memoryMagicStore, safeRedirect } from '../scripts/catalog/biz-library/magicLink';
import { memoryAdapter, scopedRepo, TenantError, type Row } from '../scripts/catalog/biz-library/multiTenant';
import { DatabaseSync } from 'node:sqlite';
import { sqliteTenantAdapter } from '../scripts/catalog/biz-library/sqliteTenantAdapter';
import { checkImage, readImageInfo, readJpegExif, stripImageMetadata } from '../scripts/catalog/biz-library/imageMeta';
import { createReconnectingSocket, type WsLike, type WsStatus } from '../scripts/catalog/biz-library/wsClient';

// ---------- WebAuthn（ソフトウェア認証器で登録・認証を再現）
const enc = new TextEncoder();
const head = (major: number, n: number) => (n < 24 ? [(major << 5) | n] : n < 256 ? [(major << 5) | 24, n] : n < 65536 ? [(major << 5) | 25, n >> 8, n & 255] : [(major << 5) | 26, (n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
type Cbor = number | string | Uint8Array | Map<Cbor, Cbor>;
const cbor = (v: Cbor): number[] => {
  if (typeof v === 'number') return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (typeof v === 'string') return [...head(3, enc.encode(v).length), ...enc.encode(v)];
  if (v instanceof Uint8Array) return [...head(2, v.length), ...v];
  return [...head(5, v.size), ...[...v].flatMap(([k, x]) => [...cbor(k), ...cbor(x)])];
};
const sha256 = async (d: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', d as BufferSource));
const concat = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) (o.set(x, i), (i += x.length)); return o; };
const u32 = (n: number) => Uint8Array.of((n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255);
const rawToDer = (raw: Uint8Array) => {
  const int = (b: Uint8Array) => { let v = b; while (v.length > 1 && v[0] === 0) v = v.slice(1); if (v[0]! & 0x80) v = concat(Uint8Array.of(0), v); return concat(Uint8Array.of(2, v.length), v); };
  const body = concat(int(raw.slice(0, 32)), int(raw.slice(32)));
  return concat(Uint8Array.of(0x30, body.length), body);
};
const ORIGIN = 'https://app.example.com', RP = 'app.example.com';
const credId = Uint8Array.from({ length: 16 }, (_, i) => i + 1);

async function authenticator(alg: -7 | -257) {
  const keys = alg === -7
    ? await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
    : await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: Uint8Array.of(1, 0, 1), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', keys.publicKey);
  const cose = alg === -7
    ? new Map<Cbor, Cbor>([[1, 2], [3, -7], [-1, 1], [-2, fromB64u(jwk.x!)], [-3, fromB64u(jwk.y!)]])
    : new Map<Cbor, Cbor>([[1, 3], [3, -257], [-1, fromB64u(jwk.n!)], [-2, fromB64u(jwk.e!)]]);
  const rpHash = await sha256(enc.encode(RP));
  return {
    async register(challenge: string, o: { flags?: number; origin?: string; type?: string; rp?: Uint8Array } = {}) {
      const authData = concat(o.rp ?? rpHash, Uint8Array.of(o.flags ?? 0x45), u32(0), new Uint8Array(16), Uint8Array.of(0, credId.length), credId, Uint8Array.from(cbor(cose)));
      const att = Uint8Array.from(cbor(new Map<Cbor, Cbor>([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData]])));
      const clientData = enc.encode(JSON.stringify({ type: o.type ?? 'webauthn.create', challenge, origin: o.origin ?? ORIGIN }));
      return { clientDataJSON: toB64u(clientData), attestationObject: toB64u(att) };
    },
    async assert(challenge: string, counter: number, o: { flags?: number; origin?: string; rp?: Uint8Array; tamper?: boolean } = {}) {
      const authData = concat(o.rp ?? rpHash, Uint8Array.of(o.flags ?? 0x05), u32(counter));
      const clientData = enc.encode(JSON.stringify({ type: 'webauthn.get', challenge, origin: o.origin ?? ORIGIN }));
      const signed = concat(authData, await sha256(clientData));
      const raw = new Uint8Array(await crypto.subtle.sign(alg === -7 ? { name: 'ECDSA', hash: 'SHA-256' } : 'RSASSA-PKCS1-v1_5', keys.privateKey, signed as BufferSource));
      const sig = alg === -7 ? rawToDer(raw) : raw;
      if (o.tamper) sig[sig.length - 1] ^= 1;
      return { id: toB64u(credId), clientDataJSON: toB64u(clientData), authenticatorData: toB64u(authData), signature: toB64u(sig) };
    },
    rpHash,
  };
}
const expectedFor = (challenge: string, extra: object = {}) => ({ challenge, origin: ORIGIN, rpId: RP, ...extra });
const code = async (p: Promise<unknown>) => p.then(() => 'ok', (e: WebAuthnError) => e.code);

describe('webauthn', () => {
  for (const alg of [-7, -257] as const) {
    describe(`alg ${alg}`, () => {
      it('登録 → 認証 → signCount 更新', async () => {
        const a = await authenticator(alg);
        const ch = generateChallenge();
        const cred = await verifyRegistration(await a.register(ch), expectedFor(ch, { requireUserVerification: true }));
        expect(cred).toMatchObject({ id: toB64u(credId), alg, signCount: 0 });
        const ch2 = generateChallenge();
        const r1 = await verifyAuthentication(await a.assert(ch2, 1), cred, expectedFor(ch2, { requireUserVerification: true }));
        expect(r1.signCount).toBe(1);
        const ch3 = generateChallenge();
        await expect(verifyAuthentication(await a.assert(ch3, 2), { ...cred, signCount: 1 }, expectedFor(ch3))).resolves.toEqual({ signCount: 2 });
      });
      it('署名の改ざん・別人の鍵・クローン疑いを拒否', async () => {
        const a = await authenticator(alg), b = await authenticator(alg);
        const ch = generateChallenge();
        const cred = await verifyRegistration(await a.register(ch), expectedFor(ch));
        expect(await code(verifyAuthentication(await a.assert(ch, 1, { tamper: true }), cred, expectedFor(ch)))).toBe('bad_signature');
        expect(await code(verifyAuthentication(await b.assert(ch, 1), cred, expectedFor(ch)))).toBe('bad_signature');
        expect(await code(verifyAuthentication(await a.assert(ch, 5), { ...cred, signCount: 5 }, expectedFor(ch)))).toBe('cloned');
        expect(await code(verifyAuthentication(await a.assert(ch, 3), { ...cred, signCount: 9 }, expectedFor(ch)))).toBe('cloned');
        expect(await code(verifyAuthentication(await a.assert(ch, 0), cred, expectedFor(ch)))).toBe('ok'); // カウンタ非対応の認証器（常に 0）は許容
      });
    });
  }
  it('チャレンジ・origin・rpId・種別・フラグの検証', async () => {
    const a = await authenticator(-7);
    const ch = generateChallenge();
    expect(await code(verifyRegistration(await a.register('other'), expectedFor(ch)))).toBe('bad_challenge');
    expect(await code(verifyRegistration(await a.register(ch, { origin: 'https://evil.example' }), expectedFor(ch)))).toBe('bad_origin');
    expect(await code(verifyRegistration(await a.register(ch, { type: 'webauthn.get' }), expectedFor(ch)))).toBe('bad_client_data');
    expect(await code(verifyRegistration(await a.register(ch, { rp: await sha256(enc.encode('evil.example')) }), expectedFor(ch)))).toBe('bad_rp_id');
    expect(await code(verifyRegistration(await a.register(ch, { flags: 0x44 }), expectedFor(ch)))).toBe('user_not_present');
    expect(await code(verifyRegistration(await a.register(ch, { flags: 0x41 }), expectedFor(ch, { requireUserVerification: true })))).toBe('user_not_verified');
    expect(await code(verifyRegistration(await a.register(ch, { flags: 0x05 }), expectedFor(ch)))).toBe('malformed'); // 資格情報データ(AT)無し
    expect(await code(verifyRegistration(await a.register(ch), { ...expectedFor(ch), origin: ['https://x.example', ORIGIN] }))).toBe('ok');
    const cred = await verifyRegistration(await a.register(ch), expectedFor(ch));
    expect(await code(verifyAuthentication(await a.assert('wrong', 1), cred, expectedFor(ch)))).toBe('bad_challenge');
    expect(await code(verifyAuthentication(await a.assert(ch, 1, { origin: 'https://evil.example' }), cred, expectedFor(ch)))).toBe('bad_origin');
    expect(await code(verifyAuthentication(await a.assert(ch, 1, { rp: await sha256(enc.encode('x')) }), cred, expectedFor(ch)))).toBe('bad_rp_id');
    expect(await code(verifyAuthentication(await a.assert(ch, 1, { flags: 0x04 }), cred, expectedFor(ch)))).toBe('user_not_present');
    expect(await code(verifyAuthentication({ ...(await a.assert(ch, 1)), id: 'other' }, cred, expectedFor(ch)))).toBe('bad_client_data');
  });
  it('壊れた入力は WebAuthnError（例外の種類が漏れない）', async () => {
    const ch = 'c';
    for (const bad of ['', 'AAAA', toB64u(enc.encode('{}'))]) {
      await expect(verifyRegistration({ clientDataJSON: bad, attestationObject: bad }, expectedFor(ch))).rejects.toBeInstanceOf(WebAuthnError);
    }
    const a = await authenticator(-7);
    const ok = await a.register(ch);
    await expect(verifyRegistration({ ...ok, attestationObject: toB64u(Uint8Array.from(cbor(new Map<Cbor, Cbor>([['fmt', 'none']])))) }, expectedFor(ch))).rejects.toBeInstanceOf(WebAuthnError);
    const truncated = fromB64u(ok.attestationObject).slice(0, 60);
    await expect(verifyRegistration({ ...ok, attestationObject: toB64u(truncated) }, expectedFor(ch))).rejects.toBeInstanceOf(WebAuthnError);
  });
  it('チャレンジは毎回異なる base64url', () => {
    const s = new Set(Array.from({ length: 50 }, () => generateChallenge()));
    expect(s.size).toBe(50);
    expect([...s][0]).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it('未対応の鍵種別', async () => {
    const a = await authenticator(-7);
    const ch = 'c';
    const authData = concat(a.rpHash, Uint8Array.of(0x45), u32(0), new Uint8Array(16), Uint8Array.of(0, 4), Uint8Array.of(1, 2, 3, 4), Uint8Array.from(cbor(new Map<Cbor, Cbor>([[1, 1], [3, -8]]))));
    const att = toB64u(Uint8Array.from(cbor(new Map<Cbor, Cbor>([['fmt', 'none'], ['authData', authData]]))));
    const cd = toB64u(enc.encode(JSON.stringify({ type: 'webauthn.create', challenge: ch, origin: ORIGIN })));
    expect(await code(verifyRegistration({ clientDataJSON: cd, attestationObject: att }, expectedFor(ch)))).toBe('unsupported');
    const _cred: StoredCredential | null = null;
    expect(_cred).toBeNull();
  });
});

// ---------- マジックリンク
describe('magicLink: payload(招待リンク)', () => {
  it('発行時の内容がそのまま返り、リンクを開く側は書き換えられない。消費は 1 回', async () => {
    const store = memoryMagicStore();
    const token = await createMagicToken('new@example.com', store, { payload: { orgId: 'o1', role: 'editor' }, ttlSec: 60 });
    expect(await consumeMagicToken(token, store)).toMatchObject({ email: 'new@example.com', payload: { orgId: 'o1', role: 'editor' } });
    await expect(consumeMagicToken(token, store)).rejects.toMatchObject({ code: 'invalid' });
    const plain = await createMagicToken('a@example.com', store);
    expect((await consumeMagicToken(plain, store)).payload).toBeUndefined();
  });
});

describe('magicLink', () => {
  it('発行 → 1 回だけ消費。保存されるのはハッシュ、メールは正規化', async () => {
    const store = memoryMagicStore();
    const token = await createMagicToken('  Taro@Example.COM ', store, { redirect: '/dashboard' });
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(store.size()).toBe(1);
    await expect(consumeMagicToken(token, store)).resolves.toEqual({ email: 'taro@example.com', redirect: '/dashboard' });
    expect(store.size()).toBe(0);
    await expect(consumeMagicToken(token, store)).rejects.toMatchObject({ code: 'invalid' });
  });
  it('同時に 2 回開いても成功は 1 回', async () => {
    const store = memoryMagicStore();
    const token = await createMagicToken('a@example.com', store);
    const rs = await Promise.allSettled([consumeMagicToken(token, store), consumeMagicToken(token, store)]);
    expect(rs.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });
  it('期限切れ・不正な形式・不正なメール', async () => {
    const store = memoryMagicStore();
    const t0 = 1_700_000_000_000;
    const token = await createMagicToken('a@example.com', store, { ttlSec: 60, now: t0 });
    await expect(consumeMagicToken(token, store, { now: t0 + 61_000 })).rejects.toMatchObject({ code: 'expired' });
    await expect(consumeMagicToken(token, store)).rejects.toBeInstanceOf(MagicLinkError); // 期限切れでも消費済み
    for (const bad of ['', 'short', 'x'.repeat(200), 'a b c d e f g h i j k l m n o p']) await expect(consumeMagicToken(bad, store)).rejects.toMatchObject({ code: 'invalid' });
    for (const bad of ['', 'no-at', 'a@b', 'a b@c.d']) await expect(createMagicToken(bad, store)).rejects.toThrow(RangeError);
    const ok = await createMagicToken('a@example.com', store, { now: t0 });
    await expect(consumeMagicToken(ok, store, { now: t0 + 900_000 })).resolves.toBeDefined(); // 既定 15 分ちょうどは有効
  });
  it('リダイレクト先は同一サイトの相対パスのみ', async () => {
    for (const bad of ['//evil.example', 'https://evil.example', '/\\evil.example', 'javascript:alert(1)', '/a\nb', '', null, undefined]) expect(safeRedirect(bad as string)).toBe('/');
    expect(safeRedirect('/a/b?x=1#h')).toBe('/a/b?x=1#h');
    expect(safeRedirect('//x', '/home')).toBe('/home');
    const store = memoryMagicStore();
    const t = await createMagicToken('a@example.com', store, { redirect: '//evil.example' });
    expect((await consumeMagicToken(t, store)).redirect).toBe('/');
  });
});

// ---------- マルチテナント
type Customer = Row & { name: string; email: string };
describe('multiTenant', () => {
  const setup = (soft = false) => {
    const db = memoryAdapter<Customer>();
    return { db, a: scopedRepo(db, 'A', { softDelete: soft }), b: scopedRepo(db, 'B', { softDelete: soft }) };
  };
  it('作成: tenantId を強制し、入力での指定を拒否', async () => {
    const { a, db } = setup();
    const c = await a.create({ name: 'x', email: 'x@example.com' });
    expect(c.tenantId).toBe('A');
    expect(db.rows[0]!.tenantId).toBe('A');
    await expect(a.create({ name: 'y', email: 'y', tenantId: 'B' } as never)).rejects.toMatchObject({ code: 'tenant_override' });
    await expect(a.create({ name: 'y', email: 'y', deletedAt: 'x' } as never)).rejects.toMatchObject({ code: 'tenant_override' });
  });
  it('他テナントは存在しないものとして扱う（取得・更新・削除・一覧）', async () => {
    const { a, b } = setup();
    const c = await a.create({ name: 'x', email: 'x' });
    await b.create({ name: 'other', email: 'o' });
    expect(await b.list()).toHaveLength(1);
    expect((await a.list()).map((r) => r.name)).toEqual(['x']);
    for (const op of [() => b.get(c.id), () => b.update(c.id, { name: 'hack' }), () => b.remove(c.id)]) await expect(op()).rejects.toMatchObject({ code: 'not_found' });
    expect((await a.get(c.id)).name).toBe('x');
    await expect(a.update(c.id, { tenantId: 'B' } as never)).rejects.toBeInstanceOf(TenantError);
    await expect(a.update(c.id, { id: 'zzz' } as never)).rejects.toMatchObject({ code: 'tenant_override' });
    await expect(a.list({ tenantId: 'B' } as never)).rejects.toMatchObject({ code: 'tenant_override' });
    expect((await a.update(c.id, { name: 'renamed' })).name).toBe('renamed');
  });
  it('tenantId が空なら作れない', () => {
    expect(() => scopedRepo(memoryAdapter<Customer>(), '')).toThrow(TenantError);
  });
  it('物理削除', async () => {
    const { a, db } = setup(false);
    const c = await a.create({ name: 'x', email: 'x' });
    await a.remove(c.id);
    expect(db.rows).toHaveLength(0);
    await expect(a.restore(c.id)).rejects.toBeInstanceOf(TenantError);
  });
  it('論理削除: 一覧から消え、復元・完全削除ができ、他社は触れない', async () => {
    const { a, b, db } = setup(true);
    const c = await a.create({ name: 'x', email: 'x' });
    await a.remove(c.id);
    expect(await a.list()).toHaveLength(0);
    expect(await a.withDeleted()).toHaveLength(1);
    await expect(a.get(c.id)).rejects.toMatchObject({ code: 'not_found' });
    await expect(a.update(c.id, { name: 'z' })).rejects.toMatchObject({ code: 'not_found' });
    await expect(a.remove(c.id)).rejects.toMatchObject({ code: 'not_found' }); // 二重削除
    await expect(b.restore(c.id)).rejects.toMatchObject({ code: 'not_found' });
    expect((await a.restore(c.id)).deletedAt).toBeNull();
    expect(await a.list()).toHaveLength(1);
    await expect(a.purge(c.id)).rejects.toMatchObject({ code: 'not_found' }); // 生きている行は完全削除できない
    await a.remove(c.id);
    await a.purge(c.id);
    expect(db.rows).toHaveLength(0);
  });
  it('論理削除の時刻は注入できる', async () => {
    const db = memoryAdapter<Customer>();
    const a = scopedRepo(db, 'A', { softDelete: true, now: () => new Date('2026-01-02T03:04:05Z'), newId: () => 'fixed' });
    const c = await a.create({ name: 'x', email: 'x' });
    expect(c.id).toBe('fixed');
    await a.remove('fixed');
    expect(db.rows[0]!.deletedAt).toBe('2026-01-02T03:04:05.000Z');
  });
});

// ---------- 画像
const bytes = (...p: (number[] | Uint8Array | string)[]) => Uint8Array.from(p.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [...x])));
const seg = (marker: number, payload: number[]) => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 255, ...payload];
const exifPayload = (orientation: number, gps: boolean) => {
  const entries = [[0x0112, 3, 1, orientation << 16], ...(gps ? [[0x8825, 4, 1, 26]] : [])];
  const w16 = (n: number) => [n >> 8, n & 255], w32 = (n: number) => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  return [...[...'Exif'].map((c) => c.charCodeAt(0)), 0, 0, 0x4d, 0x4d, 0, 0x2a, ...w32(8), ...w16(entries.length), ...entries.flatMap(([tag, type, count, value]) => [...w16(tag!), ...w16(type!), ...w32(count!), ...w32(value!)]), 0, 0, 0, 0];
};
const jpeg = (o: { w?: number; h?: number; orientation?: number; gps?: boolean; exif?: boolean } = {}) =>
  bytes([0xff, 0xd8], seg(0xe0, [...[...'JFIF'].map((c) => c.charCodeAt(0)), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    o.exif === false ? [] : seg(0xe1, exifPayload(o.orientation ?? 6, o.gps ?? true)), seg(0xfe, [...'comment'].map((c) => c.charCodeAt(0))),
    seg(0xed, [...'Photoshop 3.0'].map((c) => c.charCodeAt(0))),
    seg(0xc0, [8, (o.h ?? 300) >> 8, (o.h ?? 300) & 255, (o.w ?? 400) >> 8, (o.w ?? 400) & 255, 1, 1, 0x11, 0]), seg(0xda, [1, 1, 0, 0, 63, 0]), [1, 2, 3, 0xff, 0xd9]);
const png = (w = 10, h = 20) => {
  const chunk = (type: string, data: number[]) => [(data.length >>> 24) & 255, (data.length >> 16) & 255, (data.length >> 8) & 255, data.length & 255, ...[...type].map((c) => c.charCodeAt(0)), ...data, 0, 0, 0, 0];
  const be = (n: number) => [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  return bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], chunk('IHDR', [...be(w), ...be(h), 8, 2, 0, 0, 0]), chunk('tEXt', [...'Author\0me'].map((c) => c.charCodeAt(0))), chunk('eXIf', [1, 2, 3]), chunk('iCCP', [9, 9]), chunk('IDAT', [1, 2, 3, 4]), chunk('tIME', [0, 0, 0, 0, 0, 0, 0]), chunk('IEND', []));
};
const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(s);

describe('imageMeta', () => {
  it('JPEG: 形式・サイズ・EXIF', () => {
    const j = jpeg({ w: 4032, h: 3024 });
    expect(readImageInfo(j)).toEqual({ format: 'jpeg', width: 4032, height: 3024 });
    expect(readJpegExif(j)).toEqual({ orientation: 6, hasGps: true });
    expect(readJpegExif(jpeg({ gps: false, orientation: 3 }))).toEqual({ orientation: 3, hasGps: false });
    expect(readJpegExif(jpeg({ exif: false }))).toEqual({ orientation: null, hasGps: false });
    expect(() => readJpegExif(png())).toThrow(RangeError);
  });
  it('他形式と壊れたデータ', () => {
    expect(readImageInfo(png(640, 480))).toEqual({ format: 'png', width: 640, height: 480 });
    expect(readImageInfo(bytes('GIF89a', [0x80, 0x02, 0xe0, 0x01, 0, 0]))).toEqual({ format: 'gif', width: 640, height: 480 });
    const vp8x = bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8X', [10, 0, 0, 0, 0, 0, 0, 0], [0x7f, 0x02, 0], [0xdf, 0x01, 0]);
    expect(readImageInfo(vp8x)).toEqual({ format: 'webp', width: 640, height: 480 });
    expect(readImageInfo(new Uint8Array(0))).toBeNull();
    expect(readImageInfo(bytes('not an image at all, just text content...'))).toBeNull();
    expect(readImageInfo(jpeg().slice(0, 30))).toBeNull(); // 途中で切れている
    expect(readImageInfo(bytes([0xff, 0xd8, 0xff, 0xda, 0, 2]))).toBeNull(); // サイズ前に画像データ
  });
  it('検査: 画素数・サイズ・許可形式', () => {
    expect(checkImage(jpeg())).toEqual([]);
    expect(checkImage(jpeg({ w: 60000, h: 60000 }))).toContain('too many pixels');
    expect(checkImage(jpeg(), { maxBytes: 10 })).toContain('file too large');
    expect(checkImage(png(), { formats: ['jpeg'] })).toContain('format not allowed: png');
    expect(checkImage(bytes('<svg onload=alert(1)>'))).toContain('not a supported image');
    expect(checkImage(png(0, 0))).toContain('invalid dimensions');
  });
  it('JPEG のメタデータ除去: EXIF/GPS/コメント/Photoshop を消し、画像データと JFIF は残す', () => {
    const j = jpeg({ w: 400, h: 300 });
    const out = stripImageMetadata(j, { keepOrientation: false });
    expect(has(out, 'Exif')).toBe(false);
    expect(has(out, 'comment')).toBe(false);
    expect(has(out, 'Photoshop')).toBe(false);
    expect(has(out, 'JFIF')).toBe(true);
    expect(readImageInfo(out)).toEqual({ format: 'jpeg', width: 400, height: 300 });
    expect(readJpegExif(out)).toEqual({ orientation: null, hasGps: false });
    expect(Buffer.from(out).subarray(-8).equals(Buffer.from(j).subarray(-8))).toBe(true); // 画像データ部は同一
    expect(out.length).toBeLessThan(j.length);
  });
  it('向きだけ残す: GPS は消え、orientation は維持、JFIF の直後に配置', () => {
    const out = stripImageMetadata(jpeg({ orientation: 8 }), { keepOrientation: true });
    expect(readJpegExif(out)).toEqual({ orientation: 8, hasGps: false });
    expect(readImageInfo(out)?.width).toBe(400);
    expect(Buffer.from(out).indexOf('JFIF')).toBeLessThan(Buffer.from(out).indexOf('Exif'));
    expect(stripImageMetadata(jpeg({ exif: false }), { keepOrientation: true })).toHaveLength(stripImageMetadata(jpeg({ exif: false })).length);
  });
  it('向きは既定で残す(指定し忘れてもスマホ写真が横倒しにならない)。keepOrientation: false で向きも消す', () => {
    expect(readJpegExif(stripImageMetadata(jpeg({ orientation: 6 })))).toEqual({ orientation: 6, hasGps: false });
    expect(readJpegExif(stripImageMetadata(jpeg({ orientation: 6 }), { keepOrientation: false }))).toEqual({ orientation: null, hasGps: false });
  });
  it('PNG: テキスト・EXIF・更新日時を除去し、他は維持', () => {
    const out = stripImageMetadata(png(10, 20));
    for (const s of ['tEXt', 'eXIf', 'tIME', 'Author']) expect(has(out, s)).toBe(false);
    for (const s of ['IHDR', 'iCCP', 'IDAT', 'IEND']) expect(has(out, s)).toBe(true);
    expect(readImageInfo(out)).toEqual({ format: 'png', width: 10, height: 20 });
  });
  it('未対応・壊れた入力は例外', () => {
    expect(() => stripImageMetadata(bytes('GIF89a', [1, 0, 1, 0, 0, 0]))).toThrow(RangeError);
    expect(() => stripImageMetadata(jpeg().slice(0, 40))).toThrow();
    const p = png();
    expect(() => stripImageMetadata(p.slice(0, p.length - 20))).toThrow(RangeError);
  });
});

// ---------- WebSocket
class FakeWS implements WsLike {
  static instances: FakeWS[] = [];
  readyState = 0;
  sent: string[] = [];
  closedWith: number | null = null;
  onopen: WsLike['onopen'] = null; onmessage: WsLike['onmessage'] = null; onclose: WsLike['onclose'] = null; onerror: WsLike['onerror'] = null;
  constructor(public url: string) { FakeWS.instances.push(this); }
  send(d: string) { this.sent.push(d); }
  close(code = 1000) { this.closedWith = code; this.readyState = 3; this.onclose?.({ code }); }
  open() { this.readyState = 1; this.onopen?.({}); }
  drop(code = 1006) { this.readyState = 3; this.onclose?.({ code }); }
  message(d: string) { this.onmessage?.({ data: d }); }
}
describe('wsClient', () => {
  beforeEach(() => { vi.useFakeTimers(); FakeWS.instances = []; vi.spyOn(Math, 'random').mockReturnValue(1); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
  const mk = (extra: object = {}) => {
    const statuses: WsStatus[] = [], messages: string[] = [];
    const s = createReconnectingSocket({ url: 'wss://x.example/ws', onMessage: (m) => messages.push(m), onStatus: (st) => statuses.push(st), WebSocketImpl: FakeWS, ...extra });
    return { s, statuses, messages };
  };
  const flush = () => vi.advanceTimersByTimeAsync(0);

  it('接続前の送信はキューされ、接続後に順番どおり送られる', async () => {
    const { s, statuses, messages } = mk();
    await flush();
    expect(s.send('a')).toBe(true);
    s.send({ n: 1 });
    expect(FakeWS.instances[0]!.sent).toEqual([]);
    FakeWS.instances[0]!.open();
    expect(FakeWS.instances[0]!.sent).toEqual(['a', '{"n":1}']);
    s.send('c');
    expect(FakeWS.instances[0]!.sent.at(-1)).toBe('c');
    FakeWS.instances[0]!.message('hello');
    expect(messages).toEqual(['hello']);
    expect(statuses).toEqual(['open']);
  });
  it('切断されたら指数バックオフで再接続し、成功すると試行回数がリセットされる', async () => {
    const { s, statuses } = mk({ backoff: { baseMs: 1000, maxMs: 4000 } });
    await flush();
    FakeWS.instances[0]!.drop();
    expect(s.status).toBe('reconnecting');
    await vi.advanceTimersByTimeAsync(999);
    expect(FakeWS.instances).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeWS.instances).toHaveLength(2);
    FakeWS.instances[1]!.drop(); // 2 回目の失敗 → 2 秒
    await vi.advanceTimersByTimeAsync(1999);
    expect(FakeWS.instances).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeWS.instances).toHaveLength(3);
    FakeWS.instances[2]!.drop(); // 4 秒
    await vi.advanceTimersByTimeAsync(4000);
    FakeWS.instances[3]!.drop(); // 上限 4 秒
    await vi.advanceTimersByTimeAsync(3999);
    expect(FakeWS.instances).toHaveLength(4);
    await vi.advanceTimersByTimeAsync(1);
    FakeWS.instances[4]!.open(); // 成功 → リセット
    FakeWS.instances[4]!.drop();
    await vi.advanceTimersByTimeAsync(1000);
    expect(FakeWS.instances).toHaveLength(6);
    expect(statuses).toContain('open');
  });
  it('再接続のたびに URL（トークン）を取り直す', async () => {
    let n = 0;
    mk({ url: async () => `wss://x.example/ws?token=t${++n}`, backoff: { baseMs: 10 } });
    await flush();
    FakeWS.instances[0]!.drop();
    await vi.advanceTimersByTimeAsync(10);
    expect(FakeWS.instances.map((i) => i.url)).toEqual(['wss://x.example/ws?token=t1', 'wss://x.example/ws?token=t2']);
  });
  it('致命的な切断コード・手動 close では再接続しない', async () => {
    const a = mk();
    await flush();
    FakeWS.instances[0]!.drop(1008);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeWS.instances).toHaveLength(1);
    expect(a.s.status).toBe('closed');
    expect(a.s.send('x')).toBe(false);

    FakeWS.instances = [];
    const b = mk();
    await flush();
    FakeWS.instances[0]!.open();
    b.s.close();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeWS.instances).toHaveLength(1);
    expect(FakeWS.instances[0]!.closedWith).toBe(1000);
    expect(b.s.status).toBe('closed');

    FakeWS.instances = [];
    const c = mk();
    await flush();
    FakeWS.instances[0]!.drop();
    c.s.close(); // 再接続待ちの間に閉じる
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeWS.instances).toHaveLength(1);
  });
  it('ハートビート: 定期的に ping を送り、応答が無ければ切断して再接続', async () => {
    mk({ heartbeat: { intervalMs: 1000, timeoutMs: 500, ping: () => 'ping' }, backoff: { baseMs: 10 } });
    await flush();
    const ws = FakeWS.instances[0]!;
    ws.open();
    await vi.advanceTimersByTimeAsync(1000);
    expect(ws.sent).toEqual(['ping']);
    ws.message('pong'); // 応答があれば生存扱い
    await vi.advanceTimersByTimeAsync(1400);
    expect(ws.closedWith).toBeNull();
    await vi.advanceTimersByTimeAsync(400); // 無通信が intervalMs+timeoutMs を超えた
    expect(ws.closedWith).toBe(4000);
    await vi.advanceTimersByTimeAsync(10);
    expect(FakeWS.instances).toHaveLength(2);
    expect(ws.sent.length).toBeLessThanOrEqual(2); // 切断後は ping が止まる
  });
  it('キュー上限: 古いものから捨てる', async () => {
    const { s } = mk({ maxQueue: 2 });
    await flush();
    expect([s.send('1'), s.send('2'), s.send('3')]).toEqual([true, true, false]);
    FakeWS.instances[0]!.open();
    expect(FakeWS.instances[0]!.sent).toEqual(['2', '3']);
  });
  it('不正な URL は拒否（同期的）。動的 URL が不正なら再試行せず停止', async () => {
    expect(() => mk({ url: 'https://x.example' })).toThrow(RangeError);
    expect(() => mk({ url: 'javascript:alert(1)' })).toThrow(RangeError);
    const { s } = mk({ url: async () => 'http://x' });
    await flush();
    expect(s.status).toBe('closed');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeWS.instances).toHaveLength(0);
  });
  it('URL の取得に失敗したら再試行', async () => {
    let n = 0;
    mk({ url: async () => { if (++n === 1) throw new Error('token fetch failed'); return 'wss://x.example'; }, backoff: { baseMs: 100 } });
    await flush();
    expect(FakeWS.instances).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(100);
    expect(FakeWS.instances).toHaveLength(1);
  });
});

describe('sqliteTenantAdapter', () => {
  const mk2 = () => {
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE customers (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, deleted_at TEXT)');
    return { db, adapter: sqliteTenantAdapter<Customer>(db, 'customers', { id: 'id', tenantId: 'tenant_id', name: 'name', email: 'email', deletedAt: 'deleted_at' }) };
  };
  it('scopedRepo と組み合わせてテナント分離・論理削除・復元・完全削除ができる', async () => {
    const { db, adapter } = mk2();
    const a = scopedRepo(adapter, 'A', { softDelete: true }), b = scopedRepo(adapter, 'B', { softDelete: true });
    const c = await a.create({ name: '山田商店', email: 'y@example.com' });
    expect(await b.list()).toEqual([]);
    await expect(b.get(c.id)).rejects.toMatchObject({ code: 'not_found' });
    expect((await a.update(c.id, { name: '山田商会' })).name).toBe('山田商会');
    await a.remove(c.id);
    expect(await a.list()).toEqual([]);
    expect((await a.withDeleted())[0]!.deletedAt).toBeTruthy();
    expect((await a.restore(c.id)).deletedAt).toBeNull();
    await a.remove(c.id);
    await a.purge(c.id);
    expect(db.prepare('SELECT COUNT(*) AS n FROM customers').get()).toEqual({ n: 0 });
  });
  it('SQL インジェクション: 値はプレースホルダー、識別子は宣言したものだけ', async () => {
    const { db, adapter } = mk2();
    const a = scopedRepo(adapter, 'A');
    await a.create({ name: "x'); DROP TABLE customers;--", email: 'e' });
    expect(db.prepare('SELECT COUNT(*) AS n FROM customers').get()).toEqual({ n: 1 });
    await expect(adapter.find({ 'name; DROP TABLE customers': 'x' } as never)).rejects.toThrow(RangeError);
    expect(() => sqliteTenantAdapter(db, 'customers; DROP', { id: 'id' })).toThrow(RangeError);
    expect(() => sqliteTenantAdapter(db, 'customers', { id: 'id; --' })).toThrow(RangeError);
    expect(await adapter.update({ tenantId: 'A' }, {})).toBe(0);
  });
  it('null 条件は IS NULL、更新・削除の件数を返す', async () => {
    const { adapter } = mk2();
    await adapter.insert({ id: '1', tenantId: 'A', name: 'x', email: 'e', deletedAt: null } as Customer);
    await adapter.insert({ id: '2', tenantId: 'A', name: 'y', email: 'e', deletedAt: '2026-01-01' } as Customer);
    expect((await adapter.find({ tenantId: 'A', deletedAt: null })).map((r) => r.id)).toEqual(['1']);
    expect(await adapter.update({ tenantId: 'A' }, { name: 'z' })).toBe(2);
    expect(await adapter.delete({ tenantId: 'B' })).toBe(0);
    expect(await adapter.delete({ tenantId: 'A' })).toBe(2);
  });
});
