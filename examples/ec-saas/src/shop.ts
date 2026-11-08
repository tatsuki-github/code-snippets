import type { DatabaseSync } from 'node:sqlite';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { issueNumber } from './lib/documentNumber';
import { transaction, withActor, processOnce } from './lib/sqliteDb';
import { isValidPostalCode, normalizePostalCode } from './lib/postalCode';
import { parsePhone } from './lib/jpPhone';
import { prefectureCode, PREFECTURES } from './lib/geo';
import { verifyStripeSignature } from './lib/webhookSignature';
import { deliverWebhook, nextAttemptAt, type WebhookEvent } from './lib/webhookDelivery';
import { priceOrder, PricingError, type Coupon, type PriceLine } from './pricing';
import type { Payments } from './payments';

export class ShopError extends Error {
  constructor(public readonly code: 'not_found' | 'invalid' | 'conflict' | 'out_of_stock' | 'coupon_invalid' | 'payment_failed' | 'bad_signature', message: string, public readonly details?: unknown) {
    super(message);
    this.name = 'ShopError';
  }
}
export type OrderStatus = 'pending_payment' | 'paid' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';
export type OrderEvent = 'pay' | 'cancel' | 'ship' | 'deliver' | 'refund';
export const orderFlow = defineMachine<OrderStatus, OrderEvent>({
  initial: 'pending_payment',
  final: ['cancelled', 'refunded'],
  transitions: [
    { from: 'pending_payment', event: 'pay', to: 'paid' },
    { from: 'pending_payment', event: 'cancel', to: 'cancelled' },
    { from: 'paid', event: 'ship', to: 'shipped' },
    { from: 'shipped', event: 'deliver', to: 'delivered' },
    { from: ['paid', 'shipped', 'delivered'], event: 'refund', to: 'refunded' },
  ],
});

/** 支払い期限。Stripe の決済セッションは「作成から 30 分以上先」しか有効期限にできないため、30 分ちょうどにすると作成が少し遅れただけで拒否される。余裕を見て 35 分。 */
export const PAYMENT_WINDOW_MIN = 35;
export type CheckoutInput = {
  items: { sku: string; qty: number }[]; couponCode?: string;
  customer: { email: string; name: string; phone: string; postalCode: string; prefecture: string; address: string };
  successUrl: string; cancelUrl: string;
};
export type ShopConfig = {
  db: DatabaseSync; payments: Payments; now?: () => Date;
  /** Webhook 配信の送信先ホストを DNS 解決して検査する(本番は dns.lookup)。 */
  resolve?: (host: string) => Promise<string[]>; fetchImpl?: Parameters<typeof deliverWebhook>[0]['fetchImpl'];
};
type ShopRow = { id: string; code: string; status: string; stripe_webhook_secret: string | null; shipping_flat: number; shipping_remote_extra: number; free_shipping_over: number | null };
type OrderRow = { id: string; shop_id: string; number: string; status: OrderStatus; email: string; total: number; session_id: string | null; checkout_url: string | null; payment_intent: string | null; expires_at: string; version: number };
const emailKey = (e: string) => e.normalize('NFKC').trim().toLowerCase();

