import { verifyLineSignature, verifySlackSignature, verifyStripeSignature } from './webhookSignature';

// Express なら express.raw({ type: 'application/json' }) で生ボディを受け取る（JSON.parse 後の再 stringify は不可）
const rawBody = '{"type":"checkout.session.completed"}';
const ok = await verifyStripeSignature(rawBody, 't=1700000000,v1=deadbeef', process.env.STRIPE_WEBHOOK_SECRET ?? '');
if (!ok) console.log('400 を返す');

await verifySlackSignature(rawBody, { signature: 'v0=...', timestamp: '1700000000' }, process.env.SLACK_SIGNING_SECRET ?? '');
await verifyLineSignature(rawBody, 'base64-signature', process.env.LINE_CHANNEL_SECRET ?? '');
