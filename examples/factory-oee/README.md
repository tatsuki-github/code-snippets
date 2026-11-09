# factory-oee(製造ラインの設備総合効率: 稼働率・性能・良品率・停止ロスのパレート)

GEECHS の「製造業DXクラウドのテックリード」(案件の例)をもとにした、60 本目のダミー案件。**API とテスト**まで(PLC・IoT の取り込み・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 設備・停止・生産実績・OEE: `src/service.ts`
- OEE の計算: `src/lib/oee.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 9 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/machines`(管理者)→ `POST /api/machines/:id/downtimes`(start・end・reason)、`PUT /api/machines/:id/production`(date・total・good)
2. `GET /api/oee?date=2026-11-09`(`.csv` も)
3. `GET /api/machines/:id/pareto?from=&to=`

## 未実装・制約
- PLC・IoT の取り込み・画面・多拠点・品種ごとの理想サイクルは未実装
- ロール: admin(設備)・operator(停止・生産の記録)
