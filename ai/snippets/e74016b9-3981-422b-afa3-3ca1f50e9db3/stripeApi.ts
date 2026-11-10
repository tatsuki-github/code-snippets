/** Stripe API を SDK なしで呼ぶ最小クライアント（Workers/Edge でも動く）。ネストしたパラメーターのフォームエンコード、冪等性キー、エラー整形、サブスク状態の判定を含む。 */
export type StripeParams = { [key: string]: string | number | boolean | null | undefined | StripeParams | StripeParams[] | (string | number)[] };

/** Stripe 形式(a[b][0][c]=1)にエンコードする。undefined/null は省略、空文字は未設定扱いとして送る。 */
export function encodeStripeForm(params: StripeParams, prefix = ''): string[] {
  const pairs: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) {
      v.forEach((item, i) => {
        if (typeof item === 'object') pairs.push(...encodeStripeForm(item as StripeParams, `${key}[${i}]`));
        else pairs.push(`${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(String(item))}`);
      });
    } else if (typeof v === 'object') pairs.push(...encodeStripeForm(v, key));
    else pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return pairs;
}

export class StripeError extends Error {
  constructor(public readonly status: number, public readonly type: string, public readonly code: string | undefined, message: string, public readonly requestId?: string) {
    super(message);
    this.name = 'StripeError';
  }
}
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; headers: { get(n: string): string | null }; json(): Promise<unknown> }>;

export async function stripeRequest<T = Record<string, unknown>>(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  params: StripeParams,
  o: { apiKey: string; idempotencyKey?: string; apiVersion?: string; fetchImpl?: Fetch },
): Promise<T> {
  if (!/^\/v1\/[a-z0-9_/{}.\-]+$/i.test(path) || path.includes('..') || path.includes('//')) throw new RangeError('path must start with /v1/');
  const form = encodeStripeForm(params).join('&');
  const headers: Record<string, string> = { Authorization: `Bearer ${o.apiKey}`, 'Content-Type': 'application/x-www-form-urlencoded' };
  if (o.idempotencyKey && method === 'POST') headers['Idempotency-Key'] = o.idempotencyKey;
  if (o.apiVersion) headers['Stripe-Version'] = o.apiVersion;
  const url = `https://api.stripe.com${path}${method === 'GET' && form ? `?${form}` : ''}`;
  const res = await (o.fetchImpl ?? (fetch as unknown as Fetch))(url, { method, headers, body: method === 'GET' ? undefined : form });
  const json = await res.json().catch(() => undefined);
  const requestId = res.headers.get('request-id') ?? undefined;
  if (!res.ok) {
    const { error } = (json ?? {}) as { error?: { type?: string; code?: string; message?: string } };
    throw new StripeError(res.status, error?.type ?? 'api_error', error?.code, error?.message ?? `Stripe error (HTTP ${res.status})`, requestId);
  }
  if (json == null && res.status !== 204) throw new StripeError(res.status, 'api_error', 'invalid_response', 'Stripe returned an invalid JSON response', requestId);
  return (json ?? {}) as T;
}

/**
 * Checkout セッション作成（金額はクライアントから受け取らず、サーバー側で決める）。
 * 価格は登録済みの priceId、または予約など都度決まる金額なら priceData（税込の最小通貨単位）で指定する。
 * expiresAt は UNIX 秒（Stripe の制約: 作成から 30 分〜24 時間後。範囲外は送る前に例外にする）。明細は 1 行のみ（複数明細・割引の内訳は自社の注文データで管理し、合計を 1 行にまとめるか、stripeRequest で line_items を直接指定する）。metadata は Webhook で突き合わせるキーを入れる。
 */
export const createCheckoutSession = (o: { apiKey: string; priceId?: string; priceData?: { currency: string; unitAmount: number; name: string }; quantity?: number; mode: 'payment' | 'subscription'; successUrl: string; cancelUrl: string; customerId?: string; customerEmail?: string; clientReferenceId?: string; expiresAt?: number; metadata?: Record<string, string>; idempotencyKey?: string; fetchImpl?: Fetch; /** expiresAt の検査に使う現在時刻(UNIX 秒)。テストで時計を固定するときに渡す。 */ nowSec?: number }) => {
  if (o.expiresAt !== undefined) {
    // Stripe は「作成から 30 分以上 24 時間以内」しか受け付けない。注文作成時刻から 30 分ちょうどに設定すると、セッション作成が少し遅れただけで拒否される
    const left = o.expiresAt - (o.nowSec ?? Date.now() / 1000);
    if (!(left >= 30 * 60 && left <= 24 * 3600)) throw new RangeError('expiresAt must be between 30 minutes and 24 hours from now (Stripe limit)');
  }
  if (!o.priceId === !o.priceData) throw new RangeError('priceId か priceData のどちらか一方を指定してください');
  const item = o.priceId ? { price: o.priceId, quantity: o.quantity ?? 1 } : { price_data: { currency: o.priceData!.currency.toLowerCase(), unit_amount: o.priceData!.unitAmount, product_data: { name: o.priceData!.name } }, quantity: o.quantity ?? 1 };
  return stripeRequest<{ id: string; url: string; payment_intent?: string | null }>(
    'POST',
    '/v1/checkout/sessions',
    { mode: o.mode, line_items: [item], success_url: o.successUrl, cancel_url: o.cancelUrl, customer: o.customerId, customer_email: o.customerId ? undefined : o.customerEmail, client_reference_id: o.clientReferenceId, expires_at: o.expiresAt, metadata: o.metadata },
    o,
  );
};

/** 返金（payment_intent の全額、または amount 指定の一部）。idempotencyKey を必ず付けて二重返金を防ぐ。 */
export const createRefund = (o: { apiKey: string; paymentIntent: string; amount?: number; idempotencyKey: string; fetchImpl?: Fetch }) =>
  stripeRequest<{ id: string; status: string }>('POST', '/v1/refunds', { payment_intent: o.paymentIntent, amount: o.amount }, o);

export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'unpaid' | 'canceled' | 'incomplete' | 'incomplete_expired' | 'paused';
/** 機能を利用させてよいか。past_due は猶予期間として許可するかを選べる。 */
export function hasAccess(status: SubscriptionStatus, o: { allowPastDue?: boolean } = {}): boolean {
  return status === 'active' || status === 'trialing' || (status === 'past_due' && (o.allowPastDue ?? false));
}
