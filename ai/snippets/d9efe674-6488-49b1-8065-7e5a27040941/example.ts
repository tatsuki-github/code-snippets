import { renderInvoice } from './invoiceHtml';

const { html, summary, missing } = renderInvoice({
  number: 'INV-2026-0412',
  issueDate: '2026-04-30',
  transactionDate: '2026年4月分',
  dueDate: '2026-05-31',
  subject: '保守運用費用（4月分）',
  seller: { name: '株式会社サンプル開発', postalCode: '860-0000', address: '熊本県熊本市中央区1-2-3', registrationNumber: 'T1234567890123', tel: '096-000-0000' },
  buyer: { name: '山田商事株式会社' },
  items: [
    { description: 'システム保守（月額）', quantity: 1, unit: '式', unitPrice: 80000, rate: 10 },
    { description: '追加開発', quantity: 12.5, unit: '時間', unitPrice: 6000, rate: 10 },
    { description: '会議用のお茶', quantity: 24, unit: '本', unitPrice: 120, rate: 8 }, // 軽減税率（※ が付く）
    { description: 'お値引き', quantity: 1, unitPrice: -5000, rate: 10 },
  ],
  bank: { bankName: 'サンプル銀行', branch: '本店', accountType: '普通', accountNumber: '1234567', holder: 'カ）サンプルカイハツ' },
  notes: 'いつもありがとうございます。',
});
if (missing.length) throw new Error(`適格請求書の記載事項が不足: ${missing.join('、')}`);
console.log(summary.total); // 税率ごとに 1 回だけ端数処理した合計

// PDF にする（Playwright の例）:
//   const page = await browser.newPage(); await page.setContent(html); await page.pdf({ path: 'invoice.pdf', format: 'A4', printBackground: true });
// HTTP で返すときは content-type: text/html; charset=utf-8。他人が入力した値を含むので、スクリプトを許可しない CSP を付ける
export const response = new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } });
