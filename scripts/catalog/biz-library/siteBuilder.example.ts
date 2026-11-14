import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { buildSite, type SiteConfig } from './siteBuilder';

// 依頼ごとに変えるのは「どのページに、どの区画を、どの順で置くか」とテーマだけ。
const config: SiteConfig = {
  name: '山田歯科クリニック',
  baseUrl: 'https://yamada-dental.example.com',
  description: '熊本市の歯科医院。むし歯・歯周病の治療から、予防とホワイトニングまで。土曜も診療しています。',
  theme: { preset: 'clinic' },
  icon: '🦷',
  ogImage: 'https://yamada-dental.example.com/og.png',
  nav: [
    { label: '診療案内', href: '/services/' },
    { label: '医院紹介', href: '/about/' },
    { label: 'お知らせ', href: '/blog/' },
    { label: 'アクセス', href: '/access/' },
  ],
  headerCta: { label: '予約する', href: '/access/#contact' },
  organization: { type: 'Dentist', telephone: '+81-96-000-0000', address: '熊本県熊本市中央区○○ 1-2-3' },
  footer: { company: '山田歯科クリニック', year: 2026, links: [{ label: 'プライバシーポリシー', href: '/privacy/' }] },
  pages: [
    {
      path: '/',
      title: '山田歯科クリニック | 熊本市の歯医者',
      description: '熊本市中央区の歯科医院。痛みに配慮した治療と、通いやすい土曜診療。むし歯・歯周病・予防歯科・ホワイトニングに対応します。',
      sections: [
        { type: 'hero', heading: '痛みに配慮した、\n通いやすい歯医者です。', lead: '土曜も 17 時まで。お仕事帰りにも通えます。', cta: { label: '診療案内を見る', href: '/services/' }, secondaryCta: { label: 'アクセス', href: '/access/' } },
        { type: 'features', heading: '選ばれる理由', items: [{ icon: '🕊️', title: '痛みへの配慮', body: '表面麻酔と細い針で、注射の痛みを抑えます。' }, { icon: '📅', title: '土曜も診療', body: '平日に通えない方もご安心ください。' }, { icon: '🪥', title: '予防を重視', body: '治療後も、定期検診で健康を守ります。' }] },
        { type: 'stats', items: [{ value: '20 年', label: '地域で診療' }, { value: '5,000 人', label: '累計の患者数' }] },
        { type: 'faq', heading: 'よくある質問', items: [{ question: '予約は必要ですか？', answer: '予約優先です。お電話かフォームからどうぞ。' }] },
        { type: 'cta', heading: 'まずはお気軽にご相談ください', cta: { label: 'アクセスと予約', href: '/access/' } },
      ],
    },
    { path: '/services/', title: '診療案内', description: '一般歯科・予防歯科・小児歯科・ホワイトニングの診療内容と料金の目安をご案内します。保険診療にも対応しています。', sections: [{ type: 'table', heading: '診療メニュー', columns: ['メニュー', '内容', '料金の目安'], rows: [['むし歯治療', '保険診療', '保険適用'], ['ホワイトニング', '医院で行う施術', '¥33,000〜']] }] },
    { path: '/about/', title: '医院紹介', description: '院長あいさつと医院の沿革。地域の皆さまに長く通っていただける歯科医院を目指しています。', sections: [{ type: 'text', heading: '院長あいさつ', body: '**山田太郎**です。\n\n- 説明を丁寧に\n- 無理に勧めない' }, { type: 'timeline', heading: '沿革', items: [{ label: '2006 年', body: '開院' }, { label: '2020 年', body: '診療室を増設' }] }] },
    { path: '/access/', title: 'アクセス・ご予約', description: '熊本市中央区の山田歯科クリニックへのアクセスと診療時間、ご予約フォームです。駐車場を 5 台分ご用意しています。', sections: [{ type: 'access', heading: '診療時間・アクセス', address: '熊本県熊本市中央区○○ 1-2-3', hours: [{ label: '平日', value: '9:00〜18:00' }, { label: '土曜', value: '9:00〜17:00' }], tel: '096-000-0000', mapUrl: 'https://maps.example.com/?q=yamada' }, { type: 'contact', id: 'contact', heading: 'ご予約・お問い合わせ', action: '/api/contact', privacyHref: '/privacy/' }] },
    { path: '/privacy/', title: 'プライバシーポリシー', description: '山田歯科クリニックが取得する個人情報の利用目的・管理・開示請求の方法についてご案内します。', sections: [{ type: 'text', body: '## 利用目的\n\n診療・ご予約の連絡のために利用します。' }] },
  ],
  posts: [{ slug: 'year-end-hours', title: '年末年始の診療のお知らせ', date: '2026-11-10', description: '12 月 29 日から 1 月 3 日まで休診します。', body: '12 月 29 日〜1 月 3 日は休診です。\n\n## 急患の場合\n\nお電話でご相談ください。' }],
};

const { files, warnings } = buildSite(config);
if (warnings.length) console.warn(warnings.join('\n')); // リンク切れ・題名や説明文の長さ

// 書き出し。出力先の外へは書かない（path は buildSite が検査済みだが、念のため）。
const out = resolve('dist');
for (const [path, body] of Object.entries(files)) {
  const target = resolve(join(out, path));
  if (!target.startsWith(out + sep)) throw new Error(`出力先の外です: ${path}`);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, body);
}
// あとは dist/ を Cloudflare Pages / Netlify / GitHub Pages へ置く。_headers はそのまま使える。
// 送信先の /api/contact は別途用意する（受け取り側で入力検証と、website の値が入っていたら捨てる処理を行う）。
