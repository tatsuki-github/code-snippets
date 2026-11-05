import { HttpError, json, type App } from './lib/httpApp';
import { verifyLineSignature, verifyStripeSignature } from './lib/webhookSignature';
import { processOnce, withActor } from './lib/sqliteDb';
import { replyText, textEvents, type LineEvent } from './lib/lineBot';
import { enqueueNotifications, processRefund, type BookingDeps, type BookingRow } from './booking';
import { listSlots } from './booking';
import { jstDateOf, jstTimeOf } from './lib/bookingSlots';

export type WebhookConfig = { stripeSecret: string; lineSecret?: string; lineToken?: string; lineFetch?: Parameters<typeof replyText>[3] };
type StripeEvent = { id: string; type: string; data: { object: Record<string, any> } };

/** Stripe の Webhook。署名はパース前の生ボディで検証し、イベント ID で 1 回だけ処理する（再送・順不同に耐える）。 */
export function registerWebhooks(app: App, d: BookingDeps, cfg: WebhookConfig) {
  app.post('/api/webhooks/stripe', async (c) => {
    const raw = await c.req.text();
    if (!(await verifyStripeSignature(raw, c.req.headers.get('stripe-signature'), cfg.stripeSecret, 300, d.now().getTime()))) throw new HttpError(400, '署名が正しくありません', 'bad_signature');
    let ev: StripeEvent;
    try { ev = JSON.parse(raw); } catch { throw new HttpError(400, 'JSON の形式が正しくありません', 'invalid_json'); }
    if (typeof ev.id !== 'string' || typeof ev.type !== 'string') throw new HttpError(400, 'イベントの形式が正しくありません', 'invalid_event');

    // 受信記録と状態更新を同じトランザクションで行う: 途中で失敗すれば記録も戻り、Stripe の再送で再処理される
    const result = processOnce(d.db, 'stripe', ev.id, () => withActor(d.db, 'webhook:stripe', () => handleStripe(d, ev)));
    if (!result.first) return json({ received: true, duplicate: true });
    if (result.value.refundBookingId) await processRefund(d, result.value.refundBookingId); // ネットワーク呼び出しはトランザクションの外
    return json({ received: true });
  });

  app.post('/api/webhooks/line', async (c) => {
    if (!cfg.lineSecret) throw new HttpError(404, 'not_found', 'not_found');
    const raw = await c.req.text();
    if (!(await verifyLineSignature(raw, c.req.headers.get('x-line-signature'), cfg.lineSecret))) throw new HttpError(401, '署名が正しくありません', 'bad_signature');
    const body = JSON.parse(raw) as { events?: LineEvent[] };
    for (const ev of body.events ?? []) {
      const id = ev.webhookEventId ?? `${ev.timestamp}-${ev.source?.userId}`;
      const res = processOnce(d.db, 'line', id, () => handleLine(d, ev));
      if (res.first && res.value && ev.replyToken && cfg.lineToken) await replyText(ev.replyToken, res.value, cfg.lineToken, cfg.lineFetch).catch((e) => console.error('line reply failed', (e as Error).message));
    }
    return json({ ok: true });
  });
}

/** 「予約番号 ABCD2345」と送ってきた LINE ユーザーを顧客に紐付け、以後の通知を LINE で送る。返信文を返す。 */
function handleLine(d: BookingDeps, ev: LineEvent): string | null {
  if (ev.type === 'follow') return '友だち追加ありがとうございます。ご予約番号を「予約番号 ABCD2345」の形式で送ると、予約のお知らせをLINEでお届けします。';
  const t = textEvents({ events: [ev] })[0];
  const m = t && /予約番号[\s:：]*([A-HJ-NP-Z2-9]{8})/.exec(t.message.text.normalize('NFKC').toUpperCase());
  const userId = ev.source?.userId;
  if (!t || !m || !userId) return null;
  const b = d.db.prepare("SELECT b.customer_id FROM bookings b WHERE b.code = ? AND b.status IN ('confirmed','pending_payment')").get(m[1]) as { customer_id: number } | undefined;
  if (!b) return '該当するご予約が見つかりませんでした。予約番号をご確認ください。';
  const taken = d.db.prepare('SELECT 1 FROM customers WHERE line_user_id = ? AND id <> ?').get(userId, b.customer_id);
  if (taken) return 'このLINEアカウントは別のお客様に登録されています。お手数ですが店舗へご連絡ください。';
  withActor(d.db, 'webhook:line', () => d.db.prepare('UPDATE customers SET line_user_id = ?, version = version + 1 WHERE id = ?').run(userId, b.customer_id));
  return 'LINEと連携しました。ご予約のお知らせをこちらでお送りします。';
}

function handleStripe(d: BookingDeps, ev: StripeEvent): { refundBookingId?: number } {
  const obj = ev.data.object;
  const now = d.now();
  const find = (code: unknown) => (typeof code === 'string' ? (d.db.prepare('SELECT * FROM bookings WHERE code = ?').get(code) as BookingRow | undefined) : undefined);

  if (ev.type === 'checkout.session.completed') {
    const b = find(obj.client_reference_id);
    if (!b || obj.payment_status !== 'paid') return {};
    const pi = typeof obj.payment_intent === 'string' ? obj.payment_intent : null;
    if (b.status === 'confirmed') return {}; // 二重通知
    // 金額が予約と一致しない決済は確定させない（改ざん・設定ミス対策）→ 返金
    const refund = (reason: string) => {
      d.db.prepare("UPDATE bookings SET status = 'cancelled', cancelled_reason = ?, hold_expires_at = NULL, stripe_payment_intent = ?, refund_status = 'requested', version = version + 1 WHERE id = ?").run(reason, pi, b.id);
      return { refundBookingId: b.id };
    };
    if (b.status === 'cancelled') return b.refund_status === 'none' ? refund(b.cancelled_reason ?? 'paid_after_cancel') : {};
    if (obj.amount_total !== b.price_yen || obj.currency !== 'jpy') return refund('amount_mismatch');
    // 仮押さえ期限後に支払われた場合、枠が他の人に取られていないか再確認する
    if (b.hold_expires_at && b.hold_expires_at <= now.toISOString()) {
      const start = new Date(b.starts_at);
      const free = listSlots(d, b.shop_id, b.menu_id, jstDateOf(start), b.id).some((s) => s.time === jstTimeOf(start)); // 自分自身は除いて空きを数える
      if (!free) return refund('slot_taken_after_hold_expired');
    }
    d.db.prepare("UPDATE bookings SET status = 'confirmed', hold_expires_at = NULL, stripe_payment_intent = ?, version = version + 1 WHERE id = ?").run(pi, b.id);
    enqueueNotifications(d.db, b, now);
  } else if (ev.type === 'checkout.session.expired') {
    const b = find(obj.client_reference_id);
    if (b?.status === 'pending_payment') d.db.prepare("UPDATE bookings SET status = 'cancelled', cancelled_reason = 'payment_expired', hold_expires_at = NULL, version = version + 1 WHERE id = ?").run(b.id);
  } else if (ev.type === 'charge.refunded') {
    // Stripe ダッシュボードから手動で返金された場合も記録に反映する
    if (typeof obj.payment_intent === 'string') d.db.prepare("UPDATE bookings SET refund_status = 'refunded', version = version + 1 WHERE stripe_payment_intent = ? AND refund_status <> 'refunded'").run(obj.payment_intent);
  }
  return {};
}
