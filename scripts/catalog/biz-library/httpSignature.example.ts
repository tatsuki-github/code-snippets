import { contentDigest, importHmacKey, signMessage, verifyContentDigest, verifyMessage } from './httpSignature';

const key = await importHmacKey(process.env.PARTNER_SECRET ?? 'dev-only-secret-change-me');

// 送る側: 本文のハッシュを Content-Digest に入れ、メソッド・URL・ハッシュに署名する
const body = JSON.stringify({ orderId: 'O-1', amount: 3980 });
const url = 'https://partner.example.com/v1/orders';
const headers: Record<string, string> = { 'content-type': 'application/json', 'content-digest': await contentDigest(body) };
Object.assign(
  headers,
  await signMessage(
    { method: 'POST', url, headers },
    { components: ['@method', '@target-uri', 'content-type', 'content-digest'], key, alg: 'hmac-sha256', keyid: 'shop-1', nonce: crypto.randomUUID(), expiresInSec: 300 },
  ),
);
// await fetch(url, { method: 'POST', headers, body });

// 受ける側（Request を受け取るハンドラー）
const usedNonces = new Set<string>(); // 本番は Redis などに TTL つきで
export async function handle(req: Request) {
  const raw = await req.text();
  try {
    await verifyMessage(req, {
      resolveKey: (id) => (id === 'shop-1' ? { key, alg: 'hmac-sha256' } : null),
      required: ['@method', '@target-uri', 'content-digest'], // 受け手が決める
      maxAgeSec: 300,
      requireNonce: true,
      checkNonce: (k, n) => (usedNonces.has(`${k}:${n}`) ? false : (usedNonces.add(`${k}:${n}`), true)),
    });
    await verifyContentDigest(req.headers.get('content-digest'), raw); // 署名したハッシュと本文が合うか
  } catch {
    return new Response('invalid signature', { status: 401 });
  }
  return Response.json({ ok: true, order: JSON.parse(raw) });
}
console.log(headers['signature-input']);
