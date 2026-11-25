import { auditCsp, createNonce, parseViolationReports, serializeCsp, strictCsp, summarizeViolations, type Violation } from './cspPolicy';

// 1. リクエストごとに nonce を作り、ヘッダーと HTML の <script nonce> に同じ値を入れる
export function renderPage(body: string) {
  const nonce = createNonce();
  const csp = serializeCsp(strictCsp({ nonce, reportUri: '/csp-report', extra: { 'connect-src': ["'self'", 'https://api.example.com'] } }));
  const html = `<!doctype html><html><head><script nonce="${nonce}" src="/app.js"></script></head><body>${body}</body></html>`;
  // 最初の数週間は Report-Only で様子を見る → 問題なければ Content-Security-Policy へ
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy-report-only': csp } });
}

// 2. 既存サイトのポリシーを点検
console.log(auditCsp("default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net"));
// high: 'unsafe-inline' があり nonce / hash が無い / medium: cdn.jsdelivr.net は… / high: object-src 'none' が無い / …

// 3. 違反レポートの受け口（POST /csp-report）
const stored: Violation[] = [];
export async function onReport(req: Request) {
  if (Number(req.headers.get('content-length') ?? 0) > 64_000) return new Response(null, { status: 413 });
  stored.push(...parseViolationReports(await req.json().catch(() => null), req.headers.get('user-agent') ?? undefined));
  return new Response(null, { status: 204 });
}
// 定期的に: どの読み込みが止められているか
console.log(summarizeViolations(stored).slice(0, 10));
