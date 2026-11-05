export const OUTBOUNDER_ADMIN_EMAIL = 'd-dushmantha@knowledgecommunication.jp';

export function isOutbounderAdminEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === OUTBOUNDER_ADMIN_EMAIL;
}
