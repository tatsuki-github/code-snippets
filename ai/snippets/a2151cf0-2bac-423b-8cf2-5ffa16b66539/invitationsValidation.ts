const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateInvitationEmail(
  email: unknown,
): { ok: true; email: string } | { ok: false; status: 400; message: string } {
  if (!email || typeof email !== 'string') {
    return {
      ok: false,
      status: 400,
      message: 'メールアドレスを入力してください。',
    };
  }
  if (!EMAIL_REGEX.test(email)) {
    return {
      ok: false,
      status: 400,
      message: '有効なメールアドレスを入力してください。',
    };
  }
  return { ok: true, email };
}

export function invitationServiceUnavailableMessage(isDevelopment: boolean): string {
  return isDevelopment
    ? '外部ユーザー招待機能は現在利用できません。管理者に問い合わせてください。'
    : 'サービスを利用できません。';
}
