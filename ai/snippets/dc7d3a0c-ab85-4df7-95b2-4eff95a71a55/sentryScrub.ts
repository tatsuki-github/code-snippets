/**
 * Sentry に送る前に、イベント・パンくず・トランザクションから個人情報と秘密情報を落とす（beforeSend / beforeBreadcrumb / beforeSendTransaction 用）。
 * - 落とすもの: Cookie、Authorization・Set-Cookie・API キーなどのヘッダー、password / token / secret などのキーの値、
 *   文字列中のメールアドレス・Bearer トークン・JWT らしき文字列、ユーザーの email / ip_address / username（id だけ残す）、URL のクエリの秘密っぽい値。
 * - SDK の dataCollection で集める範囲を絞っても、例外のメッセージ・fetch のパンくず・独自の extra には個人情報が入りうるので、ここで落とす。
 * 実行時に @sentry/nextjs を読み込まない（型だけ）。ブラウザ・Node.js・Edge のどこでも動く。
 */
import type { Breadcrumb, ErrorEvent, init } from '@sentry/nextjs';

/** @sentry/nextjs は TransactionEvent を export しないので、init のオプションから取り出す。 */
export type TransactionEvent = Parameters<NonNullable<NonNullable<Parameters<typeof init>[0]>['beforeSendTransaction']>>[0];

export const FILTERED = '[Filtered]';

/** 値を落とすキー（区切り - _ と大文字小文字を無視した部分一致）。 */
const SENSITIVE_PARTS = ['password', 'passwd', 'secret', 'token', 'apikey', 'authorization', 'cookie', 'credential', 'privatekey', 'creditcard', 'cardnumber', 'mynumber'];
/** 値を落とすキー（単語として一致。telemetry の tel のような誤検知を避ける）。 */
const SENSITIVE_WORDS = new Set(['email', 'mail', 'phone', 'tel', 'mobile', 'ssn', 'cvv', 'cvc', 'address', 'session', 'birthday', 'dob']);
/** 丸ごと落とすヘッダー。 */
const SENSITIVE_HEADERS = new Set(['authorization', 'proxy-authorization', 'cookie', 'set-cookie', 'x-api-key', 'api-key', 'x-auth-token', 'x-csrf-token', 'x-forwarded-for', 'x-real-ip', 'cf-connecting-ip', 'true-client-ip']);

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const BEARER = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g;
/** 秘密っぽいクエリ（?token=...&api_key=...）。 */
const SECRET_QUERY = /([?&](?:[^=&#]*(?:token|key|secret|password|code|signature|sig|session)[^=&#]*)=)[^&#]*/gi;

export function isSensitiveKey(key: string): boolean {
  const flat = key.toLowerCase().replace(/[-_.\s]/g, '');
  if (SENSITIVE_PARTS.some((s) => flat.includes(s))) return true;
  // userEmail / phone_number / ip-address → ['user', 'email'] などの単語に分ける
  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/);
  return words.some((w) => SENSITIVE_WORDS.has(w));
}

/** 文字列中のメール・トークン・秘密のクエリを伏せる。 */
export function scrubString(s: string): string {
  return s.replace(BEARER, `$1 ${FILTERED}`).replace(JWT, FILTERED).replace(EMAIL, FILTERED).replace(SECRET_QUERY, `$1${FILTERED}`);
}

/** オブジェクトを再帰的にたどり、秘密のキーの値を伏せ、文字列を scrubString する（深さ・件数に上限）。 */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return scrubString(value);
  if (value === null || typeof value !== 'object') return value;
  if (depth > 8) return FILTERED;
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => scrubValue(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) out[k] = isSensitiveKey(k) ? FILTERED : scrubValue(v, depth + 1);
  return out;
}

export function scrubHeaders(headers: Record<string, string> | undefined): Record<string, string> | undefined {
  if (!headers) return headers;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    if (SENSITIVE_HEADERS.has(k.toLowerCase())) continue;
    out[k] = isSensitiveKey(k) ? FILTERED : scrubString(v);
  }
  return out;
}

type QueryString = NonNullable<NonNullable<ErrorEvent['request']>['query_string']>;
function scrubQuery(q: QueryString): QueryString {
  if (typeof q === 'string') return scrubString(q.startsWith('?') ? q : `?${q}`).replace(/^\?/, '');
  if (Array.isArray(q)) return q.map(([k, v]) => [k, isSensitiveKey(k) || /token|key|secret|code|sig/i.test(k) ? FILTERED : scrubString(v)] as [string, string]);
  return Object.fromEntries(Object.entries(q).map(([k, v]) => [k, isSensitiveKey(k) || /token|key|secret|code|sig/i.test(k) ? FILTERED : scrubString(v)]));
}

/** イベント共通の処理（エラーとトランザクションの両方）。元のイベントを書き換えて返す。 */
function scrubCommon<E extends ErrorEvent | TransactionEvent>(event: E): E {
  if (event.request) {
    const r = event.request;
    delete r.cookies;
    r.headers = scrubHeaders(r.headers);
    if (r.url) r.url = scrubString(r.url);
    if (r.query_string !== undefined) r.query_string = scrubQuery(r.query_string);
    if (r.data !== undefined) r.data = scrubValue(r.data);
    delete r.env;
  }
  if (event.user) {
    // id（自前の不透明な ID）だけ残す。メール・IP・ユーザー名は送らない
    event.user = event.user.id !== undefined ? { id: event.user.id } : {};
  }
  if (event.message) event.message = scrubString(event.message);
  if (event.transaction) event.transaction = scrubString(event.transaction);
  if (event.extra) event.extra = scrubValue(event.extra) as typeof event.extra;
  if (event.contexts) event.contexts = scrubValue(event.contexts) as typeof event.contexts;
  if (event.tags) event.tags = scrubValue(event.tags) as typeof event.tags;
  if (event.breadcrumbs) event.breadcrumbs = event.breadcrumbs.map((b: Breadcrumb) => scrubBreadcrumb(b)).filter((b): b is Breadcrumb => b !== null);
  return event;
}

/** beforeSend: エラー イベントから個人情報を落とす。 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  scrubCommon(event);
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = scrubString(ex.value);
  }
  return event;
}

/** beforeSendTransaction: トランザクション（性能の計測）の URL・属性から個人情報を落とす。 */
export function scrubTransaction(event: TransactionEvent): TransactionEvent {
  scrubCommon(event);
  for (const span of event.spans ?? []) {
    if (span.description) span.description = scrubString(span.description);
    if (span.data) span.data = scrubValue(span.data) as typeof span.data;
  }
  return event;
}

/** beforeBreadcrumb: パンくず（console・fetch・UI のクリック）を伏せる。console.debug は捨てる。 */
export function scrubBreadcrumb(b: Breadcrumb): Breadcrumb | null {
  if (b.category === 'console' && b.level === 'debug') return null;
  return {
    ...b,
    ...(b.message !== undefined && { message: scrubString(b.message) }),
    ...(b.data !== undefined && { data: scrubValue(b.data) as Breadcrumb['data'] }),
  };
}
