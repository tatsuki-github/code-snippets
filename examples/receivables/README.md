# receivables(売掛金の債権管理: 年齢別の滞留・消滅時効の完成日・貸倒)

TechReach の「債権管理システムリニューアル」(案件一覧の題名)をもとにした、25 本目のダミー案件。**API とテスト**まで(画面・既存債権の移行は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 債権・入金・時効の記録・貸倒: `src/service.ts`
- 滞留の集計と時効の計算: `src/lib/receivables.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 6 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/customers` → `POST /api/claims`(債権)
2. `POST /api/claims/:id/payments`(入金) / `POST /api/claims/:id/events`(催告・訴訟・判決) / `POST /api/claims/:id/write-off`
3. `GET /api/claims/:id`(時効の状態)、`GET /api/reports/aging`(.csv)、`GET /api/reports/limitation-watch?days=180`

## 未実装・制約
- 画面・督促状の作成・既存債権の移行は未実装
- 遅延損害金の計算(`arrears` を組み合わせる想定)は含めていない
- 協議を行う旨の合意・仮差押えによる猶予は未対応
