/**
 * 多要素認証（TOTP・RFC 6238 / 4226）とリカバリーコード（appRuntime が使う）。
 * - TOTP: SHA-1・6 桁・30 秒（Google Authenticator / Microsoft Authenticator / 1Password / Authy などと互換）。時計のずれは前後 1 ステップまで許す。
 * - 同じコードは 2 回使えない（最後に使ったステップより後のコードだけ受け付ける。確認は 1 つの UPDATE で行い、同時に 2 回送られても片方だけ通る）。
 * - 秘密（TOTP の鍵）は、アプリの secret から導出した鍵で AES-256-GCM 暗号化して保存する。DB だけが漏れても使えない。
 *   ただし secret を変えると、登録済みの認証アプリは使えなくなる（管理者が MFA をリセットして登録し直す）。
 * - リカバリーコード: 10 個・1 回限り・DB にはハッシュだけを保存する。作り直すと古いものは無効になる。
 * - 検証の失敗が続くとロックする（メモリ上）。
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

// ---- Base32（RFC 4648・パディングなし）
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function base32Decode(text: string): Uint8Array | null {
  const s = text.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
  if (!/^[A-Z2-7]*$/.test(s)) return null;
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of s) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Uint8Array.from(out);
}

// ---- HOTP / TOTP
/** RFC 4226 の HOTP。 */
export function hotp(secret: Uint8Array, counter: number, digits = 6): string {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', secret).update(buf).digest();
  const o = h[h.length - 1]! & 15;
  const n = ((h[o]! & 0x7f) << 24) | (h[o + 1]! << 16) | (h[o + 2]! << 8) | h[o + 3]!;
  return String(n % 10 ** digits).padStart(digits, '0');
}
export const TOTP_PERIOD = 30;
/** 時刻（ミリ秒）に対応するステップ。 */
export const stepOf = (ms: number) => Math.floor(ms / 1000 / TOTP_PERIOD);
/** RFC 6238 の TOTP（SHA-1・30 秒）。 */
export const totp = (secret: Uint8Array, ms: number, digits = 6) => hotp(secret, stepOf(ms), digits);

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
/** コードを検査し、一致したステップ（前後 window ステップ）を返す。一致しなければ null。すべての候補を同じ手順で調べる。 */
export function matchTotp(secret: Uint8Array, code: string, ms: number, window = 1): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const now = stepOf(ms);
  let hit: number | null = null;
  for (let d = -window; d <= window; d++) if (same(hotp(secret, now + d), code) && hit === null) hit = now + d;
  return hit;
}

export const newSecret = () => randomBytes(20); // 160 ビット（RFC 4226 の推奨）
/** 認証アプリに登録するための URI（QR コードの中身）。 */
export function otpauthUri(secretBase32: string, account: string, issuer: string): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${TOTP_PERIOD}`;
}
/** 手入力しやすいように 4 文字ごとに区切る。 */
export const groupKey = (b32: string) => b32.replace(/(.{4})/g, '$1 ').trim();

// ---- 秘密の暗号化（AES-256-GCM）
const keyOf = (secret: string) => Buffer.from(hkdfSync('sha256', secret, 'appRuntime-mfa', 'totp secret v1', 32));
export function sealSecret(appSecret: string, plain: Uint8Array): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', keyOf(appSecret), iv);
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}
export function openSecret(appSecret: string, sealed: string): Uint8Array | null {
  try {
    const [v, iv, tag, ct] = sealed.split('.');
    if (v !== 'v1' || !iv || !tag || !ct) return null;
    const d = createDecipheriv('aes-256-gcm', keyOf(appSecret), Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return new Uint8Array(Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]));
  } catch {
    return null;
  }
}

// ---- リカバリーコード（紛らわしい文字を除いた 10 文字 = 約 50 ビット。xxxxx-xxxxx で表示）
const RC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // I L O 0 1 を除く（31 文字）
export const newRecoveryCode = () => {
  let s = '';
  for (let i = 0; i < 10; i++) s += RC[randomInt(RC.length)];
  return `${s.slice(0, 5)}-${s.slice(5)}`;
};
/** 入力されたリカバリーコードをそろえる（大文字・区切りの有無）。形式に合わなければ null。 */
export function normalizeRecovery(input: string): string | null {
  const s = input.replace(/[\s-]/g, '').toUpperCase();
  return /^[A-Z2-9]{10}$/.test(s) && [...s].every((c) => RC.includes(c)) ? s : null;
}
const hashRecovery = (normalized: string) => createHash('sha256').update(`recovery:${normalized}`).digest('hex');

export type MfaDeps = {
  db: DatabaseSync;
  /** アプリの secret（TOTP の秘密の暗号化鍵の元）。 */
  appSecret: string;
  now: () => string;
  /** 時刻（ミリ秒）。テストで差し替える。 */
  clock?: () => number;
  issuer: string;
  audit: (actor: string | null, action: string, targetId: number | null, detail?: unknown) => void;
};
export type MfaResult<T = undefined> = { ok: true; value: T } | { ok: false; status: number; code: string; message: string };
const bad = (status: number, code: string, message: string): MfaResult<never> => ({ ok: false, status, code, message });
type Row = Record<string, unknown>;

export function ensureMfaSchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS mfa (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, secret_enc TEXT NOT NULL, confirmed INTEGER NOT NULL DEFAULT 0, last_step INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, enabled_at TEXT);
CREATE TABLE IF NOT EXISTS mfa_recovery (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, code_hash TEXT NOT NULL UNIQUE, used_at TEXT);
CREATE INDEX IF NOT EXISTS i_mfa_recovery_user ON mfa_recovery(user_id);`);
  const cols = new Set((db.prepare('PRAGMA table_info(sessions)').all() as Row[]).map((r) => String(r.name)));
  if (!cols.has('mfa_ok')) db.exec('ALTER TABLE sessions ADD COLUMN mfa_ok INTEGER NOT NULL DEFAULT 1');
}

