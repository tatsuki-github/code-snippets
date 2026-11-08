import type { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { generateTotpSecret, otpauthUri, verifyTotp } from './lib/totp';
import type { createFieldCipher } from './lib/fieldCrypto';
import type { SecondFactor, User } from './lib/authApi';

export class MfaError extends Error {
  constructor(public readonly code: 'invalid_code' | 'not_set_up' | 'already_enabled' | 'mfa_required', message: string) {
    super(message);
    this.name = 'MfaError';
  }
}
type Cipher = ReturnType<typeof createFieldCipher>;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const normCode = (c: string) => c.normalize('NFKC').replace(/[\s-]/g, '');

export function createMfa(db: DatabaseSync, cipher: Cipher, o: { issuer: string; now?: () => number }) {
  const now = o.now ?? Date.now;
  const row = (userId: number) => db.prepare('SELECT secret_enc, enabled, last_step, recovery FROM mfa WHERE user_id = ?').get(userId) as { secret_enc: string; enabled: number; last_step: number; recovery: string } | undefined;
  const secretOf = (userId: number, r: { secret_enc: string }) => cipher.decrypt(r.secret_enc, `mfa:${userId}`); // 暗号文を別のユーザーへ貼り替えても復号できない

  const isEnabled = (userId: number) => row(userId)?.enabled === 1;

  /** 設定の開始: 秘密鍵を作って暗号化して保存(まだ有効にしない)。QR コード用の URI を返す。有効化済みなら拒否(上書きで他人が MFA を外せないように)。 */
  function setup(userId: number, email: string) {
    if (isEnabled(userId)) throw new MfaError('already_enabled', '二要素認証は設定済みです。変更するには一度無効にしてください');
    const secret = generateTotpSecret();
    db.prepare('INSERT INTO mfa (user_id, secret_enc, enabled, last_step, recovery, created_at) VALUES (?, ?, 0, 0, \'[]\', ?) ON CONFLICT (user_id) DO UPDATE SET secret_enc = excluded.secret_enc, enabled = 0, last_step = 0, recovery = \'[]\'')
      .run(userId, cipher.encrypt(secret, `mfa:${userId}`), new Date(now()).toISOString());
    return { secret, otpauthUri: otpauthUri({ secret, account: email, issuer: o.issuer }) };
  }
  /** コードを確認して有効にする。リカバリーコード(使い捨て 8 個)をここでだけ表示する。 */
  async function enable(userId: number, code: string) {
    const r = row(userId);
    if (!r) throw new MfaError('not_set_up', '先に設定を開始してください');
    if (r.enabled) throw new MfaError('already_enabled', '二要素認証は設定済みです');
    const step = await verifyTotp(secretOf(userId, r), normCode(code), { now: now() });
    if (step === null) throw new MfaError('invalid_code', '確認コードが正しくありません');
    const codes = Array.from({ length: 8 }, () => randomBytes(5).toString('hex').replace(/^(.{5})(.{5})$/, '$1-$2'));
    db.prepare('UPDATE mfa SET enabled = 1, last_step = ?, recovery = ? WHERE user_id = ?').run(step, JSON.stringify(codes.map((c) => sha(normCode(c)))), userId);
    return { recoveryCodes: codes };
  }
  /** ログイン時の確認。TOTP は同じコードの使い回し(リプレイ)を拒否し、リカバリーコードは 1 回で失効する。 */
  async function check(userId: number, code: string): Promise<boolean> {
    const r = row(userId);
    if (!r || !r.enabled) return false;
    const c = normCode(code);
    if (/^\d{6}$/.test(c)) {
      let secret: string;
      try { secret = secretOf(userId, r); } catch { return false; } // 保存された秘密鍵が壊れている・貼り替えられている場合は認証失敗として扱う(500 にしない。監視で検知する)
      const step = await verifyTotp(secret, c, { now: now(), window: 1 });
      if (step === null) return false;
      return db.prepare('UPDATE mfa SET last_step = ? WHERE user_id = ? AND last_step < ?').run(step, userId, step).changes === 1; // 更新できたときだけ成功(同時に同じコードを使った 2 回目は失敗)
    }
    const list = JSON.parse(r.recovery) as string[];
    const h = sha(c);
    if (!list.includes(h)) return false;
    return db.prepare('UPDATE mfa SET recovery = ? WHERE user_id = ? AND recovery = ?').run(JSON.stringify(list.filter((x) => x !== h)), userId, r.recovery).changes === 1;
  }
  /** 無効にする(現在のコードが必要。盗まれたセッションだけでは外せない)。 */
  async function disable(userId: number, code: string) {
    if (!(await check(userId, code))) throw new MfaError('invalid_code', '確認コードが正しくありません');
    db.prepare('DELETE FROM mfa WHERE user_id = ?').run(userId);
  }
  /** authApi の二要素認証フック。 */
  const secondFactor: SecondFactor = {
    required: (u: User) => isEnabled(Number(u.id)),
    verify: (u: User, code: string) => check(Number(u.id), code),
  };
  return { setup, enable, check, disable, isEnabled, secondFactor, remainingRecoveryCodes: (userId: number) => (JSON.parse(row(userId)?.recovery ?? '[]') as string[]).length };
}
export type Mfa = ReturnType<typeof createMfa>;
