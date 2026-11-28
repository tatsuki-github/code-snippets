/**
 * proxy.ts（Next.js 16 で middleware から改名）で next-intl の言語の振り分けを行う（createMiddleware）。
 * - 接頭辞のない URL は Cookie / Accept-Language で言語を決め、必要ならリダイレクト、既定言語なら /[locale] へ書き換える（rewrite）。
 * - 応答に Link ヘッダー（hreflang の代替 URL）と、選んだ言語の Cookie を付ける。
 *
 * 置き場所: プロジェクト直下（または src/）の proxy.ts。config.matcher はビルド時に静的解析されるので proxy.ts に直接書く:
 *   import { intlProxy } from '@/i18n/proxy';
 *   export default intlProxy;          // または export function proxy(req: NextRequest) { return intlProxy(req); }
 *   export const config = { matcher: '/((?!api|trpc|_next|_vercel|.*\\..*).*)' };
 * 注意:
 * - matcher の '.*\\..*' は「ドットを含むパス」（favicon.ico など）を除く。/users/jane.doe のようなドット入りのページがあるなら個別に足す。
 * - API（/api）は言語の振り分けから外す。外さないと /api/x が /ja/api/x に書き換わって 404 になる。
 * - ログイン保護など別の proxy と組み合わせるときは、止める応答（リダイレクト・401）を先に返し、通すときに intlProxy の応答を返す。
 */
import createMiddleware from 'next-intl/middleware';
import type { NextRequest } from 'next/server';
import { routing } from './nextIntlRouting';

const handleI18nRouting = createMiddleware(routing);

/** proxy として export する関数。 */
export function intlProxy(request: NextRequest) {
  return handleI18nRouting(request);
}

/** proxy.ts に写す matcher（参考。proxy.ts には字面で書くこと）。 */
export const INTL_MATCHER = '/((?!api|trpc|_next|_vercel|.*\\..*).*)';
