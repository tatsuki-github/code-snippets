/**
 * 認証まわりの定数
 * - 許可ドメイン: @knowledgecommunication.jp のユーザーのみルートページ（ダッシュボード）およびそのAPIを利用可能
 * - admin: 以下の3メールのみ /api/admin/* にアクセス可能
 */
export const ALLOWED_DOMAIN = '@knowledgecommunication.jp';

export const ADMIN_EMAILS: readonly string[] = [
  't-tsuchiyama@knowledgecommunication.jp',
  's-fujimoto@knowledgecommunication.jp',
  'd-dushmantha@knowledgecommunication.jp',
  't-kurogi@knowledgecommunication.jp',
];

export function isAllowedDomain(email: string | null | undefined): boolean {
  if (!email || typeof email !== 'string') return false;
  return email.toLowerCase().endsWith(ALLOWED_DOMAIN);
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email || typeof email !== 'string') return false;
  return (ADMIN_EMAILS as readonly string[]).includes(email.toLowerCase());
}
