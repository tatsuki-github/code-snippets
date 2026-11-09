# crew-roster(乗員の勤務割: 割り当て時の規則チェック・例外の記録・月次の乗務時間)

TechReach の「航空系運航・乗員管理システム保守開発支援」(案件一覧の題名)をもとにした、32 本目のダミー案件。**API とテスト**まで(画面・運航システムとの連携は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 乗員・勤務の割り当て・月次: `src/service.ts`
- 規則のチェック: `src/lib/dutyRoster.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 8 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/crew` → `POST /api/crew/:id/duties`(違反なら 409。管理者は `override` で例外)
2. `GET /api/crew/:id/month?month=2026-11`・`GET /api/roster/summary`(.csv)
3. 管理者: `PUT /api/rules`、`DELETE /api/duties/:id`

## 未実装・制約
- 画面・運航システムとの連携・時差のある路線の乗務時間は未実装
- 訓練・待機・年間の上限(365 日の窓)・職種ごとの規則は未対応(規則は 1 組)
- 法定基準そのものは持たない(数値は設定)
