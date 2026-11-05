import { checkPasswordPolicy, checkToken, issueToken } from './passwordReset';

const { token, tokenHash, expiresAt } = await issueToken(); // DB には tokenHash と expiresAt を保存
const link = `https://app.example.com/reset?token=${token}`; // メールで送る
console.log(link);

const result = await checkToken(token, { tokenHash, expiresAt, usedAt: null });
if (result.ok) {
  const policy = checkPasswordPolicy('a-long-passphrase-2026', { email: 'taro@example.com' });
  console.log(policy.ok); // true なら新パスワードを保存し、usedAt を記録して全セッションを失効させる
}
