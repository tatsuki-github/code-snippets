# doc-archive(文書管理: フォルダ階層のアクセス権の継承・版・書類番号・移動と削除)

GEECHS の「次期文書管理システム刷新におけるバッチ・バックエンド開発」(案件の例)をもとにした、69 本目のダミー案件。**API とテスト**まで(ファイル本体の保存・全文検索・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- ノード・アクセス権・版・移動・削除: `src/service.ts`
- 権限の継承: `src/lib/aclInherit.ts`、書類番号: `src/lib/documentNumber.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 10 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/groups`(管理者)→ `POST /api/nodes`(parentId・kind・name)
2. `PUT /api/nodes/:id/acl`・`PUT /api/nodes/:id/inherit`(manage)
3. `GET /api/nodes/:id`・`GET /api/tree`
4. `POST /api/documents/:id/versions`、`PUT /api/nodes/:id/parent`、`DELETE /api/nodes/:id`・`POST /api/nodes/:id/restore`

## 未実装・制約
- ファイル本体の保存・全文検索・保存期間のバッチ・外部ディレクトリ(AD)の同期・画面は未実装
- 全員が属する `group:all` を暗黙のグループとして扱う
- ロール: admin(全ノードの manage・グループ・ルート作成)・member
