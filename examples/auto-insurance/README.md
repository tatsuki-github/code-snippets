# auto-insurance(自動車保険: 契約・短期料率の解約返戻・等級の更新・満期の案内)

ZOOA フリーランスの「Guidewireクラウド製品(損保向け)の日本市場向け機能開発におけるPO/PM支援」(案件一覧の題名)をもとにした、35 本目のダミー案件。**API とテスト**まで(画面・特約・フリート契約・基幹製品との連携は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 契約・事故・解約・更新: `src/service.ts`
- 保険料まわりの計算: `src/lib/insuranceRating.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 6 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/policies` → `POST /api/policies/:id/claims`(事故)
2. `POST /api/policies/:id/cancel`(解約日) / `POST /api/policies/:id/renew`(基準保険料)
3. `GET /api/policies/:id`、`GET /api/expiring`(.csv)

## 未実装・制約
- 画面・特約・フリート契約・分割払い・消費税は未実装
- 等級の係数と事故有係数は例の式(実際の料率表ではない)
- 保険期間が 1 年でない契約(長期・短期)は未対応
