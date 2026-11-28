/**
 * 言語つきのナビゲーション部品（next-intl 4 の createNavigation）。next/link・next/navigation の代わりにこれを使う。
 * - Link / redirect / usePathname / useRouter / getPathname が、今の言語の接頭辞（as-needed なら en だけ）を自動で付け外しする。
 * - 言語の切り替え: router.replace(pathname, { locale: 'en' })（usePathname は接頭辞を除いたパスを返す）。
 *
 * 置き場所: src/i18n/navigation.ts（routing.ts を './routing' で読む形に直す）。
 * 注意: redirect は locale を必須で受け取る（Server Action など言語が分からない場所で既定言語へ飛ばないように）。
 */
import { createNavigation } from 'next-intl/navigation';
import { routing } from './nextIntlRouting';

export const { Link, redirect, permanentRedirect, usePathname, useRouter, getPathname } = createNavigation(routing);
