# pii-vault(決済プラットフォームの個人情報保護基盤: 暗号化・閲覧記録・保存期間・削除請求)

GEECHS の「決済プラットフォーム個人情報保護基盤の開発・保守」(案件の例)をもとにした、57 本目のダミー案件。**API とテスト**まで(トークン化の外部連携・鍵管理サービス・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 顧客・問い合わせ・取引・請求・バッチ: `src/service.ts`(保存期間の規則 `RULES` もここ)
- 保存期間の判断: `src/lib/retentionPolicy.ts`(MCP で取得したスニペット)、暗号化: `fieldCrypto.ts`、マスキング: `piiMask.ts`

## 動かす

```bash
npm ci
npm test         # 8 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) PII_KEY=$(openssl rand -base64 32) ADMIN_EMAIL=dpo@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/customers`、`GET /api/customers/:id`(`?reveal=1&purpose=...` は個人情報管理者のみ)、`POST /api/customers/:id/close`
2. `POST /api/requests`(access / erasure)→ `POST /api/requests/:id/process`(個人情報管理者)、`GET /api/requests?state=due_soon`
3. バッチ: `POST /api/jobs/purge`(毎日)、`PUT /api/customers/:id/legal-hold`

## 未実装・制約
- 外部サービスへのトークン化・鍵管理サービス・バックアップや分析基盤の削除・本人確認・画面は未実装
- 保存期間は例(法務と決める)
- ロール: dpo(個人情報管理者: 閲覧・請求の処理・バッチ・保全)・staff
