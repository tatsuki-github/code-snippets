# lab-pipeline(遺伝子解析ラボの業務システム)

BizDev Tech の「遺伝子解析業務向けシステム機能追加・設計改善支援」の案件例をもとにした、15 本目のダミー案件。**API とテスト**まで(画面は未作成、解析そのものは含まない)。
経緯・要件対応表・見積・見つかった不足は [docs/案件概要.md](docs/案件概要.md)。

- 検体・プレート・実行・ワーカー・承認・廃棄: `src/service.ts`
- スキーマ(パイプラインの不変化・一意制約・監査トリガー): `db/app_schema.sql`
- 順序・再試行・失敗の波及: `src/lib/workflowDag.ts`、ID と検査文字: `src/lib/labIds.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 23 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) FIELD_ENCRYPTION_KEY=$(openssl rand -base64 32) BLIND_INDEX_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 管理者(admin): `POST /api/pipelines`(ステップと依存関係、`retries`)。同じ名前で出し直すと版が上がる
2. 技師(tech): `POST /api/plates` → `POST /api/samples`(検体 ID が返る)→ `POST /api/samples/:id/place`(プレートとウェル)→ `POST /api/runs`(実行番号と指紋が決まる)
3. 解析ワーカー(worker ロールのサービスアカウント): `POST /api/worker/claim` → 処理 → `POST /api/worker/complete`(長い処理は `heartbeat`)。品質検査の不合格は `outcome: failed` + `qc: true`
4. 査読者(reviewer): `POST /api/runs/:id/approve`(開始した本人は不可)。結果の参照は `GET /api/samples/:id/result`
5. 技師: `POST /api/samples/:id/dispose`(保管期間後)。履歴は `GET /api/samples/:id/custody`
6. 運営: `POST /api/admin/reap`(期限切れの貸し出しの回収。claim でも自動実行)

## 未実装・制約
- 画面、バーコード印字、解析基盤(Nextflow 等)との実接続、結果ファイルの保管(要約のみ保存)は未実装
- 暗号鍵のローテーションは `fieldCrypto` の仕組みを使えるが、再暗号化バッチは未作成
- ワーカーは Pull 型の想定。サーバー側から起動する方式にする場合は `claim` の部分を置き換える
