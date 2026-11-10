import { readShopifyOrderCreated } from './shopifyOrderWebhook';

console.log(await readShopifyOrderCreated(new Uint8Array(), new Headers(), {
  clientSecret: 'configured-secret', shop: 'demo.myshopify.com',
}).catch((error: Error) => error.message)); // invalid Shopify signature