export function createMfa(d: MfaDeps) {
  const { db } = d;
  const clock = d.clock ?? Date.now;
  const tx = <T>(fn: () => T): T => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      db.exec('COMMIT');
      return r;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };
  const PENDING_MS = 15 * 60_000; // 登録の途中（未確認）の秘密の有効時間
  const row = (userId: number) => {
    const r = db.prepare('SELECT secret_enc, confirmed, last_step, created_at FROM mfa WHERE user_id = ?').get(userId) as Row | undefined;
    if (r && r.confirmed !== 1 && Date.now() - Date.parse(String(r.created_at)) > PENDING_MS) {
      db.prepare('DELETE FROM mfa WHERE user_id = ? AND confirmed = 0').run(userId); // 期限切れの未確認の秘密は捨てる
      return undefined;
    }
    return r;
  };
  const failures = new Map<number, { n: number; until: number }>();
  const locked = (userId: number) => (failures.get(userId)?.until ?? 0) > Date.now();
  const fail = (userId: number) => {
    const n = (failures.get(userId)?.n ?? 0) + 1;
    failures.set(userId, { n, until: n >= 5 ? Date.now() + 15 * 60_000 : 0 });
  };
  const LOCKED = bad(429, 'locked', '失敗が続いたため、しばらくしてからやり直してください');
  const INVALID = bad(401, 'invalid_code', '認証コードが正しくありません');

  const issueRecovery = (userId: number): string[] => {
    db.prepare('DELETE FROM mfa_recovery WHERE user_id = ?').run(userId); // 古いコードは無効
    const codes: string[] = [];
    while (codes.length < 10) {
      const c = newRecoveryCode();
      if (codes.includes(c)) continue;
      codes.push(c);
      db.prepare('INSERT INTO mfa_recovery (user_id, code_hash) VALUES (?, ?)').run(userId, hashRecovery(normalizeRecovery(c)!));
    }
    return codes;
  };

  /** TOTP のコードを検査して、使ったステップを記録する（同じコードは使えない）。 */
  const checkTotp = (userId: number, r: Row, code: string): boolean => {
    const secret = openSecret(d.appSecret, String(r.secret_enc));
    if (!secret) return false;
    const step = matchTotp(secret, code, clock());
    if (step === null) return false;
    // 最後に使ったステップより後のときだけ通す。1 つの UPDATE なので、同じコードが同時に 2 回来ても片方だけ通る
    return Number(db.prepare('UPDATE mfa SET last_step = ? WHERE user_id = ? AND last_step < ?').run(step, userId, step).changes) === 1;
  };

  const status = (userId: number) => {
    const r = row(userId);
    return { enabled: r?.confirmed === 1, pending_enrollment: !!r && r.confirmed !== 1, recovery_remaining: r?.confirmed === 1 ? Number((db.prepare('SELECT COUNT(*) AS n FROM mfa_recovery WHERE user_id = ? AND used_at IS NULL').get(userId) as Row).n) : 0 };
  };

  return {
    isEnabled: (userId: number) => row(userId)?.confirmed === 1,
    status,

    /** 登録を始める（未確認の秘密を作る。やり直すと前の未確認の秘密は捨てる）。 */
    begin(userId: number, username: string): MfaResult<{ secret: string; uri: string }> {
      if (row(userId)?.confirmed === 1) return bad(409, 'already_enabled', 'すでに有効です。変更するには、いったん無効にしてください');
      const secret = newSecret();
      db.prepare('INSERT INTO mfa (user_id, secret_enc, confirmed, last_step, created_at) VALUES (?, ?, 0, 0, ?) ON CONFLICT(user_id) DO UPDATE SET secret_enc = excluded.secret_enc, confirmed = 0, last_step = 0, created_at = excluded.created_at').run(userId, sealSecret(d.appSecret, secret), d.now());
      const b32 = base32Encode(secret);
      return { ok: true, value: { secret: groupKey(b32), uri: otpauthUri(b32, username, d.issuer) } };
    },
    /** 登録中の秘密をもう一度見る（確認前・15 分以内だけ）。 */
    pending(userId: number, username: string): { secret: string; uri: string } | null {
      const r = row(userId);
      if (!r || r.confirmed === 1) return null;
      const s = openSecret(d.appSecret, String(r.secret_enc));
      if (!s) return null;
      const b32 = base32Encode(s);
      return { secret: groupKey(b32), uri: otpauthUri(b32, username, d.issuer) };
    },
    /** 認証アプリに出たコードで登録を確定する。リカバリーコードを返す（このときだけ見られる）。 */
    confirm(userId: number, actor: string, codeRaw: unknown): MfaResult<{ recovery_codes: string[] }> {
      const r = row(userId);
      if (!r || r.confirmed === 1) return bad(409, 'not_pending', '登録が始まっていません');
      if (locked(userId)) return LOCKED;
      const code = typeof codeRaw === 'string' ? codeRaw.replace(/\s/g, '') : '';
      return tx(() => {
        if (!checkTotp(userId, r, code)) {
          fail(userId);
          return INVALID;
        }
        failures.delete(userId);
        db.prepare('UPDATE mfa SET confirmed = 1, enabled_at = ? WHERE user_id = ?').run(d.now(), userId);
        const codes = issueRecovery(userId);
        d.audit(actor, 'mfa_enabled', userId);
        return { ok: true as const, value: { recovery_codes: codes } };
      });
    },

    /** ログイン・無効化・作り直しのときのコード（TOTP かリカバリーコード）の検査。 */
    verify(userId: number, inputRaw: unknown): MfaResult<{ method: 'totp' | 'recovery'; recovery_remaining: number }> {
      const r = row(userId);
      if (!r || r.confirmed !== 1) return bad(409, 'not_enabled', '多要素認証は有効ではありません');
      if (locked(userId)) return LOCKED;
      const input = typeof inputRaw === 'string' ? inputRaw.trim() : '';
      const digits = input.replace(/\s/g, '');
      if (/^\d{6}$/.test(digits)) {
        if (!openSecret(d.appSecret, String(r.secret_enc))) return bad(500, 'unreadable', '認証の設定を読み取れません。管理者に多要素認証のリセットを依頼してください');
        if (!checkTotp(userId, r, digits)) {
          fail(userId);
          return INVALID;
        }
        failures.delete(userId);
        return { ok: true, value: { method: 'totp', recovery_remaining: status(userId).recovery_remaining } };
      }
      const rc = normalizeRecovery(input);
      if (rc) {
        // 1 つの UPDATE で使用済みにする（同時に 2 回送られても片方だけ通る）
        const used = db.prepare('UPDATE mfa_recovery SET used_at = ? WHERE user_id = ? AND code_hash = ? AND used_at IS NULL').run(d.now(), userId, hashRecovery(rc));
        if (Number(used.changes) === 1) {
          failures.delete(userId);
          d.audit(null, 'mfa_recovery_used', userId);
          return { ok: true, value: { method: 'recovery', recovery_remaining: status(userId).recovery_remaining } };
        }
      }
      fail(userId);
      return INVALID;
    },

    /** リカバリーコードを作り直す（古いものは無効）。呼び出し側で、パスワードとコードの確認を済ませておくこと。 */
    regenerate(userId: number, actor: string): string[] {
      return tx(() => {
        const codes = issueRecovery(userId);
        d.audit(actor, 'mfa_recovery_regenerated', userId);
        return codes;
      });
    },
    /** 無効にする（呼び出し側で、パスワードとコードの確認を済ませておくこと）。 */
    disable(userId: number, actor: string): void {
      tx(() => {
        db.prepare('DELETE FROM mfa WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM mfa_recovery WHERE user_id = ?').run(userId);
        d.audit(actor, 'mfa_disabled', userId);
      });
      failures.delete(userId);
    },
    /** 管理者・運用者によるリセット（端末をなくしたとき）。 */
    reset(userId: number, actor: string): boolean {
      const had = !!row(userId);
      tx(() => {
        db.prepare('DELETE FROM mfa WHERE user_id = ?').run(userId);
        db.prepare('DELETE FROM mfa_recovery WHERE user_id = ?').run(userId);
        d.audit(actor, 'mfa_reset', userId);
      });
      failures.delete(userId);
      return had;
    },
  };
}
