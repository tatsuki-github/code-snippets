import { compressResponse, negotiateEncoding } from './contentEncoding';

console.log(negotiateEncoding('gzip;q=0.8, br')); // 'br'
console.log(negotiateEncoding('gzip;q=0, deflate;q=0')); // 'identity'
console.log(negotiateEncoding('*;q=0')); // null（無圧縮も不可 → 406）

// fetch ハンドラーの最後で圧縮する（Cloudflare Workers・Deno・Node の fetch サーバー）
export async function handler(req: Request): Promise<Response> {
  const rows = Array.from({ length: 500 }, (_, i) => ({ id: i, name: `取引先 ${i}`, status: 'active' }));
  const res = Response.json(rows);
  return compressResponse(req, res, { minBytes: 1024 });
}

const res = await handler(new Request('https://api.example.com/customers', { headers: { 'accept-encoding': 'gzip, deflate' } }));
console.log(res.headers.get('content-encoding'), res.headers.get('vary')); // gzip Accept-Encoding
