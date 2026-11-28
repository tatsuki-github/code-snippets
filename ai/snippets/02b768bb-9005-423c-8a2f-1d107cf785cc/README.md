# Azure Cosmos DB for NoSQL を RAG のベクトルストアにする（@azure/cosmos 4：vectorEmbeddingPolicy とベクトル索引・パラメーター化した VectorDistance・パーティション キーでのテナント分離）

ID: 02b768bb-9005-423c-8a2f-1d107cf785cc
Revision: 2
Fingerprint: d2cf1223ebd3845357d35db3df426f0893fee6783316ecb2b6130b23183bd872

## 用途
パーティション キー /tenantId のチャンク用コンテナーを、vectorEmbeddingPolicy（次元数・float32・cosine）と diskANN / quantizedFlat / flat のベクトル索引付きで定義する（ベクトルは通常の索引から外す）。並列数を抑えて upsert し、RU を集計する。検索は値をすべてパラメーターにした VectorDistance のクエリを、テナントの partitionKey を付けて実行する。
- RAG のベクトルストアを新しい案件に組み込むときの土台として。
- パーティション キー /tenantId のチャンク用コンテナーを、vectorEmbeddingPolicy（次元数・float32・cosine）と diskANN / quantizedFlat / flat のベクトル索引付きで定義する（ベクトルは通常の索引から外す）。並列数を抑えて upsert し、RU を集計する。検索は値をすべてパラメーターにした VectorDistance のクエリを、テナントの partitionKey を付けて実行する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- @azure/cosmos: ^4.10.2 (runtime) Azure Cosmos DB のクライアント（ベクトルの方針・索引の型と列挙）。
- ai: ^7.0.184 (runtime) Vercel AI SDK（同梱の embeddings.ts が embedMany に使う）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @azure/cosmos ai。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- cosmosVectorStore.ts
- embeddings.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. cosmosVectorStore.ts、embeddings.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（cosmosVectorStore.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- アカウントで Vector Search for NoSQL API の機能を有効にしておく。ベクトルの方針（パス・次元数・距離関数）はコンテナー作成時に決まり、後から変えられない。flat 索引は 505 次元まで。diskANN / quantizedFlat は少件数だと精度が落ちることがある。Entra ID（データ プレーン RBAC）ではコンテナーを作れないので、作成はデプロイ時に管理者の権限か Bicep で行う。cosine の VectorDistance は類似度を返し、ORDER BY は類似度の高い順になる。検索は RU を消費するので topK と呼び出し回数を抑える。
- 同梱テスト（cosmosVectorStore.snippet-test.ts）で偽の Container / Database を使い、コンテナー定義（パーティション キー・ベクトルの方針・索引・除外パス・次元の上限）、クエリ文とパラメーター（注入にならないこと・docId と minScore）、partitionKey の付与と RU の集計、並列 upsert と投入前の検証、削除の条件を確認。実際の Cosmos DB への接続は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（cosmosVectorStore.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/rag/cosmosVectorStore.ts",
    "commit": null,
    "sha256": "fd1b02e91ffc46657c40a0267a4608d11d968200bc86bbed4dafac7fbc0af1fa",
    "modified": false
  },
  "provenance": [
    {
      "file": "cosmosVectorStore.ts",
      "path": "scripts/catalog/stack-library/rag/cosmosVectorStore.ts",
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
