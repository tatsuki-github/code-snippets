# site-schedule(建築現場向け工程管理: 稼働日の工程表・余裕・クリティカルパス・遅れの影響)

GEECHS の「建築現場向け工程管理Webシステム開発」(案件の例)をもとにした、49 本目のダミー案件。**API とテスト**まで(ガントチャートの画面・スマホアプリは未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 現場・工程・休工日・基準・影響: `src/service.ts`
- 工程表の計算: `src/lib/projectSchedule.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 8 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/sites`(着工日・土曜稼働・期限)→ `POST /api/sites/:id/tasks`(職種・日数・needs)
2. `GET /api/sites/:id/schedule`(.csv)、`POST /api/sites/:id/closures`(雨天など)
3. `GET /api/sites/:id/impact?taskId=..&extraDays=3`、`POST /api/sites/:id/baseline`

## 未実装・制約
- 画面(ガント)・気象データの自動取り込み・人員の平準化は未実装
- 先行関係は「終了後に開始」のみ
- ロール: manager(管理者)・supervisor(監督)。`ADMIN_EMAIL` / `ADMIN_PASSWORD` で最初の manager を作る
