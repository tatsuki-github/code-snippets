# task-hub(複数ツールのタスクの一元管理: 状態・優先度の正規化・別ツールの重複・急ぎ順の一覧)

GEECHS の「社内向け案件・タスク一元管理システム開発」(案件の例)をもとにした、68 本目のダミー案件。**API とテスト**まで(各ツールの API 連携・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 連携元・同期・一覧・重複: `src/service.ts`
- 正規化・重複・スコア: `src/lib/taskMerge.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `PUT /api/sources/:source`(管理者。status・priority の対応表)
2. `POST /api/sync/:source`(tasks・mode: partial / full)
3. `GET /api/tasks`(assignee・status・source・includeDone)、`GET /api/my/tasks`
4. `GET /api/duplicates`→ `POST /api/duplicates/merge`(keep・duplicates)、`DELETE /api/duplicates/:key`

## 未実装・制約
- 各ツールの API / Webhook・画面・まとめた後の双方向の更新は未実装
- 重複はタイトルの近さだけ(まとめるのは人が確認する)
- ロール: admin(連携・まとめ)・member(自分のタスク・一覧)
