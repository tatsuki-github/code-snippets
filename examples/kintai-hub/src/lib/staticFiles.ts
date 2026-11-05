import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import type { Middleware } from './httpApp';

/** ビルド済みフロント（SPA）の静的配信ミドルウェア: ディレクトリトラバーサル対策・SPA フォールバック・キャッシュ制御・HEAD 対応。API とフロントを 1 つの Node プロセス/コンテナで配信するときに使う。 */
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json; charset=utf-8',
};
export type StaticOptions = {
  /** true を返したパスは配信せず次の処理へ渡す（API・ヘルスチェックなど）。既定は /api/ と /healthz。 */
  skip?: (pathname: string) => boolean;
  /** 見つからないパスを index.html に戻す（SPA のクライアントルーティング用）。既定 true。 */
  spa?: boolean;
  /** このプレフィックス配下はファイル名にハッシュが含まれる前提で 1 年キャッシュする（Vite の /assets/）。 */
  immutablePrefix?: string;
};

export function serveStatic(dir: string, o: StaticOptions = {}): Middleware {
  const root = resolve(dir);
  const skip = o.skip ?? ((p) => p.startsWith('/api/') || p === '/healthz');
  const immutablePrefix = o.immutablePrefix ?? '/assets/';
  const isFile = (p: string) => existsSync(p) && statSync(p).isFile();

  return async (c, next) => {
    if ((c.req.method !== 'GET' && c.req.method !== 'HEAD') || skip(c.url.pathname)) return next();
    let decoded: string;
    try {
      decoded = decodeURIComponent(c.url.pathname);
    } catch {
      return new Response('Bad Request', { status: 400 });
    }
    if (decoded.includes('\0')) return new Response('Bad Request', { status: 400 });
    let file = resolve(join(root, decoded));
    // %2e%2e%2f などでルートの外へ出ようとするパスは拒否する（root 自身か、root + 区切り文字 で始まるものだけ許可）
    if (file !== root && !file.startsWith(root + sep)) return new Response('Not Found', { status: 404 });
    let found = isFile(file);
    if (!found) {
      // 拡張子付きのパス（/assets/missing.js など）は SPA に戻さず 404 にする。画面遷移用のパスだけ index.html を返す
      if (o.spa === false) return next();
      if (extname(decoded) !== '') return new Response('Not Found', { status: 404 });
      file = join(root, 'index.html');
      found = isFile(file);
    }
    if (!found) return next();
    const body = c.req.method === 'HEAD' ? null : readFileSync(file);
    const immutable = decoded.startsWith(immutablePrefix);
    return new Response(body, { headers: { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache', 'content-length': String(statSync(file).size) } });
  };
}
