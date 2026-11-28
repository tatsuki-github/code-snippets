# Postgres + pgvector を RAG のベクトルストアにする（Drizzle ORM：vector 列・HNSW 索引・upsert・テナントで絞ったコサイン距離の検索・マイグレーション SQL）

ID: 6c102221-6231-4147-a82d-506d559e2db2
Revision: 3
Fingerprint: 245e7009a6ae409046833cf8035804040df9078d8c69be7864409be90af60257

## 用途
Drizzle の pg-core で vector 列と HNSW（vector_cosine_ops）の索引を持つ rag_chunks テーブルを定義し、CREATE EXTENSION vector を含むマイグレーション SQL を同梱する。チャンクは ON CONFLICT で upsert し、再取り込みで減った分を消す。検索は cosineDistance（<=>）の昇順で tenant_id を必ず条件に入れ、類似度のしきい値・ef_search・iterative_scan を指定できる。
- RAG のベクトルストアを新しい案件に組み込むときの土台として。
- Drizzle の pg-core で vector 列と HNSW（vector_cosine_ops）の索引を持つ rag_chunks テーブルを定義し、CREATE EXTENSION vector を含むマイグレーション SQL を同梱する。チャンクは ON CONFLICT で upsert し、再取り込みで減った分を消す。検索は cosineDistance（<=>）の昇順で tenant_id を必ず条件に入れ、類似度のしきい値・ef_search・iterative_scan を指定できる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- drizzle-orm: ^0.45.4 (runtime) Drizzle ORM（pg-core の vector 列・cosineDistance）。ドライバー（pg など）は案件側で選んで入れる。
- ai: ^7.0.184 (runtime) Vercel AI SDK（同梱の embeddings.ts が embedMany に使う）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install drizzle-orm ai。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- pgvectorStore.ts
- pgvectorStore.sql
- embeddings.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. pgvectorStore.ts、pgvectorStore.sql、embeddings.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（pgvectorStore.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.ts

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- pgvector 0.5 以上が必要（iterative_scan は 0.8 以上）。Azure Database for PostgreSQL フレキシブル サーバーでは azure.extensions に VECTOR を許可してから CREATE EXTENSION する。HNSW の索引は 2,000 次元まで（それを超えるなら halfvec か次元の縮小）。次元数（EMBEDDING_DIMENSIONS）は埋め込みモデルに合わせ、変えるなら列を作り直す。ORDER BY の式を変えると索引が使われないので、類似度でなく距離で並べる。テナントで強く絞ると候補が足りなくなることがあり、そのときは iterativeScan か ef_search を上げる。大量投入の前に索引を落として後から作るほうが速い。
- 同梱テスト（pgvectorStore.snippet-test.ts）で drizzle.mock() と .toSQL() を使い、DB に接続せずに upsert（ON CONFLICT と excluded）・削除・検索（<=>・tenant_id の条件・並び順・LIMIT・しきい値）の SQL とパラメーター、getTableConfig での列型と索引、同梱 SQL の内容、投入前の検証、SET LOCAL と並べ直しを確認。マイグレーション SQL は drizzle-kit generate の出力と照合した。実際の Postgres / pgvector での実行は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（pgvectorStore.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/rag/pgvectorStore.ts",
    "commit": null,
    "sha256": "ac1a6116e49e0aea573d0c170202f497f0c58a16855fb35b832541aa769d1b85",
    "modified": false
  },
  "provenance": [
    {
      "file": "pgvectorStore.ts",
      "path": "scripts/catalog/stack-library/rag/pgvectorStore.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "pgvectorStore.sql",
      "path": "scripts/catalog/stack-library/rag/pgvectorStore.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "embeddings.ts",
      "path": "scripts/catalog/stack-library/rag/embeddings.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
