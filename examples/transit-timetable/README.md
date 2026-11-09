# transit-timetable(交通情報: 時刻表の取り込み・25 時台の深夜便・次の発車と終電の検索)

TechReach の「交通情報サービスクラウド化対応」(案件一覧の題名)をもとにした、36 本目のダミー案件。**API とテスト**まで(経路探索・遅延の反映・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 停留所・ダイヤの取り込み・検索: `src/service.ts`
- 時刻の計算: `src/lib/timetable.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 6 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/stops` → `POST /api/timetables/import`(CSV)
2. `GET /api/stops/:id/next?date=2026-11-10&time=00:10&count=3`(省略で現在)
3. `GET /api/stops/:id/last?date=2026-11-09`、`PUT /api/day-overrides`(臨時ダイヤ)

## 未実装・制約
- 乗り換え・経路探索・運賃は未実装
- 遅延・運休の反映、系統の分岐、通過・降車専用の停車は未対応
- GTFS の直接の取り込みは未対応(CSV の形式のみ)
