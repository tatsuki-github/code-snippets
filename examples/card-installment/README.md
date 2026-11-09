# card-installment(カードの分割払い・リボ払い: 返済予定表・締め日と支払日・遅れた入金の充当)

TechReach の「大手クレジットカード会社向け基幹システム更改支援」(案件一覧の題名)をもとにした、34 本目のダミー案件。**API とテスト**まで(画面・繰上返済・口座振替・移行は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 契約・請求・入金: `src/service.ts`
- 返済予定表と実質年率: `src/lib/amortization.ts`、遅延損害金と充当: `src/lib/arrears.ts`(どちらも MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 6 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/customers` → `POST /api/contracts`(months か monthlyPayment)
2. `POST /api/billing/2026-12` → `GET /api/customers/:id/statements`
3. `POST /api/statements/:id/payments`、`GET /api/contracts/:id/schedule.csv`

## 未実装・制約
- 画面・繰上返済・途中解約・口座振替ファイル・既存データの移行は未実装
- 日割りの手数料・ボーナス併用・変動金利は未対応
- ポイント・キャンペーン金利・限度額管理は含めない
