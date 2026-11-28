/**
 * 使用例: next-intl 4 + Next.js 16 App Router の組み立て。ファイルの置き場所:
 *   messages/ja.json, messages/en.json          … messages-ja.json / messages-en.json
 *   src/i18n/routing.ts                         … nextIntlRouting.ts
 *   src/i18n/navigation.ts                      … nextIntlNavigation.ts
 *   src/i18n/request.ts                         … nextIntlRequest.ts（default export が getRequestConfig）
 *   src/proxy.ts                                … nextIntlProxy.ts を読み、config.matcher を字面で書く
 *   src/app/[locale]/layout.tsx, page.tsx       … ↓ の LocaleLayout / HomePage
 *   （app/layout.tsx は置かない。[locale]/layout.tsx が root layout になり <html> を持つ）
 *
 * next.config.ts:
 *   import type { NextConfig } from 'next';
 *   import createNextIntlPlugin from 'next-intl/plugin';
 *   const withNextIntl = createNextIntlPlugin(); // 既定で ./src/i18n/request.ts（または ./i18n/request.ts）を読む
 *   const nextConfig: NextConfig = {};
 *   export default withNextIntl(nextConfig);
 *
 * proxy.ts:
 *   export { intlProxy as proxy } from './i18n/proxy';
 *   export const config = { matcher: '/((?!api|trpc|_next|_vercel|.*\\..*).*)' };
 */
import type { Metadata } from 'next';
import { NextIntlClientProvider, useTranslations } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { use, type ReactNode } from 'react';
import { Link } from './nextIntlNavigation';
import { htmlAttributes, isAppLocale, routing } from './nextIntlRouting';

type LocaleParams = { params: Promise<{ locale: string }> };

// ───────── app/[locale]/layout.tsx ─────────

/** 言語ごとに静的に生成する（ビルド時に /ja と /en を作る）。 */
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale } = await params;
  if (!isAppLocale(locale)) return {};
  // 言語を明示すると requestLocale を読まずに済む（静的描画のまま）
  const t = await getTranslations({ locale, namespace: 'Metadata' });
  return {
    title: { default: t('title'), template: `%s | ${t('title')}` },
    description: t('description'),
    alternates: { languages: { ja: '/', en: '/en', 'x-default': '/' } },
  };
}

export default async function LocaleLayout({ children, params }: LocaleParams & { children: ReactNode }) {
  const { locale } = await params;
  if (!isAppLocale(locale)) notFound(); // /fr や /favicon.ico のような値は 404
  // 静的描画のために言語を伝える（next-intl 4.16 では非推奨。next/root-params へ移すまでの書き方）
  setRequestLocale(locale);
  return (
    <html {...htmlAttributes(locale)}>
      <body>
        {/* 既定で messages・locale・timeZone をサーバーの設定から引き継ぐ。送る量を減らすなら messages={{ Common: … }} のように絞る */}
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}

// ───────── app/[locale]/page.tsx ─────────

export function HomePage({ params }: LocaleParams) {
  const { locale } = use(params);
  setRequestLocale(locale); // layout と page の両方で呼ぶ（描画の順序が決まっていないため）
  const t = useTranslations('HomePage');
  return (
    <main>
      <h1>{t('title', { name: '山田' })}</h1>
      <p>{t('unread', { count: 3 })}</p>
      <p>{t.rich('terms', { link: (chunks) => <Link href="/terms">{chunks}</Link> })}</p>
      {/* 言語の切り替え: 今のパスのまま locale だけ変える */}
      <Link href="/" locale={locale === 'ja' ? 'en' : 'ja'}>
        {locale === 'ja' ? 'English' : '日本語'}
      </Link>
    </main>
  );
}
