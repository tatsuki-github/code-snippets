# log-ingest(ログの取り込み: 1 分窓の集計・遅れて届くイベント・再送の重複・補正)

ZOOA フリーランスの「オンプレサーバ(kubernetes)のログをDatabricks on AWS側に蓄積する機能開発案件」(案件一覧の題名)をもとにした、40 本目のダミー案件。**API とテスト**まで(Databricks への書き出し・クラスタ側のエージェントは未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 取り込み・保存・補正: `src/service.ts`
- 時間窓の集計: `src/lib/windowAgg.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 6 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/ingest/:source/batches`(batchId と events)
2. `POST /api/ingest/:source/flush` / `POST /api/ingest/:source/late/reprocess`
3. `GET /api/ingest/:source/metrics?key=error&from=...&to=...`、`GET /api/ingest/:source/status`

## 未実装・制約
- Databricks / Delta Lake への書き出し・クラスタ側のエージェントは未実装
- スライディング窓・セッション窓・百分位は未対応(固定幅の窓の件数・合計・最小・最大)
- 取り込み元ごとの窓の幅の設定は固定(1 分・30 秒)
