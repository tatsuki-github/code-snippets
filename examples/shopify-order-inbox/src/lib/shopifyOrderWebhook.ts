import { verifyHmacSha256 } from './webhookSignature';

export type ShopifyOrderDelivery = { shop: string; deliveryId: string; eventId: string | null; orderId: string };

/** HTTPS の orders/create を検証し、取り込み用の最小限の識別子を返す。配送 ID はショップと組にして一意化する。 */
export async function readShopifyOrderCreated(rawBody: Uint8Array, headers: Headers, o: {
  clientSecret: string; shop: string;
}): Promise<ShopifyOrderDelivery> {
  if (!await verifyHmacSha256(rawBody, o.clientSecret, headers.get('x-shopify-hmac-sha256'), 'base64')) {
    throw new Error('invalid Shopify signature');
  }
  const shop = headers.get('x-shopify-shop-domain')?.toLowerCase();
  const deliveryId = headers.get('x-shopify-webhook-id');
  const eventId = headers.get('x-shopify-event-id');
  if (!shop || !/^[a-z0-9-]+\.myshopify\.com$/.test(shop) || shop !== o.shop.toLowerCase()
    || headers.get('x-shopify-topic') !== 'orders/create' || !deliveryId || !/^[\w-]{1,128}$/.test(deliveryId)
    || (eventId !== null && !/^[\w-]{1,128}$/.test(eventId))) {
    throw new TypeError('unexpected Shopify shop, topic or delivery ID');
  }
  const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rawBody));
  const orderId = body?.admin_graphql_api_id;
  if (typeof orderId !== 'string' || !/^gid:\/\/shopify\/Order\/[1-9]\d*$/.test(orderId)) {
    throw new TypeError('invalid Shopify order GraphQL ID');
  }
  return { shop, deliveryId, eventId, orderId };
}
