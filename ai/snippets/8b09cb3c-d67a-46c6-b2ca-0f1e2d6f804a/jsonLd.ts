/**
 * 構造化データ（schema.org の JSON-LD）の生成。検索結果のリッチ表示（パンくず・FAQ・商品・記事・組織）向け。
 * <script type="application/ld+json"> に埋め込むときの「</script> での脱出」を防ぐシリアライズ付き。外部ライブラリ不要。
 */
type Json = Record<string, unknown>;
const ctx = 'https://schema.org';
const need = (o: Record<string, unknown>) => {
  for (const [k, v] of Object.entries(o)) if (v === undefined || v === null || v === '') throw new Error(`必須項目が空です: ${k}`);
};
const abs = (url: string, label: string) => {
  if (!/^https?:\/\//.test(url)) throw new Error(`${label} は http(s) の絶対 URL にしてください: ${url}`);
  return url;
};
const iso = (d: string, label: string) => {
  if (!/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2}))?$/.test(d)) throw new Error(`${label} は ISO 8601 にしてください: ${d}`);
  return d;
};

export const organization = (o: { name: string; url: string; logo?: string; sameAs?: string[] }): Json => (need(o), { '@context': ctx, '@type': 'Organization', name: o.name, url: abs(o.url, 'url'), ...(o.logo ? { logo: abs(o.logo, 'logo') } : {}), ...(o.sameAs?.length ? { sameAs: o.sameAs.map((u) => abs(u, 'sameAs')) } : {}) });

export const breadcrumbs = (items: { name: string; url: string }[]): Json => {
  if (!items.length) throw new Error('パンくずが空です');
  return { '@context': ctx, '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => (need(it), { '@type': 'ListItem', position: i + 1, name: it.name, item: abs(it.url, 'url') })) };
};
export const faqPage = (qa: { question: string; answer: string }[]): Json => {
  if (!qa.length) throw new Error('FAQ が空です');
  return { '@context': ctx, '@type': 'FAQPage', mainEntity: qa.map((x) => (need(x), { '@type': 'Question', name: x.question, acceptedAnswer: { '@type': 'Answer', text: x.answer } })) };
};
export const article = (o: { headline: string; url: string; datePublished: string; dateModified?: string; authorName: string; images?: string[]; publisherName?: string }): Json => {
  need({ headline: o.headline, url: o.url, datePublished: o.datePublished, authorName: o.authorName });
  if (o.headline.length > 110) throw new Error('headline は 110 文字以内にしてください（Google の推奨）');
  return { '@context': ctx, '@type': 'Article', headline: o.headline, mainEntityOfPage: abs(o.url, 'url'), datePublished: iso(o.datePublished, 'datePublished'), dateModified: iso(o.dateModified ?? o.datePublished, 'dateModified'), author: { '@type': 'Person', name: o.authorName }, ...(o.images?.length ? { image: o.images.map((u) => abs(u, 'image')) } : {}), ...(o.publisherName ? { publisher: { '@type': 'Organization', name: o.publisherName } } : {}) };
};
export const product = (o: { name: string; url: string; images?: string[]; sku?: string; brand?: string; price: number; currency?: string; inStock?: boolean; rating?: { value: number; count: number } }): Json => {
  need({ name: o.name, url: o.url });
  if (!(o.price >= 0) || !Number.isFinite(o.price)) throw new Error('price は 0 以上の数値にしてください');
  if (o.rating && (!(o.rating.value >= 1 && o.rating.value <= 5) || !(o.rating.count >= 1))) throw new Error('rating は 1〜5、件数は 1 以上にしてください');
  return {
    '@context': ctx, '@type': 'Product', name: o.name,
    ...(o.images?.length ? { image: o.images.map((u) => abs(u, 'image')) } : {}), ...(o.sku ? { sku: o.sku } : {}), ...(o.brand ? { brand: { '@type': 'Brand', name: o.brand } } : {}),
    offers: { '@type': 'Offer', url: abs(o.url, 'url'), price: o.price.toFixed(o.currency === 'JPY' || !o.currency ? 0 : 2), priceCurrency: o.currency ?? 'JPY', availability: `${ctx}/${o.inStock === false ? 'OutOfStock' : 'InStock'}` },
    ...(o.rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: o.rating.value, reviewCount: o.rating.count } } : {}),
  };
};

/** <script type="application/ld+json"> の中身。< > & と行区切り文字をエスケープして、本文に </script> があっても抜け出せないようにする */
export function toScriptJson(data: Json | Json[]): string {
  const ls = String.fromCharCode(0x2028), ps = String.fromCharCode(0x2029);
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').split(ls).join('\\u2028').split(ps).join('\\u2029');
}
export const toScriptTag = (data: Json | Json[]) => `<script type="application/ld+json">${toScriptJson(data)}</script>`;
