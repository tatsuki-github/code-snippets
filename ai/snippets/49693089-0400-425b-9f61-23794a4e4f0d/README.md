# Azure AI Search を RAG のベクトルストアにする（@azure/search-documents 13：HNSW のインデックス定義・バッチ投入・テナントで絞ったハイブリッド検索・セマンティック ランカー）

ID: 49693089-0400-425b-9f61-23794a4e4f0d
Revision: 2
Fingerprint: fc1763dd2011917975a351cfbe6f5b1edc791205c8935cbb6f760acfc48a6c2a

## 用途
チャンク用のインデックス（filterable な tenantId・日本語アナライザー・HNSW / cosine のベクトル フィールド・任意のセマンティック構成）を定義して作る。mergeOrUploadDocuments でバッチ投入し、一部だけ失敗した結果も例外にする。検索はテキストとベクトルのハイブリッドで、OData の $filter（値はエスケープ）と preFilter で必ずテナントに絞る。認証は既定で DefaultAzureCredential、環境変数のキーにも対応する。
- RAG のベクトルストアを新しい案件に組み込むときの土台として。
- チャンク用のインデックス（filterable な tenantId・日本語アナライザー・HNSW / cosine のベクトル フィールド・任意のセマンティック構成）を定義して作る。mergeOrUploadDocuments でバッチ投入し、一部だけ失敗した結果も例外にする。検索はテキストとベクトルのハイブリッドで、OData の $filter（値はエスケープ）と preFilter で必ずテナントに絞る。認証は既定で DefaultAzureCredential、環境変数のキーにも対応する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- @azure/search-documents: ^13.1.0 (runtime) Azure AI Search のクライアント（SearchClient・SearchIndexClient）。
- @azure/identity: ^4.14.1 (runtime) DefaultAzureCredential（キーなしの認証）。
- ai: ^7.0.184 (runtime) Vercel AI SDK（同梱の embeddings.ts が embedMany に使う）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @azure/search-documents @azure/identity ai。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- azureAiSearchStore.ts
- embeddings.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. azureAiSearchStore.ts、embeddings.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（azureAiSearchStore.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- Entra ID で使うにはサービスの API アクセス制御を RBAC（または両方）にし、Search Index Data Contributor / Reader などのロールを付ける。ベクトル フィールドの次元数やアナライザーは後から変えられず、インデックスの作り直しが要る。セマンティック ランカーは Basic 以上で、有効化と従量課金が必要。ハイブリッドの score は RRF の値で、しきい値には使えない（rerankerScore を使う）。テナントの絞り込みは filter に頼るので、クライアント側から filter を受け取らない。キーはサーバーだけに置き、ブラウザーに出さない。
- 同梱テスト（azureAiSearchStore.snippet-test.ts）で偽の SearchClient を使い、インデックス定義（キー・filterable・アナライザー・HNSW・プロファイル・セマンティック構成）、バッチの分け方と 207 の一部失敗、送る前の検証、ハイブリッド検索の filter・preFilter・select・queryType、OData のエスケープとキーの形式、削除の条件を確認。実際の Azure AI Search への接続は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（azureAiSearchStore.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/rag/azureAiSearchStore.ts",
    "commit": null,
    "sha256": "0b75b59f4b7eb7a83a9d253a1e31191309a94532034aa5d0fdffe319c37a8215",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureAiSearchStore.ts",
      "path": "scripts/catalog/stack-library/rag/azureAiSearchStore.ts",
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