export function createShop(cfg: ShopConfig) {
  const { db } = cfg;
  const now = cfg.now ?? (() => new Date());
  const iso = () => now().toISOString();

  const shopByKey = (key: string): ShopRow => {
    const s = db.prepare("SELECT * FROM shops WHERE public_key = ? AND status = 'active'").get(key) as ShopRow | undefined;
    if (!s) throw new ShopError('not_found', 'ショップが見つかりません');
    return s;
  };

  // ---- 通知(Webhook)の積み込み: 注文の変更と同じトランザクションで行う
  function emit(shopId: string, type: string, data: unknown) {
    const endpoints = db.prepare('SELECT id FROM webhook_endpoints WHERE shop_id = ? AND active = 1').all(shopId) as { id: string }[];
    if (endpoints.length === 0) return;
    const event: WebhookEvent = { id: `evt_${crypto.randomUUID()}`, type, createdAt: iso(), data };
    for (const e of endpoints) {
      db.prepare('INSERT INTO webhook_deliveries (id, endpoint_id, shop_id, event_id, event_type, payload, next_attempt_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(crypto.randomUUID(), e.id, shopId, event.id, type, JSON.stringify(event), now().getTime(), iso());
    }
  }
  const orderSummary = (o: { id: string; number: string; status: string; total: number }) => ({ id: o.id, number: o.number, status: o.status, total: o.total });

  /** 価格の見積もり(在庫・クーポン回数は動かさない)。 */
  function quote(shopKey: string, input: Pick<CheckoutInput, 'items' | 'couponCode'> & { prefecture: string }) {
    const shop = shopByKey(shopKey);
    const { priced } = compute(shop, input, false);
    return { subtotal: priced.subtotal, discount: priced.discount, shipping: priced.shipping, total: priced.total, taxTotal: priced.taxTotal, byRate: priced.byRate };
  }

  type VariantRow = { id: string; sku: string; label: string; price: number; tax_rate: 8 | 10; stock: number; title: string };
  function compute(shop: ShopRow, input: { items: { sku: string; qty: number }[]; couponCode?: string; prefecture: string }, strictStock: boolean) {
    const skus = input.items.map((i) => i.sku);
    if (input.items.length === 0 || input.items.length > 50) throw new ShopError('invalid', '商品は 1〜50 点で指定してください');
    if (new Set(skus).size !== skus.length) throw new ShopError('invalid', '同じ商品が複数行にあります。数量をまとめてください');
    if (prefectureCode(input.prefecture) === null) throw new ShopError('invalid', '都道府県を正しく指定してください');
    const variants = input.items.map((i) => {
      const v = db.prepare('SELECT v.id, v.sku, v.label, v.price, v.tax_rate, v.stock, p.title FROM variants v JOIN products p ON p.id = v.product_id WHERE v.shop_id = ? AND v.sku = ? AND v.active = 1 AND p.active = 1').get(shop.id, i.sku) as VariantRow | undefined;
      if (!v) throw new ShopError('not_found', `商品が見つかりません: ${i.sku.slice(0, 40)}`);
      if (!Number.isInteger(i.qty) || i.qty < 1 || i.qty > 99) throw new ShopError('invalid', `${v.title}: 数量は 1〜99 で指定してください`);
      if (strictStock && v.stock < i.qty) throw new ShopError('out_of_stock', `${v.title}: 在庫が足りません`);
      return v;
    });
    let coupon: (Coupon & { id: string }) | null = null;
    if (input.couponCode) {
      const c = db.prepare('SELECT id, code, kind, value, min_subtotal, max_uses, used, expires_at, active FROM coupons WHERE shop_id = ? AND code = ?').get(shop.id, input.couponCode.normalize('NFKC').trim().toUpperCase()) as
        { id: string; code: string; kind: 'percent' | 'fixed'; value: number; min_subtotal: number; max_uses: number | null; used: number; expires_at: string | null; active: number } | undefined;
      // 存在しない・無効・期限切れ・上限到達は同じ文言にする(コードの有無を探られないように)
      if (!c || !c.active || (c.expires_at && c.expires_at <= iso()) || (c.max_uses !== null && c.used >= c.max_uses)) throw new ShopError('coupon_invalid', 'このクーポンは使えません');
      coupon = { id: c.id, code: c.code, kind: c.kind, value: c.value, minSubtotal: c.min_subtotal };
    }
    const lines: PriceLine[] = variants.map((v, i) => ({ sku: v.sku, unitPrice: v.price, taxRate: v.tax_rate, qty: input.items[i]!.qty }));
    try {
      const priced = priceOrder(lines, { coupon, prefecture: input.prefecture, shipping: { flat: shop.shipping_flat, remoteExtra: shop.shipping_remote_extra, freeOver: shop.free_shipping_over } });
      return { priced, variants, coupon };
    } catch (e) {
      if (e instanceof PricingError) throw new ShopError(e.code === 'coupon_min_subtotal' ? 'coupon_invalid' : 'invalid', e.message);
      throw e;
    }
  }

  /** 注文の作成: 在庫の引当・クーポンの消費・採番・登録・通知の積み込みを 1 つのトランザクションで行う。 */
  function createOrder(shopKey: string, input: CheckoutInput) {
    const shop = shopByKey(shopKey);
    const c = input.customer;
    const email = c.email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) throw new ShopError('invalid', 'メールアドレスの形式が正しくありません');
    if (!c.name.trim() || c.name.length > 100 || !c.address.trim() || c.address.length > 200) throw new ShopError('invalid', 'お名前とご住所を正しく入力してください');
    if (!isValidPostalCode(c.postalCode)) throw new ShopError('invalid', '郵便番号は 7 桁で入力してください');
    const phone = parsePhone(c.phone);
    if (!phone || phone.kind === 'unknown') throw new ShopError('invalid', '電話番号の形式が正しくありません');
    const prefecture = PREFECTURES[(prefectureCode(c.prefecture) ?? 0) - 1];
    if (!prefecture) throw new ShopError('invalid', '都道府県を正しく指定してください');
    return transaction(db, () => {
      const { priced, variants, coupon } = compute(shop, { items: input.items, couponCode: input.couponCode, prefecture }, true);
      // 在庫は「足りるときだけ減らす」1 文で引き当てる(同時注文でマイナスにしない)
      variants.forEach((v, i) => { if (db.prepare('UPDATE variants SET stock = stock - ? WHERE id = ? AND stock >= ?').run(input.items[i]!.qty, v.id, input.items[i]!.qty).changes === 0) throw new ShopError('out_of_stock', `${v.title}: 在庫が足りません`); });
      const id = crypto.randomUUID();
      if (coupon) {
        // 利用回数の上限と「1 人 1 回」を、判定と消費を同時に行う文で守る
        const used = db.prepare('UPDATE coupons SET used = used + 1 WHERE id = ? AND (max_uses IS NULL OR used < max_uses)').run(coupon.id).changes;
        if (used === 0) throw new ShopError('coupon_invalid', 'このクーポンは使えません');
        try { db.prepare('INSERT INTO coupon_redemptions (coupon_id, email_key, order_id) VALUES (?, ?, ?)').run(coupon.id, emailKey(email), id); } catch (e) {
          if (/UNIQUE/.test((e as Error).message)) throw new ShopError('coupon_invalid', 'このクーポンはご利用済みです');
          throw e;
        }
      }
      const { number } = issueNumber(db, { prefix: shop.code, period: 'month' }, now());
      const expires = new Date(now().getTime() + PAYMENT_WINDOW_MIN * 60_000).toISOString();
      db.prepare(`INSERT INTO orders (id, shop_id, number, status, email, name, phone, postal_code, prefecture, address, subtotal, discount, shipping, total, tax_total, by_rate, coupon_code, expires_at, created_at)
        VALUES (?, ?, ?, 'pending_payment', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(id, shop.id, number, email, c.name.trim(), phone.digits, normalizePostalCode(c.postalCode), prefecture, c.address.trim(), priced.subtotal, priced.discount, priced.shipping, priced.total, priced.taxTotal, JSON.stringify(priced.byRate), coupon?.code ?? null, expires, iso());
      for (const l of priced.lines) {
        const v = variants.find((x) => x.sku === l.sku)!;
        db.prepare('INSERT INTO order_lines (order_id, sku, title, unit_price, tax_rate, qty, amount, discounted) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, l.sku, `${v.title}${v.label ? ` ${v.label}` : ''}`, l.unitPrice, l.taxRate, l.qty, l.amount, l.discounted);
      }
      emit(shop.id, 'order.created', orderSummary({ id, number, status: 'pending_payment', total: priced.total }));
      return { id, number, status: 'pending_payment' as OrderStatus, total: priced.total, subtotal: priced.subtotal, discount: priced.discount, shipping: priced.shipping, taxTotal: priced.taxTotal, byRate: priced.byRate, expiresAt: expires };
    });
  }

  /** 決済セッションを用意する(何度呼んでも同じ注文には同じセッション)。失敗したら注文を取り消して在庫・クーポンを戻す。 */
  async function ensureCheckout(orderId: string, urls: { successUrl: string; cancelUrl: string }): Promise<string | null> {
    const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as (OrderRow & { number: string }) | undefined;
    if (!o) throw new ShopError('not_found', '注文が見つかりません');
    if (o.status !== 'pending_payment') return null;
    if (o.checkout_url) return o.checkout_url;
    try {
      const s = await cfg.payments.createCheckout({ orderId: o.id, orderNumber: o.number, amount: o.total, email: o.email, successUrl: urls.successUrl, cancelUrl: urls.cancelUrl, expiresAtSec: Math.floor(new Date(o.expires_at).getTime() / 1000), idempotencyKey: `checkout-${o.id}` });
      db.prepare('UPDATE orders SET session_id = ?, checkout_url = ? WHERE id = ? AND session_id IS NULL').run(s.sessionId, s.url, o.id);
      return (db.prepare('SELECT checkout_url AS u FROM orders WHERE id = ?').get(o.id) as { u: string }).u;
    } catch (e) {
      cancelPending(o.id, 'payment_session_failed');
      throw new ShopError('payment_failed', '決済の準備に失敗しました。時間をおいてもう一度お試しください', (e as Error).message);
    }
  }

  const releaseStockAndCoupon = (orderId: string) => {
    for (const l of db.prepare('SELECT ol.sku, ol.qty, o.shop_id FROM order_lines ol JOIN orders o ON o.id = ol.order_id WHERE ol.order_id = ?').all(orderId) as { sku: string; qty: number; shop_id: string }[]) db.prepare('UPDATE variants SET stock = stock + ? WHERE shop_id = ? AND sku = ?').run(l.qty, l.shop_id, l.sku);
    const red = db.prepare('SELECT coupon_id FROM coupon_redemptions WHERE order_id = ?').get(orderId) as { coupon_id: string } | undefined;
    if (red) { db.prepare('DELETE FROM coupon_redemptions WHERE order_id = ?').run(orderId); db.prepare('UPDATE coupons SET used = used - 1 WHERE id = ?').run(red.coupon_id); }
  };
  /** 未払いの注文を取り消す(在庫・クーポンを戻す)。すでに別の状態なら何もしない。 */
  function cancelPending(orderId: string, reason: string): boolean {
    return transaction(db, () => {
      const o = db.prepare('SELECT shop_id, number, total FROM orders WHERE id = ?').get(orderId) as { shop_id: string; number: string; total: number } | undefined;
      if (!o || db.prepare("UPDATE orders SET status = 'cancelled', version = version + 1 WHERE id = ? AND status = 'pending_payment'").run(orderId).changes === 0) return false;
      releaseStockAndCoupon(orderId);
      emit(o.shop_id, 'order.cancelled', { ...orderSummary({ id: orderId, number: o.number, status: 'cancelled', total: o.total }), reason });
      return true;
    });
  }
  /** 支払い期限を過ぎた注文をまとめて取り消す(定期実行)。 */
  function expireUnpaid(): number {
    const due = db.prepare("SELECT id FROM orders WHERE status = 'pending_payment' AND expires_at <= ?").all(iso()) as { id: string }[];
    return due.filter((o) => cancelPending(o.id, 'payment_expired')).length;
  }

  // ---- 決済事業者からの通知(Stripe)
  async function handleStripe(shopKey: string, rawBody: string, signature: string | null) {
    const shop = shopByKey(shopKey);
    if (!shop.stripe_webhook_secret || !(await verifyStripeSignature(rawBody, signature, shop.stripe_webhook_secret, 300, now().getTime()))) throw new ShopError('bad_signature', '署名を確認できません');
    let event: { id?: string; type?: string; data?: { object?: { id?: string; amount_total?: number; currency?: string; payment_intent?: string; client_reference_id?: string } } };
    try { event = JSON.parse(rawBody); } catch { throw new ShopError('invalid', 'JSON を読み取れません'); }
    if (!event.id || !event.type) throw new ShopError('invalid', 'イベントの形式が正しくありません');
    if (event.type !== 'checkout.session.completed') return { handled: false };
    const s = event.data?.object ?? {};
    // 同じイベントが再送されても 1 回だけ処理する。処理に失敗したら記録も戻り、再送で再処理できる
    const r = processOnce(db, `stripe:${shop.id}`, event.id, () => {
      const o = db.prepare('SELECT * FROM orders WHERE shop_id = ? AND (session_id = ? OR id = ?)').get(shop.id, s.id ?? '', s.client_reference_id ?? '') as (OrderRow & { number: string }) | undefined;
      if (!o) return 'unknown_order';
      const problem = (kind: string, detail: string) => (db.prepare('INSERT INTO payment_issues (shop_id, order_id, kind, detail, created_at) VALUES (?, ?, ?, ?, ?)').run(shop.id, o.id, kind, detail, iso()), emit(shop.id, 'order.payment_issue', { ...orderSummary({ ...o, status: o.status }), kind }), kind);
      // 金額・通貨が注文と違う入金は「支払い済み」にしない(改ざん・設定ミスの検知)
      if (s.amount_total !== o.total || s.currency !== 'jpy') return problem('amount_mismatch', `注文 ${o.total} 円 / 入金 ${String(s.amount_total)} ${String(s.currency)}`);
      if (o.status !== 'pending_payment') return o.status === 'cancelled' ? problem('paid_after_cancel', '取り消し後に入金されました。返金してください') : 'already_paid';
      db.prepare("UPDATE orders SET status = 'paid', paid_at = ?, payment_intent = ?, version = version + 1 WHERE id = ? AND status = 'pending_payment'").run(iso(), s.payment_intent ?? null, o.id);
      emit(shop.id, 'order.paid', orderSummary({ ...o, status: 'paid' }));
      return 'paid';
    });
    return { handled: true, first: r.first, result: r.first ? r.value : 'duplicate' };
  }

  // ---- 店舗スタッフの操作
  function load(shopId: string, id: string): OrderRow & { number: string } {
    const o = db.prepare('SELECT * FROM orders WHERE id = ? AND shop_id = ?').get(id, shopId) as (OrderRow & { number: string }) | undefined;
    if (!o) throw new ShopError('not_found', '注文が見つかりません'); // 他店の注文も同じ応答
    return o;
  }
  function transition(shopId: string, actor: string, id: string, event: Extract<OrderEvent, 'ship' | 'deliver' | 'cancel'>, input: { trackingNo?: string } = {}) {
    const o = load(shopId, id);
    if (event === 'cancel') { // 店舗からの取り消しは未払いのときだけ。支払い済みは返金で扱う
      let ok = false;
      try { orderFlow.next(o.status, 'cancel'); ok = true; } catch (e) { if (!(e instanceof TransitionError)) throw e; }
      if (!ok) throw new ShopError('conflict', `${o.status} の注文は取り消せません。支払い済みの注文は返金してください`);
      withActor(db, actor, () => cancelPending(id, 'merchant_cancelled'));
      return { id, status: 'cancelled' as OrderStatus };
    }
    if (event === 'ship' && !input.trackingNo) throw new ShopError('invalid', '出荷には追跡番号が必要です');
    let to: OrderStatus;
    try { to = orderFlow.next(o.status, event); } catch (e) { if (e instanceof TransitionError) throw new ShopError('conflict', e.message); throw e; }
    return withActor(db, actor, () => transaction(db, () => {
      if (db.prepare('UPDATE orders SET status = ?, tracking_no = COALESCE(?, tracking_no), version = version + 1 WHERE id = ? AND status = ?').run(to, input.trackingNo ?? null, id, o.status).changes === 0) throw new ShopError('conflict', '他の操作が先に行われました');
      emit(shopId, `order.${to}`, { ...orderSummary({ ...o, status: to }), ...(input.trackingNo ? { trackingNo: input.trackingNo } : {}) });
      return { id, status: to };
    }));
  }
  /** 返金: 先に決済事業者へ返金を依頼し、成功したら状態を変える(返金キーは注文 ID で固定。再実行しても二重返金にならない)。 */
  async function refund(shopId: string, actor: string, id: string) {
    const o = load(shopId, id);
    try { orderFlow.next(o.status, 'refund'); } catch (e) { if (e instanceof TransitionError) throw new ShopError('conflict', e.message); throw e; }
    if (!o.payment_intent) throw new ShopError('conflict', '決済情報がないため返金できません');
    try { await cfg.payments.refund({ paymentIntent: o.payment_intent, idempotencyKey: `refund-${o.id}` }); } catch (e) { throw new ShopError('payment_failed', '返金に失敗しました', (e as Error).message); }
    return withActor(db, actor, () => transaction(db, () => {
      if (db.prepare("UPDATE orders SET status = 'refunded', version = version + 1 WHERE id = ? AND status IN ('paid', 'shipped', 'delivered')").run(id).changes === 0) throw new ShopError('conflict', '他の操作が先に行われました');
      if (o.status === 'paid') releaseStockAndCoupon(id); // 出荷前の返金は在庫を戻す(出荷後は現物の返品を確認してから手動で戻す)
      emit(shopId, 'order.refunded', orderSummary({ ...o, status: 'refunded' }));
      return { id, status: 'refunded' as OrderStatus };
    }));
  }

  // ---- Webhook 配信(店舗の外部システムへ)
  /** 送信待ちのものを送る(定期実行)。送信前に「貸し出し」として次回時刻を先送りし、同時に動く別のワーカーが同じものを二重に送らないようにする。 */
  async function deliverDue(limit = 50): Promise<{ sent: number; delivered: number; failed: number }> {
    const nowMs = now().getTime();
    const claimed = transaction(db, () => {
      const rows = db.prepare("SELECT d.id, d.payload, d.attempts, e.url, e.secret, e.active FROM webhook_deliveries d JOIN webhook_endpoints e ON e.id = d.endpoint_id WHERE d.status = 'pending' AND d.next_attempt_at <= ? ORDER BY d.next_attempt_at LIMIT ?").all(nowMs, limit) as { id: string; payload: string; attempts: number; url: string; secret: string; active: number }[];
      for (const r of rows) db.prepare('UPDATE webhook_deliveries SET next_attempt_at = ? WHERE id = ?').run(nowMs + 5 * 60_000, r.id);
      return rows;
    });
    let delivered = 0, failed = 0;
    for (const r of claimed) {
      if (!r.active) { db.prepare("UPDATE webhook_deliveries SET status = 'failed', last_error = 'endpoint_inactive' WHERE id = ?").run(r.id); failed++; continue; }
      const res = await deliverWebhook({ url: r.url, secret: r.secret, event: JSON.parse(r.payload) as WebhookEvent, resolve: cfg.resolve, fetchImpl: cfg.fetchImpl, nowMs: now().getTime() });
      const attempts = r.attempts + 1;
      if (res.ok) { db.prepare("UPDATE webhook_deliveries SET status = 'delivered', attempts = ?, last_status = ?, last_error = NULL, delivered_at = ? WHERE id = ?").run(attempts, res.status ?? null, iso(), r.id); delivered++; continue; }
      const next = res.retryable ? nextAttemptAt(attempts, now().getTime()) : null;
      if (next === null) { db.prepare("UPDATE webhook_deliveries SET status = 'failed', attempts = ?, last_status = ?, last_error = ? WHERE id = ?").run(attempts, res.status ?? null, res.error ?? null, r.id); failed++; }
      else db.prepare('UPDATE webhook_deliveries SET attempts = ?, next_attempt_at = ?, last_status = ?, last_error = ? WHERE id = ?').run(attempts, next, res.status ?? null, res.error ?? null, r.id);
    }
    return { sent: claimed.length, delivered, failed };
  }
  /** 失敗した配信を手動で再送待ちに戻す(宛先の不具合を直したあと)。 */
  function retryDelivery(shopId: string, id: string) {
    const r = db.prepare("UPDATE webhook_deliveries SET status = 'pending', attempts = 0, next_attempt_at = ?, last_error = NULL WHERE id = ? AND shop_id = ? AND status = 'failed'").run(now().getTime(), id, shopId);
    if (r.changes === 0) throw new ShopError('not_found', '再送できる配信が見つかりません');
  }

  return { shopByKey, quote, createOrder, ensureCheckout, expireUnpaid, cancelPending, handleStripe, transition, refund, deliverDue, retryDelivery, load, emit };
}
export type Shop = ReturnType<typeof createShop>;
