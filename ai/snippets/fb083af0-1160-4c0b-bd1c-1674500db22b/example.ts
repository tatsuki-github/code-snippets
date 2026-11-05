import { generatePin, hashPin, isLocked, onFailure, verifyPin, type LockState } from './pin';

const PEPPER = process.env.PIN_PEPPER ?? 'change-me-to-a-long-random-secret'; // 環境変数で渡す（DB とは別の場所に置く）
const pin = generatePin(6); // 本人へ 1 度だけ伝える。保存するのはハッシュだけ
const stored = hashPin(PEPPER, 'employee:42', pin);

let lock: LockState = { failedCount: 0, lockedUntil: null };
const now = Date.now();
if (isLocked(lock, now)) throw new Error('ロック中です');
if (!verifyPin(PEPPER, 'employee:42', '000000', stored)) lock = onFailure(lock, now); // 5 回連続で失敗すると 15 分ロック
console.log(lock.failedCount, verifyPin(PEPPER, 'employee:42', pin, stored));
