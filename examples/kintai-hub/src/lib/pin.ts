import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

/**
 * 短い暗証番号（PIN）の発行・保存・照合・ロック判定。
 * PIN は桁数が少なく、パスワード用の scrypt のような遅いハッシュにしても総当たりには強くならない（100 万通りは数分で試せる）。
 * 代わりに「サーバー秘密（pepper）を使った HMAC で保存」し、DB だけが漏れても PIN を復元できないようにしたうえで、
 * 防御の本体は「連続失敗でロック」にする。1,000 人規模の一括登録でも遅くならない。
 */
export function generatePin(digits = 6): string {
  if (!Number.isInteger(digits) || digits < 4 || digits > 12) throw new RangeError('digits must be 4-12');
  // 連番・同一数字（000000, 123456 など）は避ける
  for (;;) {
    const pin = Array.from({ length: digits }, () => randomInt(10)).join('');
    if (!/^(\d)\1+$/.test(pin) && !'0123456789012345678901234567890'.includes(pin) && !'9876543210987654321098765432109'.includes(pin)) return pin;
  }
}

/** 保存用ハッシュ。subject（社員 ID など）を混ぜて、同じ PIN でも別の値になるようにする。 */
export const hashPin = (pepper: string, subject: string, pin: string): string => {
  if (pepper.length < 16) throw new RangeError('pepper is too short');
  return createHmac('sha256', pepper).update(`${subject}\n${pin}`).digest('hex');
};
export function verifyPin(pepper: string, subject: string, pin: string, stored: string): boolean {
  const a = Buffer.from(hashPin(pepper, subject, pin), 'hex');
  const b = Buffer.from(stored, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export type LockState = { failedCount: number; lockedUntil: number | null };
export type LockPolicy = { maxFailures?: number; lockMs?: number };
/** 失敗を記録した後の状態。ロック中の失敗は延長しない（本人の誤入力で永久にロックされない）。 */
export function onFailure(s: LockState, now: number, p: LockPolicy = {}): LockState {
  const max = p.maxFailures ?? 5;
  if (s.lockedUntil !== null && s.lockedUntil > now) return s;
  const failed = (s.lockedUntil !== null && s.lockedUntil <= now ? 0 : s.failedCount) + 1;
  return failed >= max ? { failedCount: failed, lockedUntil: now + (p.lockMs ?? 15 * 60_000) } : { failedCount: failed, lockedUntil: null };
}
export const isLocked = (s: LockState, now: number) => s.lockedUntil !== null && s.lockedUntil > now;
