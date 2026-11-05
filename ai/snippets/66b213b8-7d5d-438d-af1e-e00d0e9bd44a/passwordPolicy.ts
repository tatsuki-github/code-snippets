/** Entra ID password policy helpers (complexity + friendly error mapping). */

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 256;

export const MSG_PASSWORD_TOO_SHORT = `パスワードは${MIN_PASSWORD_LENGTH}文字以上にしてください。`;
export const MSG_PASSWORD_TOO_LONG = `パスワードは${MAX_PASSWORD_LENGTH}文字以内にしてください。`;
export const MSG_PASSWORD_COMPLEXITY =
  'パスワードの強度が足りません。大文字・小文字・数字・記号のうち3種類以上を含め、8文字以上にしてください。';
export const MSG_PASSWORD_BANNED =
  'このパスワードは推測されやすいため使用できません。一般的な単語や並びを避け、別のパスワードを設定してください。';
export const MSG_PASSWORD_RECENTLY_USED = '最近使用したパスワードは使えません。';
export const MSG_PASSWORD_INVALID_CHARS = 'パスワードに使用できない文字が含まれています。';
export const MSG_ORG_ACCOUNT_UNSUPPORTED =
  'Microsoft（組織）アカウントではパスワードリセットはできません。メールアドレスで登録した方のみ対象です。';

/** Symbol class aligned with Microsoft Entra password policy docs. */
const SYMBOL_RE = /[-@#$%^&*_!+=[\]{}|\\:',.?/`~"();<> ]/;

export type PasswordValidationResult = { ok: true } | { ok: false; message: string };

export function countPasswordCharacterClasses(password: string): number {
  let count = 0;
  if (/[A-Z]/.test(password)) count += 1;
  if (/[a-z]/.test(password)) count += 1;
  if (/[0-9]/.test(password)) count += 1;
  if (SYMBOL_RE.test(password)) count += 1;
  return count;
}

/**
 * Validates length and Entra-documented complexity (3 of 4 character classes).
 * Does not replicate Entra's banned-password list.
 */
export function validatePasswordComplexity(password: string): PasswordValidationResult {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, message: MSG_PASSWORD_TOO_SHORT };
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return { ok: false, message: MSG_PASSWORD_TOO_LONG };
  }
  if (countPasswordCharacterClasses(password) < 3) {
    return { ok: false, message: MSG_PASSWORD_COMPLEXITY };
  }
  return { ok: true };
}

function collectErrorText(data: unknown): string {
  if (data == null) return '';
  if (typeof data === 'string') return data;
  if (typeof data !== 'object') return String(data);
  const obj = data as Record<string, unknown>;
  const parts: string[] = [];
  const desc = obj.error_description ?? obj.message;
  if (typeof desc === 'string' && desc.trim()) parts.push(desc);
  if (Array.isArray(obj.error_codes)) {
    parts.push(obj.error_codes.map(String).join(' '));
  }
  if (typeof obj.suberror === 'string') parts.push(obj.suberror);
  if (typeof obj.error === 'string') parts.push(obj.error);
  try {
    parts.push(JSON.stringify(obj));
  } catch {
    /* ignore */
  }
  return parts.join(' ');
}

function mapPasswordSuberror(sub: string | undefined): string | null {
  switch (sub) {
    case 'password_too_weak':
      return MSG_PASSWORD_COMPLEXITY;
    case 'password_too_short':
      return MSG_PASSWORD_TOO_SHORT;
    case 'password_too_long':
      return MSG_PASSWORD_TOO_LONG;
    case 'password_recently_used':
      return MSG_PASSWORD_RECENTLY_USED;
    case 'password_banned':
      return MSG_PASSWORD_BANNED;
    case 'password_is_invalid':
      return MSG_PASSWORD_INVALID_CHARS;
    default:
      return null;
  }
}

/** Strip Entra diagnostic metadata from residual error text. */
export function stripEntraDiagnostics(text: string): string {
  return text
    .replace(/\s*Trace ID:\s*[^\s.]+\.?/gi, '')
    .replace(/\s*Correlation ID:\s*[^\s.]+\.?/gi, '')
    .replace(/\s*Timestamp:\s*[^\n.]+\.?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Maps Entra External ID / native-auth password errors to Japanese user messages.
 * Checks suberror and AADSTS codes before falling back to cleaned description.
 */
export function mapEntraPasswordError(data: unknown, fallback: string): string {
  const text = collectErrorText(data);
  const obj = data != null && typeof data === 'object' ? (data as Record<string, unknown>) : null;

  if (
    text.includes('AADSTS500222') ||
    text.toLowerCase().includes('native credential recovery')
  ) {
    return MSG_ORG_ACCOUNT_UNSUPPORTED;
  }

  if (obj?.error === 'user_not_found') {
    return 'このメールアドレスは登録されていません。';
  }
  if (obj?.error === 'invalid_grant' && obj?.suberror === 'invalid_oob_value') {
    return '確認コードが正しくありません。';
  }

  const subMapped = mapPasswordSuberror(typeof obj?.suberror === 'string' ? obj.suberror : undefined);
  if (subMapped) return subMapped;

  // AADSTS399250: New password is weak
  if (/AADSTS399250/i.test(text) || /\bpassword is weak\b/i.test(text)) {
    return MSG_PASSWORD_COMPLEXITY;
  }
  // AADSTS399249: New password is banned
  if (/AADSTS399249/i.test(text) || /\bpassword is banned\b/i.test(text)) {
    return MSG_PASSWORD_BANNED;
  }

  // Generic password policy phrases in English descriptions
  if (/\bpassword_too_weak\b/i.test(text) || /\btoo weak\b/i.test(text)) {
    return MSG_PASSWORD_COMPLEXITY;
  }
  if (/\bpassword_banned\b/i.test(text) || /\bpassword is banned\b/i.test(text)) {
    return MSG_PASSWORD_BANNED;
  }
  if (/\bpassword_recently_used\b/i.test(text) || /\brecently used\b/i.test(text)) {
    return MSG_PASSWORD_RECENTLY_USED;
  }
  if (/\bpassword_too_short\b/i.test(text)) return MSG_PASSWORD_TOO_SHORT;
  if (/\bpassword_too_long\b/i.test(text)) return MSG_PASSWORD_TOO_LONG;
  if (/\bpassword_is_invalid\b/i.test(text)) return MSG_PASSWORD_INVALID_CHARS;

  const desc = obj?.error_description ?? obj?.message;
  if (typeof desc === 'string' && desc.trim()) {
    const cleaned = stripEntraDiagnostics(desc.trim());
    // Still looks like a raw AADSTS blob — prefer fallback over English diagnostics
    if (/^AADSTS\d+/i.test(cleaned)) {
      return fallback;
    }
    return cleaned || fallback;
  }

  return fallback;
}

/**
 * Map a raw message string (e.g. already extracted by the API) for client/server safety nets.
 */
export function mapEntraPasswordErrorMessage(rawMessage: string | null | undefined, fallback: string): string {
  if (typeof rawMessage !== 'string' || !rawMessage.trim()) return fallback;
  return mapEntraPasswordError({ error_description: rawMessage.trim() }, fallback);
}
