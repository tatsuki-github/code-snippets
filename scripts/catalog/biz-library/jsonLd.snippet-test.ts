import { describe, expect, it } from 'vitest';
import { article, breadcrumbs, faqPage, organization, product, toScriptJson, toScriptTag } from './jsonLd';

describe('jsonLd', () => {
  it('パンくず: 位置は 1 から。URL は絶対 URL だけ', () => {
    const b = breadcrumbs([{ name: 'ホーム', url: 'https://a.com/' }, { name: '文具', url: 'https://a.com/s' }]) as { itemListElement: { position: number }[] };
    expect(b.itemListElement.map((x) => x.position)).toEqual([1, 2]);
    expect(() => breadcrumbs([{ name: 'x', url: '/relative' }])).toThrow();
    expect(() => breadcrumbs([])).toThrow();
    expect(() => breadcrumbs([{ name: '', url: 'https://a.com' }])).toThrow();
  });
  it('FAQ・組織・記事の形', () => {
    expect(faqPage([{ question: 'Q', answer: 'A' }])).toMatchObject({ '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', acceptedAnswer: { text: 'A' } }] });
    expect(() => faqPage([])).toThrow();
    expect(organization({ name: 'X', url: 'https://x.com', sameAs: ['https://twitter.com/x'] })).toMatchObject({ '@type': 'Organization', sameAs: ['https://twitter.com/x'] });
    const a = article({ headline: '見出し', url: 'https://a.com/1', datePublished: '2026-04-01', authorName: '山田' }) as { dateModified: string };
    expect(a.dateModified).toBe('2026-04-01'); // 省略時は公開日
    expect(() => article({ headline: 'あ'.repeat(111), url: 'https://a.com/1', datePublished: '2026-04-01', authorName: 'x' })).toThrow();
    expect(() => article({ headline: 'a', url: 'https://a.com/1', datePublished: '2026/04/01', authorName: 'x' })).toThrow();
    expect(() => article({ headline: 'a', url: 'https://a.com/1', datePublished: '2026-04-01T09:00:00+09:00', authorName: '' })).toThrow();
  });
  it('商品: JPY は整数の文字列、在庫なしは OutOfStock、評価の範囲検査', () => {
    const p = product({ name: 'ペン', url: 'https://a.com/p', price: 12800, inStock: false }) as { offers: { price: string; priceCurrency: string; availability: string } };
    expect(p.offers).toMatchObject({ price: '12800', priceCurrency: 'JPY', availability: 'https://schema.org/OutOfStock' });
    expect((product({ name: 'pen', url: 'https://a.com/p', price: 9.5, currency: 'USD' }) as typeof p).offers.price).toBe('9.50');
    expect(() => product({ name: 'x', url: 'https://a.com', price: -1 })).toThrow();
    expect(() => product({ name: 'x', url: 'https://a.com', price: 1, rating: { value: 6, count: 1 } })).toThrow();
    expect(() => product({ name: 'x', url: 'https://a.com', price: 1, rating: { value: 5, count: 0 } })).toThrow();
  });
  it('script への埋め込み: </script> や & をエスケープして脱出させない。戻すと元のデータ', () => {
    const data = faqPage([{ question: '</script><script>alert(1)</script>', answer: 'A&B ' + String.fromCharCode(0x2028) }]);
    const s = toScriptJson(data);
    expect(s).not.toContain('<');
    expect(s).not.toContain('>');
    expect(s).not.toContain('&');
    expect(s).not.toContain(String.fromCharCode(0x2028));
    expect(JSON.parse(s)).toEqual(data);
    expect(toScriptTag(data).match(/<\/script>/g)).toHaveLength(1);
  });
});
