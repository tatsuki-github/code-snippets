import { describe, expect, it } from 'vitest';
import { compilePattern, matchesAny, parseUrl } from '../scripts/catalog/biz-library/urlMatch';
import { canShow, pruneImpressions, validateRule, type CapRule } from '../scripts/catalog/biz-library/frequencyCap';

describe('urlMatch', () => {
  it.each([
    ['/products/*', '/products/123', true], ['/products/*', '/products/123/', true], ['/products/*', '/products', false], ['/products/*', '/products/1/reviews', false],
    ['/products/*', 'https://shop.example.com/products/123?ref=ad#top', true], ['/blog/**', '/blog', true], ['/blog/**', '/blog/a/b/c', true], ['/blog/**', '/news/a', false],
    ['/a/**/z', '/a/z', true], ['/a/**/z', '/a/b/c/z', true], ['/a/**/z', '/a/b/c', false], ['/*/edit', '/users/edit', true], ['/*/edit', '/edit', false], ['/', '/', true], ['/', '/x', false],
    ['/cart', '/Cart', false], ['/cart', '/cart?x=1', true], ['/日本語/*', '/%E6%97%A5%E6%9C%AC%E8%AA%9E/1', true], ['/**', '/', true], ['/**', '/a/b', true],
  ])('%s と %s → %s', (pattern, url, expected) => expect(compilePattern(pattern)(url)).toBe(expected));
  it('ホストを指定したパターンはホストも比較する(大文字小文字は無視)。ホスト無しは全ホスト', () => {
    const m = compilePattern('https://shop.example.com/cart');
    expect(m('https://SHOP.example.com/cart')).toBe(true);
    expect(m('https://evil.example.com/cart')).toBe(false);
    expect(m('https://shop.example.com.evil.example/cart')).toBe(false);
    expect(m('/cart')).toBe(false); // ホストが分からない URL は一致させない
    expect(compilePattern('/cart')('https://anything.example.com/cart')).toBe(true);
  });
  it('不正なパターンは例外。不正な URL は一致しない(例外にしない)', () => {
    for (const bad of ['', 'x'.repeat(301), '/a*b/c', '/a/**/**/b', 'https://*.example.com/x', 'javascript:alert(1)', `/${'a/'.repeat(25)}`, 'ftp://x/y']) expect(() => compilePattern(bad), bad).toThrow(RangeError);
    const m = compilePattern('/a/*');
    for (const url of ['', 'javascript:alert(1)', 'http://', 'x'.repeat(3000), 'ftp://example.com/a/b']) expect(m(url), url).toBe(false);
    expect(parseUrl('/a/%E0%A4%A')).not.toBeNull(); // 壊れたパーセントエンコードでも落ちない
  });
  it('ReDoS にならない: 長い URL と ** の多いパターンでも短時間で終わる', () => {
    const m = compilePattern('/**/*/**/*/**/*/**/x');
    const url = `/${'a/'.repeat(90)}y`;
    const t = Date.now();
    expect(m(url)).toBe(false);
    expect(Date.now() - t).toBeLessThan(500);
  });
  it('matchesAny: 空は全ページ、複数のどれか', () => {
    expect(matchesAny([], '/x')).toBe(true);
    expect(matchesAny(['/a', '/b/*'], '/b/1')).toBe(true);
    expect(matchesAny(['/a', '/b/*'], '/c')).toBe(false);
  });
});

