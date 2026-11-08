import { deliverWebhook, nextAttemptAt, verifyWebhookSignature, type WebhookEvent } from './webhookDelivery';

const event: WebhookEvent = { id: 'evt_001', type: 'order.paid', createdAt: new Date().toISOString(), data: { orderNumber: 'ORD-0001', total: 5400 } };

// 1) 送信(顧客が登録した URL へ)。宛先は https の公開アドレスのみ。リダイレクトは辿らない
const r = await deliverWebhook({ url: 'https://shop.example.com/hooks/orders', secret: 'whsec_...', event });
if (!r.ok && r.retryable) {
  const at = nextAttemptAt(1, Date.now()); // 1 回目の失敗 → 約 1 分後。null なら諦める(配信状況を failed にして管理画面に出す)
  console.log('再試行', at && new Date(at).toISOString());
}

// 2) 受信側の検証(同じ形式。Stripe 互換なので既存の検証コードも使える)
export const verify = (body: string, header: string | null) => verifyWebhookSignature('whsec_...', body, header);
// 受信側は x-webhook-id で重複を除く(再送で同じイベントが複数回届くため)
