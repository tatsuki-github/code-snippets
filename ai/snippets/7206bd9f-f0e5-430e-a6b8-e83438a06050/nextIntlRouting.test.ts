import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

// next-intl の ESM は 'next/server' などを拡張子なしで import するので、vitest.config に server: { deps: { inline: ['next-intl'] } } が必要。
const { intlProxy } = await import('./nextIntlProxy');
const { getPathname } = await import('./nextIntlNavigation');
const { createRequestConfig, mergeMessages, messageLoaders } = await import('./nextIntlRequest');
const { htmlAttributes, isAppLocale, resolveLocale, routing } = await import('./nextIntlRouting');

const req = (path: string, headers: Record<string, string> = {}) => new NextRequest(new URL(path, 'https://example.com'), { headers });
const params = (requestLocale: string | undefined, locale?: string) => ({ requestLocale: Promise.resolve(requestLocale), locale });

describe('routing', () => {
  it('ja / en・既定 ja・as-needed', () => {
    expect(routing.locales).toEqual(['ja', 'en']);
    expect(routing.defaultLocale).toBe('ja');
    expect(isAppLocale('en')).toBe(true);
    expect(isAppLocale('fr')).toBe(false);
    expect(resolveLocale('fr')).toBe('ja');
    expect(resolveLocale(undefined)).toBe('ja');
    expect(htmlAttributes('en')).toEqual({ lang: 'en', dir: 'ltr' });
  });
  it('getPathname は既定言語に接頭辞を付けず、ほかの言語に付ける', () => {
    expect(getPathname({ href: '/about', locale: 'ja' })).toBe('/about');
    expect(getPathname({ href: '/about', locale: 'en' })).toBe('/en/about');
  });
});

describe('createRequestConfig', () => {
  it('[locale] の値でメッセージを読み、タイムゾーンを固定する', async () => {
    const config = await createRequestConfig()(params('en'));
    expect(config.locale).toBe('en');
    expect(config.timeZone).toBe('Asia/Tokyo');
    expect((config.messages as { Common: { home: string } }).Common.home).toBe('Home');
  });
  it('未対応・未指定の言語は既定の ja に寄せる', async () => {
    expect((await createRequestConfig()(params('fr'))).locale).toBe('ja');
    expect((await createRequestConfig()(params(undefined))).locale).toBe('ja');
  });
  it('明示の locale（getTranslations({ locale })）を優先し、requestLocale を読まない', async () => {
    const requestLocale = Promise.resolve('ja');
    const spy = vi.spyOn(requestLocale, 'then');
    const config = await createRequestConfig()({ requestLocale, locale: 'en' });
    expect(config.locale).toBe('en');
    expect(spy).not.toHaveBeenCalled();
  });
  it('欠けた訳を既定言語で埋める（fallbackToDefault: false なら埋めない）', async () => {
    const loaders = { ja: async () => ({ A: { x: 'ja-x', y: 'ja-y' } }), en: async () => ({ A: { x: 'en-x' } }) };
    expect((await createRequestConfig({ loaders })(params('en'))).messages).toEqual({ A: { x: 'en-x', y: 'ja-y' } });
    expect((await createRequestConfig({ loaders, fallbackToDefault: false })(params('en'))).messages).toEqual({ A: { x: 'en-x' } });
  });
  it('訳の欠けは警告、画面には「名前空間.キー」を出す', async () => {
    const log = { warn: vi.fn(), error: vi.fn() };
    const config = await createRequestConfig({ log })(params('ja'));
    const { IntlError, IntlErrorCode } = await import('next-intl');
    config.onError?.(new IntlError(IntlErrorCode.MISSING_MESSAGE, 'HomePage.nope'));
    config.onError?.(new IntlError(IntlErrorCode.FORMATTING_ERROR, 'bad'));
    expect(log.warn).toHaveBeenCalledOnce();
    expect(log.error).toHaveBeenCalledOnce();
    expect(config.getMessageFallback?.({ namespace: 'HomePage', key: 'nope', error: new IntlError(IntlErrorCode.MISSING_MESSAGE) })).toBe('HomePage.nope');
  });
  it('mergeMessages は入れ子を重ね、override を優先する', () => {
    expect(mergeMessages({ a: { b: '1', c: '2' }, d: '3' }, { a: { b: 'x' } })).toEqual({ a: { b: 'x', c: '2' }, d: '3' });
  });
  it('同梱の ja / en のメッセージは同じキーを持つ', async () => {
    const keys = (o: object, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    expect(keys(await messageLoaders.en())).toEqual(keys(await messageLoaders.ja()));
  });
});

describe('intlProxy（next-intl の createMiddleware）', () => {
  it('既定言語の URL は /ja へ書き換える（URL は変えない）', () => {
    const res = intlProxy(req('/about'));
    expect(res.headers.get('x-middleware-rewrite')).toBe('https://example.com/ja/about');
  });
  it('/ja/about は接頭辞なしの /about へリダイレクト（as-needed）', () => {
    const res = intlProxy(req('/ja/about'));
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get('location')!).pathname).toBe('/about');
  });
  it('/en/about はそのまま通し、Link ヘッダーで代替言語を知らせる', () => {
    const res = intlProxy(req('/en/about'));
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(res.headers.get('link')).toContain('hreflang="ja"');
  });
  it('接頭辞のない / は Accept-Language が en なら /en へ', () => {
    const res = intlProxy(req('/', { 'accept-language': 'en-US,en;q=0.9' }));
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get('location')!).pathname).toBe('/en');
  });
  it('NEXT_LOCALE Cookie が Accept-Language より優先', () => {
    const res = intlProxy(req('/', { 'accept-language': 'en', cookie: 'NEXT_LOCALE=ja' }));
    expect(res.headers.get('x-middleware-rewrite')).toBe('https://example.com/ja');
  });
});
