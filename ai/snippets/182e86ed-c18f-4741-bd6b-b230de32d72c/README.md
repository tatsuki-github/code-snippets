# Azure OpenAI をマネージド ID で呼ぶ（openai パッケージの AzureOpenAI + getBearerTokenProvider：チャット補完・ストリーミング・SDK の再試行）

ID: 182e86ed-c18f-4741-bd6b-b230de32d72c
Revision: 1
Fingerprint: 91f7c6fbd0ffc71eda28935202247b695653884bad3a33c6f3c09441042a81ce

## 用途
openai パッケージの AzureOpenAI を getBearerTokenProvider（スコープ https://cognitiveservices.azure.com/.default）で作り、API キーなしでチャット補完を呼ぶ。ストリーミングで差分の文字を順に返す非同期ジェネレーター、コンテンツ フィルターの検出を含み、429 などの再試行は SDK の maxRetries に任せる。
- Azure の Azure OpenAI を TypeScript から公式 SDK で使う案件の実装で。
- openai パッケージの AzureOpenAI を getBearerTokenProvider（スコープ https://cognitiveservices.azure.com/.default）で作り、API キーなしでチャット補完を呼ぶ。ストリーミングで差分の文字を順に返す非同期ジェネレーター、コンテンツ フィルターの検出を含み、429 などの再試行は SDK の maxRetries に任せる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- openai: ^7.65.0 (runtime) OpenAI 公式 SDK（AzureOpenAI クラスを含む）。
- @azure/identity: ^4.14.1 (runtime) getBearerTokenProvider と TokenCredential。
- Node.js 20 以上（ESM・TypeScript strict）。npm install openai @azure/identity。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azureOpenAI.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azureOpenAI.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（azureOpenAI.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
5. 開発環境のクラウドで、ロールの割り当てと実際の読み書きを確認する。

## 使用例
- example.ts

## 調整できる箇所
- リソース名・エンドポイント・リージョンを環境変数や設定から渡す。
- ログ出力・エラーの型を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（キー・接続文字列・パスワード）をコードに書かず、キーなしの認証を使う。
- 条件付き書き込み（ETag・バージョン・上書き禁止）や、存在しないときの扱い（404 を値なしにする）を弱めない。
- SDK の既定の再試行と、ここで足した再試行を二重にしない。

## 制約
- MI（またはローカルの自分）に Cognitive Services OpenAI User が必要。apiVersion は必須で、使う機能を含む版を指定する。model にはモデル名ではなくデプロイ名を使う。
- 同梱テストで本物の AzureOpenAI クライアントに偽の fetch を渡し、デプロイの URL・api-version・Bearer トークン・429 の再試行回数・フィルター・SSE のストリーミング（choices が空の chunk・usage）を確認。実際の Azure OpenAI への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（azureOpenAI.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azureOpenAI.ts",
    "commit": null,
    "sha256": "36d6371ba50f8124c926e8721b2ee84da8edd3251a7ded4efe71ff9f05c903ed",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureOpenAI.ts",
      "path": "scripts/catalog/cloud-library/azure/azureOpenAI.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
