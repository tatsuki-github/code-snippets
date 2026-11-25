import { generateRecoveryCodes, recoveryCodesText, useRecoveryCode, type RecoveryState } from './recoveryCodes';

// 多要素認証を有効にした直後: コードを 1 回だけ見せ、ハッシュだけを保存する
const { plain, state } = await generateRecoveryCodes(10);
console.log(recoveryCodesText(plain, 'Example 業務システム', new Date()));
const db = new Map<string, RecoveryState>([['u-42', state]]);

// ログイン画面の「リカバリーコードを使う」（試行回数の制限は別に必ずかける）
export async function loginWithRecoveryCode(userId: string, input: string) {
  const current = db.get(userId);
  if (!current) return { ok: false, message: 'リカバリーコードが登録されていません' };
  const r = await useRecoveryCode(current, input);
  if (!r.ok) return { ok: false, message: r.reason === 'already_used' ? 'このコードは使用済みです' : 'コードが正しくありません' };
  db.set(userId, r.state); // 本番は revision つきの更新で（同時に使われても 1 回だけ成功させる）
  // 本人へ「リカバリーコードでログインがありました」と通知する
  return { ok: true, message: r.lowWarning ? `残りのコードは ${r.remaining} 個です。作り直してください` : 'ログインしました' };
}

console.log(await loginWithRecoveryCode('u-42', plain[0]!.toLowerCase()));
