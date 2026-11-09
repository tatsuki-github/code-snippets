import { buildRedirects, suggestFrom404s, urlFromPattern, validateRules, toCloudflareRedirects } from './wpRedirects';

const src = {
  site: { link: 'https://blog.example.com' },
  items: [
    { id: 1, type: 'post', status: 'publish', slug: 'hello', link: 'https://blog.example.com/2026/05/hello/', parentId: 0, attachmentUrl: null },
    { id: 2, type: 'post', status: 'publish', slug: '%e6%97%a5%e8%a8%98', link: 'https://blog.example.com/%e6%97%a5%e8%a8%98/', parentId: 0, attachmentUrl: null },
  ],
};
const { rules, queryRules } = buildRedirects(src, { targets: { post: (i) => urlFromPattern('/posts/{slug}', i.id === 2 ? '日記' : i.slug) }, trailingSlashVariants: false });
console.log(rules.map((r) => `${r.source} → ${r.destination}`)); // /2026/05/hello/ → /posts/hello、/%E6%97%A5%E8%A8%98/ → /posts/日記、/日記/ → /posts/日記
console.log(queryRules); // ?p=1 / ?p=2 はパスだけの規則にできないので別（ホスト側の規則で）
console.log(validateRules(rules)); // [] 問題なし
console.log(toCloudflareRedirects(rules).text); // _redirects 形式
console.log(suggestFrom404s([{ path: '/2026/05/hello', count: 12 }], rules)); // 末尾スラッシュの違いも規則で救える
