import { breadcrumbs, faqPage, product, toScriptTag } from './jsonLd';

// 商品ページの <head> に入れる
const html = toScriptTag([
  breadcrumbs([{ name: 'ホーム', url: 'https://shop.example.com/' }, { name: '文具', url: 'https://shop.example.com/stationery' }]),
  product({ name: '万年筆', url: 'https://shop.example.com/pen', price: 12800, sku: 'PEN-001', brand: 'Example', rating: { value: 4.6, count: 128 } }),
  faqPage([{ question: '送料は？', answer: '全国一律 500 円です。' }]),
]);
console.log(html);
