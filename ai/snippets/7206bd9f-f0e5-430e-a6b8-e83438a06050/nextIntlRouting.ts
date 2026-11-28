/**
 * next-intl 4 のルーティング定義（ja / en・既定 ja・localePrefix 'as-needed'）。proxy・ナビゲーション・リクエスト設定の全部がこれを読む。
 * - 'as-needed': 既定言語（ja）は接頭辞なし（/about）、それ以外は /en/about。/ja/about は /about へリダイレクトされる。
 *   全言語に接頭辞を付けたいなら 'always'（/ja/about）。途中で変えると URL が変わるので、公開前に決める。
 * - 言語の判定は URL の接頭辞 → NEXT_LOCALE Cookie → Accept-Language の順（localeDetection: false で Cookie と Accept-Language を使わない）。
 *
 * 置き場所: src/i18n/routing.ts。ほかのファイル（navigation.ts / request.ts / proxy.ts）と分けておく
 * （proxy にクライアントの部品を、クライアントにメッセージの読み込みを持ち込まないため）。
 * 型を効かせるなら、プロジェクトの global.d.ts で next-intl の AppConfig を拡張する（このスニペットでは行わない）:
 *   declare module 'next-intl' { interface AppConfig { Locale: (typeof routing.locales)[number]; Messages: typeof import('../messages/ja.json'); } }
 */
import { hasLocale } from 'next-intl';
import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['ja', 'en'],
  defaultLocale: 'ja',
  localePrefix: 'as-needed',
  // 言語の Cookie（既定は名前 NEXT_LOCALE・セッション Cookie）。同意が必要な地域では false にして Accept-Language だけで判定する
  localeCookie: { name: 'NEXT_LOCALE', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' },
});

export type AppLocale = (typeof routing.locales)[number];

/** 対応している言語か。 */
export function isAppLocale(value: unknown): value is AppLocale {
  return hasLocale(routing.locales, value);
}

/** 未対応・未指定の言語は既定（ja）に寄せる。 */
export function resolveLocale(value: unknown): AppLocale {
  return isAppLocale(value) ? value : routing.defaultLocale;
}

/** html の lang と dir。右から左へ書く言語を足すときはここに入れる。 */
export function htmlAttributes(locale: AppLocale): { lang: string; dir: 'ltr' | 'rtl' } {
  return { lang: locale, dir: 'ltr' };
}
