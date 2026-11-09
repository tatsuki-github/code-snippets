# parking-contract(月極駐車場の契約管理: 区画の空き・日割り・解約予告・管理会社への送金明細)

ITプロパートナーズの「基幹プロダクト開発におけるフルスタック」(モビリティ×不動産Tech、案件 23022)をもとにした、20 本目のダミー案件。**API とテスト**まで(画面・決済連携は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 契約の状態・請求・解約・送金: `src/service.ts`
- 日割りと解約予告: `src/lib/proration.ts`、契約の状態遷移: `src/lib/stateMachine.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 10 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/contracts`(区画・契約者・開始日)→ `POST .../activate`(初回の請求: 初月の日割り + 翌月分)/ `POST .../withdraw`(申込の取消)
2. `POST /api/billing/runs`(月次の請求)、`POST /api/charges/:id/paid`(入金)
3. `POST .../cancel`(解約日。1 か月前の申し出・月末のみ)/ `POST .../revoke-cancel`(撤回)、夜間に `POST /api/jobs/close-ended`
4. `GET /api/lots/:id/spaces?on=YYYY-MM-DD`(区画の状況)
5. `POST /api/remittances`(管理会社・対象月)→ `GET /api/remittances/:id/statement.csv`(送金明細)

## 未実装・制約
- 口座振替・カード決済との連携、入金の自動消込、画面、契約書の電子署名は未実装
- 消費税(駐車場の賃料は課税)・保証金・事務手数料は金額に含めていない
