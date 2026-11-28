/**
 * next-intl 4 のリクエストごとの設定（i18n/request.ts の getRequestConfig）。
 * - 言語は [locale] セグメントの値（requestLocale）から取り、未対応・未指定は既定（ja）に寄せる（[locale] は /unknown.txt のような値も拾うため）。
 * - メッセージは言語ごとに動的 import する（使う言語の分だけ読み込む）。fallbackToDefault なら既定言語のメッセージで欠けを埋める。
 * - timeZone を固定する（サーバーとブラウザで時刻の表示が食い違う警告 ENVIRONMENT_FALLBACK を防ぐ）。
 * - 翻訳の欠けは警告に留め、画面には「名前空間.キー」を出す。それ以外の書式の誤りは console.error。
 *
 * 置き場所: src/i18n/request.ts（next.config.ts の createNextIntlPlugin() が既定でこのパスを読む）。
 *   メッセージは messages/ja.json・messages/en.json に置き、messageLoaders の import を '../../messages/ja.json' などに直す。
 * 注意:
 * - next-intl 4.16 では requestLocale と setRequestLocale が非推奨になり、Next.js 16 の next/root-params への移行が案内されている。
 *   ただし root-params は Server Action・Route Handler ではまだ使えないので、ここでは両方で動く requestLocale を使う。
 *   root-params へ移すなら: const base = createRequestConfig();
 *   export default getRequestConfig(async (p) => base({ ...p, locale: p.locale ?? (await rootLocale()) }));  // import { locale as rootLocale } from 'next/root-params'
 * - メッセージの JSON はクライアントにも送られうる（NextIntlClientProvider は既定で全メッセージを渡す）。秘密の文言を入れない。
 */
import { IntlErrorCode, type AbstractIntlMessages, type IntlError } from 'next-intl';
import { getRequestConfig, type GetRequestConfigParams, type RequestConfig } from 'next-intl/server';
import { resolveLocale, routing, type AppLocale } from './nextIntlRouting';

export const TIME_ZONE = 'Asia/Tokyo';

/** 言語ごとのメッセージの読み込み。ここに書いた言語だけがバンドルに入る。 */
export const messageLoaders: Record<AppLocale, () => Promise<AbstractIntlMessages>> = {
  ja: () => import('./messages-ja.json').then((m) => m.default),
  en: () => import('./messages-en.json').then((m) => m.default),
};

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** base の上に override を重ねる（欠けた訳を base で埋める）。override が優先。 */
export function mergeMessages(base: AbstractIntlMessages, override: AbstractIntlMessages): AbstractIntlMessages {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(override)) {
    const b = out[k];
    out[k] = isPlainObject(b) && isPlainObject(v) ? mergeMessages(b as AbstractIntlMessages, v as AbstractIntlMessages) : v;
  }
  return out as AbstractIntlMessages;
}

export type RequestConfigOptions = {
  loaders?: Record<AppLocale, () => Promise<AbstractIntlMessages>>;
  /** 欠けた訳を既定言語で埋める（既定 true）。false なら欠けは「名前空間.キー」で表示される。 */
  fallbackToDefault?: boolean;
  timeZone?: string;
  log?: Pick<Console, 'warn' | 'error'>;
};

/** getRequestConfig に渡す関数。テストではこれを直接呼ぶ。 */
export function createRequestConfig(opts: RequestConfigOptions = {}): (params: GetRequestConfigParams) => Promise<RequestConfig> {
  const loaders = opts.loaders ?? messageLoaders;
  const log = opts.log ?? console;
  return async ({ locale: override, requestLocale }) => {
    // getTranslations({ locale: 'en' }) のような明示の指定があればそちらを使う（requestLocale を読むと動的描画になるので読まない）
    const locale = resolveLocale(override ?? (await requestLocale));
    let messages = await loaders[locale]();
    if ((opts.fallbackToDefault ?? true) && locale !== routing.defaultLocale) {
      messages = mergeMessages(await loaders[routing.defaultLocale](), messages);
    }
    return {
      locale,
      messages,
      timeZone: opts.timeZone ?? TIME_ZONE,
      onError(error: IntlError) {
        if (error.code === IntlErrorCode.MISSING_MESSAGE) log.warn(`[i18n] 訳がありません: ${error.message}`);
        else log.error('[i18n]', error);
      },
      getMessageFallback({ namespace, key }) {
        return [namespace, key].filter(Boolean).join('.');
      },
    };
  };
}

export default getRequestConfig(createRequestConfig());
