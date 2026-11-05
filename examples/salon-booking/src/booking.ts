import type { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { HttpError } from './lib/httpApp';
import { availableSlots, fromJst, jstDateOf, jstWeekday, type Interval, type Slot } from './lib/bookingSlots';
import { isHoliday } from './lib/jpHolidays';
import { transaction, withActor } from './lib/sqliteDb';
import { signJwt, verifyJwt } from './lib/jwt';
import { createCheckoutSession, createRefund, stripeRequest } from './lib/stripeApi';
import { jstTimeOf } from './lib/bookingSlots';
import { normalizeCustomerInput } from './repos';

export type Fetch = Parameters<typeof stripeRequest>[3] extends { fetchImpl?: infer F } | undefined ? F : never;
export type BookingDeps = {
  db: DatabaseSync;
  now: () => Date;
  secret: string; // キャンセル用トークンの署名鍵
  publicUrl: string; // 例: https://book.example.com
  stripe: { apiKey: string; fetchImpl?: Fetch };
  holdMinutes?: number; // 決済待ちの仮押さえ時間（Stripe の Checkout 有効期限の下限が 30 分）
  cancelBeforeHours?: number; // 何時間前までなら顧客自身でキャンセル・全額返金できるか
};
const HOLD_MIN = 30;

type ShopRow = { id: number; name: string; open_time: string; close_time: string; slot_minutes: number; capacity: number; closed_weekdays: string; open_on_holidays: number; min_lead_minutes: number };
type MenuRow = { id: number; name: string; duration_min: number; buffer_min: number; price_yen: number; tax_rate: number; active: number };
export type BookingRow = { id: number; code: string; shop_id: number; menu_id: number; customer_id: number; starts_at: string; ends_at: string; blocked_until: string; status: string; price_yen: number; tax_rate: number; hold_expires_at: string | null; stripe_session_id: string | null; stripe_payment_intent: string | null; refund_status: string; cancelled_reason: string | null; version: number; created_at: string };

const iso = (d: Date) => d.toISOString();
export const newCode = () => [...randomBytes(8)].map((b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join(''); // 紛らわしい文字（I O 0 1）を除く

/** 占有中の予約: 確定済み、または仮押さえ期限内の決済待ち。 */
const ACTIVE = "(status = 'confirmed' OR (status = 'pending_payment' AND hold_expires_at > :now))";

function isOpenDay(db: DatabaseSync, shop: ShopRow, date: string): boolean {
  if ((JSON.parse(shop.closed_weekdays) as number[]).includes(jstWeekday(date))) return false;
  if (!shop.open_on_holidays && isHoliday(date)) return false;
  return !db.prepare('SELECT 1 FROM shop_closures WHERE shop_id = ? AND date = ?').get(shop.id, date);
}
function bookedIntervals(db: DatabaseSync, shopId: number, from: Date, to: Date, now: Date, excludeId = 0): Interval[] {
  const rows = db.prepare(`SELECT starts_at, blocked_until FROM bookings WHERE shop_id = :shop AND id <> :ex AND ${ACTIVE} AND starts_at < :to AND blocked_until > :from`).all({ shop: shopId, ex: excludeId, now: iso(now), to: iso(to), from: iso(from) }) as { starts_at: string; blocked_until: string }[];
  return rows.map((r) => ({ start: new Date(r.starts_at), end: new Date(r.blocked_until) }));
}
function loadShopMenu(db: DatabaseSync, shopId: number, menuId: number) {
  const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId) as ShopRow | undefined;
  const menu = db.prepare('SELECT * FROM menus WHERE id = ? AND active = 1').get(menuId) as MenuRow | undefined;
  if (!shop || !menu) throw new HttpError(404, '店舗またはメニューが見つかりません', 'not_found');
  return { shop, menu };
}

/** その日の空き枠。休業日は空配列。 */
/** excludeBookingId: 再確認時に、その予約自身を占有に数えない。 */
export function listSlots(d: BookingDeps, shopId: number, menuId: number, date: string, excludeBookingId = 0): Slot[] {
  const { shop, menu } = loadShopMenu(d.db, shopId, menuId);
  const now = d.now();
  if (!isOpenDay(d.db, shop, date)) return [];
  const dayStart = fromJst(date, '00:00');
  const booked = bookedIntervals(d.db, shop.id, dayStart, new Date(dayStart.getTime() + 36 * 3600_000), now, excludeBookingId);
  return availableSlots(date, { openTime: shop.open_time, closeTime: shop.close_time, slotMinutes: shop.slot_minutes, capacity: shop.capacity, minLeadMinutes: shop.min_lead_minutes }, menu.duration_min, menu.buffer_min, booked, now);
}

export type CreateInput = { shopId: number; menuId: number; startsAt: string /* JST "YYYY-MM-DDTHH:MM" */; name: string; kana: string; phone: string; email?: string };

export async function createBooking(d: BookingDeps, input: CreateInput) {
  const { db } = d;
  const now = d.now();
  const date = input.startsAt.slice(0, 10);
  const time = input.startsAt.slice(11, 16);
  const cust = normalizeCustomerInput({ name: input.name, kana: input.kana, phone: input.phone, email: input.email }) as { name: string; kana: string; phone: string; email?: string };
  const { shop, menu } = loadShopMenu(db, input.shopId, input.menuId);

  // 空き確認 → 顧客の登録 → 仮予約の作成を 1 つのトランザクションで行う（同時に同じ枠を取る 2 人のうち 1 人だけが成功する）
  const booking = transaction(db, () => {
    const slot = listSlots(d, shop.id, menu.id, date).find((s) => s.time === time);
    if (!slot) throw new HttpError(409, 'この時間は予約できません。別の時間をお選びください', 'slot_unavailable');
    // 既存顧客の氏名・連絡先は、公開フォームから上書きさせない（他人の電話番号での予約による改ざん防止）。空欄の補完だけ行う
    let customer = db.prepare('SELECT id, email FROM customers WHERE phone = ?').get(cust.phone) as { id: number; email: string | null } | undefined;
    if (!customer) {
      const r = db.prepare('INSERT INTO customers (name, kana, phone, email) VALUES (?, ?, ?, ?)').run(cust.name, cust.kana, cust.phone, cust.email ?? null);
      customer = { id: Number(r.lastInsertRowid), email: cust.email ?? null };
    } else if (!customer.email && cust.email) db.prepare('UPDATE customers SET email = ?, version = version + 1 WHERE id = ?').run(cust.email, customer.id);
    const start = new Date(slot.startsAt);
    const end = new Date(start.getTime() + menu.duration_min * 60_000);
    const blocked = new Date(end.getTime() + menu.buffer_min * 60_000);
    const free = menu.price_yen === 0;
    const code = newCode();
    try {
      const r = withActor(db, 'customer:public', () =>
        db.prepare(`INSERT INTO bookings (code, shop_id, menu_id, customer_id, starts_at, ends_at, blocked_until, status, price_yen, tax_rate, hold_expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(code, shop.id, menu.id, customer!.id, iso(start), iso(end), iso(blocked), free ? 'confirmed' : 'pending_payment', menu.price_yen, menu.tax_rate, free ? null : iso(new Date(now.getTime() + (d.holdMinutes ?? HOLD_MIN) * 60_000))),
      );
      const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(Number(r.lastInsertRowid)) as BookingRow;
      if (free) enqueueNotifications(db, row, now);
      return row;
    } catch (e) {
      if (/UNIQUE/.test((e as Error).message)) throw new HttpError(409, '同じ日時のご予約が既にあります', 'duplicate_booking');
      throw e;
    }
  });

  const token = await signJwt({ sub: booking.code, aud: 'booking-cancel' }, d.secret, { expiresInSec: 90 * 86_400, now: now.getTime() });
  const manageUrl = `${d.publicUrl}/booking?code=${booking.code}&token=${token}`;
  if (booking.status === 'confirmed') return { code: booking.code, status: booking.status, checkoutUrl: null, manageUrl };

  // 決済ページの作成は DB トランザクションの外で行う。失敗したら仮押さえを解放する
  try {
    const session = await createCheckoutSession({
      apiKey: d.stripe.apiKey, fetchImpl: d.stripe.fetchImpl, mode: 'payment',
      priceData: { currency: 'jpy', unitAmount: menu.price_yen, name: `${shop.name} ${menu.name}（${date} ${time}）` },
      successUrl: `${d.publicUrl}/booking?code=${booking.code}&token=${token}&paid=1`, cancelUrl: `${d.publicUrl}/booking?code=${booking.code}&token=${token}`,
      customerEmail: cust.email, clientReferenceId: booking.code, metadata: { bookingCode: booking.code },
      expiresAt: Math.floor(now.getTime() / 1000) + (d.holdMinutes ?? HOLD_MIN) * 60 + 30, idempotencyKey: `checkout-${booking.code}`,
    });
    db.prepare('UPDATE bookings SET stripe_session_id = ?, version = version + 1 WHERE id = ?').run(session.id, booking.id);
    return { code: booking.code, status: booking.status, checkoutUrl: session.url, manageUrl };
  } catch (e) {
    withActor(db, 'system:checkout-failed', () => db.prepare("UPDATE bookings SET status = 'cancelled', cancelled_reason = 'checkout_failed', hold_expires_at = NULL, version = version + 1 WHERE id = ? AND status = 'pending_payment'").run(booking.id));
    console.error('checkout session failed', (e as Error).message);
    throw new HttpError(502, '決済ページを作成できませんでした。時間をおいてもう一度お試しください', 'payment_unavailable');
  }
}

export const REMINDER_HOUR_JST = 18;
/** 確定時の通知（確認メッセージ即時 + 前日 18:00 のリマインド）を送信キューに入れる。リマインドは前日 18:00 を過ぎていれば作らない。 */
export function enqueueNotifications(db: DatabaseSync, b: Pick<BookingRow, 'id' | 'starts_at'>, now: Date) {
  const ins = db.prepare('INSERT OR IGNORE INTO notifications (booking_id, kind, send_at) VALUES (?, ?, ?)');
  ins.run(b.id, 'confirmation', iso(now));
  const start = new Date(b.starts_at);
  const prevDay = jstDateOf(new Date(start.getTime() - 86_400_000));
  const remindAt = fromJst(prevDay, `${String(REMINDER_HOUR_JST).padStart(2, '0')}:00`);
  if (remindAt.getTime() > now.getTime()) ins.run(b.id, 'reminder', iso(remindAt));
}

export async function verifyCancelToken(d: BookingDeps, code: string, token: string): Promise<boolean> {
  try {
    const c = await verifyJwt(token, d.secret, { audience: 'booking-cancel', requireExp: true, now: d.now().getTime() });
    return c.sub === code;
  } catch {
    return false;
  }
}

export function getBookingPublic(d: BookingDeps, code: string) {
  const r = d.db.prepare(`SELECT b.code, b.status, b.starts_at, b.price_yen, b.refund_status, m.name AS menu, s.name AS shop FROM bookings b JOIN menus m ON m.id = b.menu_id JOIN shops s ON s.id = b.shop_id WHERE b.code = ?`).get(code) as { code: string; status: string; starts_at: string; price_yen: number; refund_status: string; menu: string; shop: string } | undefined;
  if (!r) throw new HttpError(404, '予約が見つかりません', 'not_found');
  const free = (new Date(r.starts_at).getTime() - d.now().getTime()) / 3_600_000 >= (d.cancelBeforeHours ?? 24);
  return { code: r.code, status: r.status, startsAt: r.starts_at, shop: r.shop, menu: r.menu, priceYen: r.price_yen, refundStatus: r.refund_status, canCancel: (r.status === 'confirmed' || r.status === 'pending_payment') && free };
}

/** キャンセル。顧客操作は期限（開始の N 時間前）まで、スタッフ操作は期限を問わない。支払い済みなら返金を依頼する。 */
export async function cancelBooking(d: BookingDeps, code: string, by: { type: 'customer' } | { type: 'staff'; actor: string; refund: boolean }, reason: string) {
  const { db } = d;
  const now = d.now();
  const res = transaction(db, () => {
    const b = db.prepare('SELECT * FROM bookings WHERE code = ?').get(code) as BookingRow | undefined;
    if (!b) throw new HttpError(404, '予約が見つかりません', 'not_found');
    if (b.status !== 'confirmed' && b.status !== 'pending_payment') throw new HttpError(409, 'この予約はキャンセルできない状態です', 'invalid_state');
    if (by.type === 'customer' && new Date(b.starts_at).getTime() - now.getTime() < (d.cancelBeforeHours ?? 24) * 3_600_000) throw new HttpError(409, `キャンセルは来店の${d.cancelBeforeHours ?? 24}時間前までです。お電話でご連絡ください`, 'cancel_window_closed');
    const paid = b.status === 'confirmed' && b.price_yen > 0 && !!b.stripe_payment_intent;
    const refund = paid && (by.type === 'customer' || by.refund);
    withActor(db, by.type === 'customer' ? 'customer:public' : by.actor, () => {
      db.prepare("UPDATE bookings SET status = 'cancelled', cancelled_reason = ?, hold_expires_at = NULL, refund_status = ?, version = version + 1 WHERE id = ?").run(reason, refund ? 'requested' : 'none', b.id);
      db.prepare("UPDATE notifications SET status = 'skipped' WHERE booking_id = ? AND status = 'pending' AND kind <> 'cancellation'").run(b.id);
      if (b.status === 'confirmed') db.prepare('INSERT OR IGNORE INTO notifications (booking_id, kind, send_at) VALUES (?, ?, ?)').run(b.id, 'cancellation', iso(now));
    });
    return { booking: b, refund };
  });
  // 決済待ちのまま取り消した場合は、Checkout を無効化して「キャンセル後に支払われる」ことを防ぐ（支払い済みの競合は Webhook 側で返金）
  if (res.booking.status === 'pending_payment' && res.booking.stripe_session_id) {
    await stripeRequest('POST', `/v1/checkout/sessions/${res.booking.stripe_session_id}/expire`, {}, { apiKey: d.stripe.apiKey, fetchImpl: d.stripe.fetchImpl }).catch((e) => console.error('expire failed', (e as Error).message));
  }
  if (res.refund) await processRefund(d, res.booking.id);
  return getBookingPublic(d, code);
}

/** 返金依頼（refund_status='requested'）を実行する。冪等キーつきなので再実行しても二重返金されない。失敗は 'failed' にして管理画面から再実行できる。 */
export async function processRefund(d: BookingDeps, bookingId: number): Promise<'refunded' | 'failed' | 'skipped'> {
  const b = d.db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as BookingRow | undefined;
  if (!b || !b.stripe_payment_intent || (b.refund_status !== 'requested' && b.refund_status !== 'failed')) return 'skipped';
  try {
    await createRefund({ apiKey: d.stripe.apiKey, fetchImpl: d.stripe.fetchImpl, paymentIntent: b.stripe_payment_intent, idempotencyKey: `refund-${b.code}` });
    d.db.prepare("UPDATE bookings SET refund_status = 'refunded', version = version + 1 WHERE id = ?").run(b.id);
    return 'refunded';
  } catch (e) {
    console.error('refund failed', b.code, (e as Error).message);
    d.db.prepare("UPDATE bookings SET refund_status = 'failed', version = version + 1 WHERE id = ?").run(b.id);
    return 'failed';
  }
}

/** 仮押さえの期限切れを掃除する（決済されなかった予約を cancelled にして枠を戻す）。 */
export function expireHolds(d: BookingDeps): number {
  return withActor(d.db, 'system:hold-expiry', () => d.db.prepare("UPDATE bookings SET status = 'cancelled', cancelled_reason = 'hold_expired', hold_expires_at = NULL, version = version + 1 WHERE status = 'pending_payment' AND hold_expires_at <= ?").run(iso(d.now())).changes as number);
}

export { jstTimeOf };
