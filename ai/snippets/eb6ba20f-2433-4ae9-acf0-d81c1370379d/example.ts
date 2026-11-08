import { createFreeeClient } from './freeeApi';

// トークンの保存先は DB など永続化できる場所にする（ここでは例としてメモリ）
let stored = { accessToken: process.env.FREEE_ACCESS_TOKEN!, refreshToken: process.env.FREEE_REFRESH_TOKEN! };
const freee = createFreeeClient({
  clientId: process.env.FREEE_CLIENT_ID!,
  clientSecret: process.env.FREEE_CLIENT_SECRET!,
  loadTokens: async () => stored,
  saveTokens: async (t) => { stored = t; },
});

const companyId = 123456;
const deals = await freee.listAll<{ id: number; issue_date: string }>('/api/1/deals', 'deals', { company_id: companyId, start_issue_date: '2026-04-01' });
console.log(deals.length);

await freee.request('POST', '/api/1/deals', {
  body: { company_id: companyId, issue_date: '2026-11-01', type: 'income', details: [{ account_item_id: 1, tax_code: 1, amount: 11000 }] },
});
