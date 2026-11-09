# smart-building(スマートビルの会議室予約: 定例の繰り返し・休館日・チェックインと自動解放)

GEECHS の「オフィスワーカー向けのスマートビルアプリの新機能開発」(案件の例)をもとにした、54 本目のダミー案件。**API とテスト**まで(アプリ画面・IoT 連携・通知は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 会議室・予約・定例・チェックイン・解放: `src/service.ts`
- 繰り返しの展開: `src/lib/recurrence.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 10 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/rooms`(管理者)→ `POST /api/reservations`(roomId・date・start・end・title)、`GET /api/rooms/:id/availability?date=`
2. 定例: `POST /api/series`(rule: freq・interval・byWeekday・byMonthDay / nth・start・until / count、onConflict: fail / skip)、`DELETE /api/series/:id`
3. `POST /api/reservations/:id/check-in`、バッチ: `POST /api/jobs/extend-series`(毎日)、`POST /api/jobs/release-no-shows`(数分ごと)

## 未実装・制約
- 画面・入退館や空調などの IoT 連携・通知・外部カレンダー連携は未実装
- 定例の 1 回だけの時刻変更・以降すべての変更は未対応(取り消しと作り直し)
- ロール: admin(会議室・バッチ・全予約の取消)・member
