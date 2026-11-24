import { problemResponse, problemType, toProblem, validationProblem } from './problemDetails';

const outOfStock = problemType('https://api.example.com/problems/out-of-stock', '在庫が不足しています', 409);

// fetch ハンドラーの例（Cloudflare Workers / Hono / Node の fetch サーバー）
export async function handle(req: Request): Promise<Response> {
  const traceId = crypto.randomUUID();
  try {
    const body = (await req.json()) as { sku?: string; quantity?: number };
    const errors = [];
    if (!body.sku) errors.push({ pointer: '/sku', message: '商品コードは必須です' });
    if (!Number.isInteger(body.quantity) || body.quantity! < 1) errors.push({ pointer: '/quantity', message: '数量は 1 以上の整数で入力してください' });
    if (errors.length) return problemResponse(validationProblem(errors));
    if (body.quantity! > 10) return problemResponse(outOfStock(`在庫は 10 個です（注文 ${body.quantity} 個）`, { available: 10 }));
    return Response.json({ ok: true });
  } catch (e) {
    console.error(traceId, e); // 詳細はログにだけ出す
    return problemResponse(toProblem(e, { traceId, instance: new URL(req.url).pathname }));
  }
}

const res = await handle(new Request('https://api.example.com/orders', { method: 'POST', body: JSON.stringify({ sku: 'A-1', quantity: 0 }) }));
console.log(res.status, res.headers.get('content-type'), await res.json());
// 422 application/problem+json; charset=utf-8 { type: 'about:blank', title: 'Unprocessable Content', status: 422, detail: ..., errors: [...] }
