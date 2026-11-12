import { writeFile } from 'node:fs/promises';
import { LANDING_PAGE_CSP, renderLandingPage } from './landingPage';

const html = renderLandingPage({
  title: 'ヨヤクル | 美容室のためのネット予約',
  description: '電話に出られない時間の予約を逃さない。美容室・サロン向けのネット予約と事前決済を、最短 3 日で導入できます。',
  url: 'https://yoyakuru.example.com/',
  brand: 'ヨヤクル',
  accent: '#0b5cad',
  hero: { heading: '営業中の電話を、\n半分にする。', lead: '24 時間のネット予約と事前決済で、施術中の電話対応と無断キャンセルを減らします。', cta: { label: '無料で試す', href: '#contact' }, secondaryCta: { label: '料金を見る', href: '#pricing' }, note: '30 日間無料・クレジットカード不要' },
  features: { heading: '選ばれる理由', items: [{ icon: '📅', title: '空き枠を自動計算', body: 'スタッフ・席・所要時間から、予約できる時間だけを表示します。' }, { icon: '💳', title: '事前決済', body: '無断キャンセルを減らし、当日の会計を短くします。' }, { icon: '🔔', title: 'LINE でお知らせ', body: '前日に自動でリマインドします。' }] },
  steps: { heading: '導入の流れ', items: [{ title: 'お申し込み', body: 'フォームから 1 分で完了。' }, { title: '初期設定', body: 'メニューと営業時間を登録します。' }, { title: '公開', body: '予約ページの URL を SNS に貼るだけ。' }] },
  pricing: { heading: '料金', note: '表示は税込です。', plans: [{ name: 'ライト', price: '¥3,300', period: '/ 月', features: ['スタッフ 3 名まで', 'メール通知'], cta: { label: '申し込む', href: '#contact' } }, { name: 'スタンダード', price: '¥8,800', period: '/ 月', features: ['スタッフ無制限', 'LINE 通知', '事前決済'], cta: { label: '申し込む', href: '#contact' }, highlighted: true }] },
  faq: { heading: 'よくある質問', items: [{ question: '途中で解約できますか？', answer: 'はい。いつでも解約でき、違約金はありません。' }] },
  contact: { heading: 'お問い合わせ', action: '/api/contact', privacyHref: '/privacy' },
  footer: { company: '株式会社サンプル', links: [{ label: '特定商取引法に基づく表記', href: '/legal' }] },
});

await writeFile('index.html', html); // 静的ホスティングへそのまま置ける
// 動的に返す場合
export const response = new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': LANDING_PAGE_CSP } });
