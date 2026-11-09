# ad-channel-mix(採用媒体の予算配分: 媒体ごとの収穫逓減の曲線と、総予算の最適な割り振り)

GEECHS の「採用媒体最適化サービスフロントエンド開発」(案件の例)をもとにした、65 本目のダミー案件。**API とテスト**まで(画面・媒体 API 連携は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 媒体・実績・曲線・提案: `src/service.ts`
- 曲線の当てはめと配分: `src/lib/channelMix.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/channels`(管理者)→ `PUT /api/channels/:id/stats`(weekStart・spend・applications・hires)
2. `GET /api/channels/:id/curve`、`GET /api/report?weeks=8`
3. `POST /api/plans`(weeklyBudget・step・maxShiftPct)→ `GET /api/plans/:id`

## 未実装・制約
- 画面・媒体 API 連携・出稿額の自動変更・季節性は未実装
- 成果は応募数(採用までの遅れ・質は考慮しない)
- ロール: admin(媒体)・marketer(実績・提案)
