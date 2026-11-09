# shuro-wage(就労継続支援 B 型の工賃: 出席・月次の締め・最低工賃月額・平均工賃月額)

ZOOA フリーランスの「福祉事業会社向け 就労支援事業システム 開発支援」(案件一覧の題名)をもとにした、33 本目のダミー案件。**API とテスト**まで(画面・請求・国保連との連携は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 利用者・出席・収支・月次の締め・帳票: `src/service.ts`
- 工賃の按分: `src/lib/wageShare.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/members` → `PUT /api/members/:id/attendance`(作業時間) / `POST /api/entries`(収入・経費)
2. `POST /api/months/2026-11/close`(締め) → `GET /api/months/2026-11`(.csv は `/payments.csv`)
3. `GET /api/reports/average-wage?fiscalYear=2026`

## 未実装・制約
- 画面・請求・国保連との連携・実績報告の様式は未実装
- 出来高・均等割りなど按分の基準の切り替えは未対応(作業時間のみ)
- 締めの取り消し・訂正(再計算)は未対応