describe('frequencyCap', () => {
  const now = 1_800_000_000_000, H = 3_600_000, D = 86_400_000;
  it('always / once', () => {
    expect(canShow({ mode: 'always' }, [now - 1, now - 2], now)).toEqual({ ok: true });
    expect(canShow({ mode: 'once' }, [], now)).toEqual({ ok: true });
    expect(canShow({ mode: 'once' }, [now - 10 * D], now)).toEqual({ ok: false, reason: 'once', nextEligibleAt: null });
  });
  it('per_period: 前回から期間をあける(ちょうどで解禁)', () => {
    const rule: CapRule = { mode: 'per_period', periodSec: 86_400 };
    expect(canShow(rule, [], now).ok).toBe(true);
    expect(canShow(rule, [now - D + 1], now)).toEqual({ ok: false, reason: 'period', nextEligibleAt: now + 1 });
    expect(canShow(rule, [now - D], now).ok).toBe(true);
    expect(canShow(rule, [now - 5 * D, now - 2 * H], now).ok).toBe(false); // 一番新しい表示を見る
  });
  it('max_per_window: 窓の中で N 回まで。次に出せる時刻は窓を出る時刻', () => {
    const rule: CapRule = { mode: 'max_per_window', max: 2, windowSec: 7 * 86_400 };
    expect(canShow(rule, [now - 8 * D, now - 6 * D], now).ok).toBe(true); // 8 日前は窓の外
    expect(canShow(rule, [now - 6 * D, now - 1 * H], now)).toEqual({ ok: false, reason: 'window', nextEligibleAt: now - 6 * D + 7 * D });
    expect(canShow(rule, [now - 6 * D, now - 3 * D, now - 1 * H], now)).toEqual({ ok: false, reason: 'window', nextEligibleAt: now - 3 * D + 7 * D }); // 3 回あるなら新しい 2 回が窓に残る時刻
    expect(canShow({ mode: 'max_per_window', max: 1, windowSec: 60 }, [now - 60_000], now).ok).toBe(true); // 窓の端はちょうど外
  });
  it('per_session: 訪問(間隔が 30 分以上あくと別)ごとに N 回まで', () => {
    const rule: CapRule = { mode: 'per_session', max: 2 };
    expect(canShow(rule, [now - 5 * H, now - 4 * H], now).ok).toBe(true); // 前の訪問
    expect(canShow(rule, [now - 20 * 60_000, now - 10 * 60_000], now)).toEqual({ ok: false, reason: 'session', nextEligibleAt: now - 10 * 60_000 + 1_800_000 });
    expect(canShow(rule, [now - 5 * H, now - 20 * 60_000], now).ok).toBe(true); // 今の訪問では 1 回だけ
    expect(canShow(rule, [now - 40 * 60_000, now - 35 * 60_000], now).ok).toBe(true); // 最後の表示から 30 分以上たてば別の訪問
    expect(canShow({ mode: 'per_session', max: 1, sessionGapSec: 60 }, [now - 30_000], now).ok).toBe(false);
  });
  it('未来の履歴(端末の時計ずれ・改ざん)は無視する。NaN も', () => {
    expect(canShow({ mode: 'once' }, [now + D, NaN, Infinity], now).ok).toBe(true);
    expect(canShow({ mode: 'per_period', periodSec: 3600 }, [now + 10 * D], now).ok).toBe(true);
  });
  it('規則の検証: 不正な値は理由を返し、canShow は例外', () => {
    for (const bad of [{ mode: 'per_period', periodSec: 0 }, { mode: 'per_period', periodSec: -1 }, { mode: 'per_period', periodSec: NaN }, { mode: 'max_per_window', max: 0, windowSec: 10 }, { mode: 'max_per_window', max: 1.5, windowSec: 10 }, { mode: 'per_session', max: 0 }, { mode: 'nope' }, { mode: 'per_period', periodSec: 1e12 }] as unknown as CapRule[]) {
      expect(validateRule(bad), JSON.stringify(bad)).not.toEqual([]);
      expect(() => canShow(bad, [], now)).toThrow(RangeError);
    }
    expect(validateRule({ mode: 'max_per_window', max: 3, windowSec: 600 })).toEqual([]);
  });
  it('履歴の剪定: 判定に不要な古い履歴・未来・巨大な履歴を捨てる', () => {
    expect(pruneImpressions({ mode: 'per_period', periodSec: 3600 }, [now - 2 * H, now - 10 * 60_000, now + H], now)).toEqual([now - 10 * 60_000]);
    expect(pruneImpressions({ mode: 'once' }, [now - 100 * D], now)).toEqual([now - 100 * D]); // 一度でも出したことは覚えておく
    expect(pruneImpressions({ mode: 'always' }, [now - 1], now)).toEqual([]);
    const many = Array.from({ length: 1000 }, (_, i) => now - 1000 + i);
    expect(pruneImpressions({ mode: 'max_per_window', max: 5, windowSec: 3600 }, many, now, 10)).toHaveLength(10);
    // 剪定しても判定結果は変わらない
    const rule: CapRule = { mode: 'max_per_window', max: 2, windowSec: 3600 };
    const hist = [now - 5 * H, now - 50 * 60_000, now - 10 * 60_000];
    expect(canShow(rule, pruneImpressions(rule, hist, now), now)).toEqual(canShow(rule, hist, now));
  });
});
