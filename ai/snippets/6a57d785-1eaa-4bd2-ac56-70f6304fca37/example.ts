import { signUrl, SignedUrlError, verifySignedUrl, type Keys } from './signedUrl';

// 鍵は環境変数から（入れ替え時は新しい鍵を current にし、古い鍵は期限の最大値の間だけ残す）
const keys: Keys = {
  current: 'v2',
  secrets: { v1: process.env.URL_KEY_V1 ?? 'dev-v1-0123456789abcdef0123456789ab', v2: process.env.URL_KEY_V2 ?? 'dev-v2-0123456789abcdef0123456789ab' },
};

// 発行: 請求書 PDF のダウンロードリンクを 10 分だけ、本人に限って
const link = await signUrl('https://app.example.com/files/invoices/INV-001.pdf', keys, { expiresInSec: 600, bind: { userId: 'u-42' } });
console.log(link);

// 配信: GET /files/* のハンドラー
export async function serveFile(req: Request, currentUserId: string) {
  try {
    await verifySignedUrl(req.url, keys, { method: req.method, bind: { userId: currentUserId } });
  } catch (e) {
    const status = e instanceof SignedUrlError && e.code === 'expired' ? 410 : 403;
    return new Response(status === 410 ? 'リンクの有効期限が切れています' : 'このリンクは使えません', { status });
  }
  return new Response('...PDF...', { headers: { 'content-type': 'application/pdf', 'cache-control': 'private, no-store' } });
}
