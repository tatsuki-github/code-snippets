# Azure OpenAI のチャット補完（Python・openai の AzureOpenAI・Entra ID 認証（get_bearer_token_provider）：補完・文字列のストリーミング・max_retries・コンテンツフィルター）

ID: ac3005f2-3ad8-4cfe-88a4-56364ba780ea
Revision: 2
Fingerprint: 1e33e7c37ed1e0f1e9d0a4f867ff088efc846329a03286518a2b0a890609f476

## 用途
openai パッケージの AzureOpenAI に azure_ad_token_provider=get_bearer_token_provider(credential, "https://cognitiveservices.azure.com/.default") を渡して API キーなしで呼ぶ。チャット補完（本文・finish_reason・トークン数）と、本文の断片を返すストリーミングのジェネレーターを提供し、入力・出力のコンテンツフィルターを ContentFilteredError にする。
- Azure の Azure OpenAI を Python から公式 SDK で使う案件の実装で。
- openai パッケージの AzureOpenAI に azure_ad_token_provider=get_bearer_token_provider(credential, "https://cognitiveservices.azure.com/.default") を渡して API キーなしで呼ぶ。チャット補完（本文・finish_reason・トークン数）と、本文の断片を返すストリーミングのジェネレーターを提供し、入力・出力のコンテンツフィルターを ContentFilteredError にする。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- os: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- openai: >=1.45.0 (runtime) pip install openai。pip install openai。AzureOpenAI クライアント（max_completion_tokens は 1.45 以降）。3.60 で検証。
- azure.core.credentials: >=1.31.0 (runtime) pip install azure-core。pip install azure-core（各 Azure SDK の依存として入る）。例外・MatchConditions・資格情報の型。
- azure.identity: >=1.19.0 (runtime) pip install azure-identity。pip install azure-identity。DefaultAzureCredential / ManagedIdentityCredential。
- Python 3.10 以上。pip install openai azure-identity azure-core。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azure_openai.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azure_openai.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_azure_openai.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
5. 開発環境のクラウドで、ロールの割り当てと実際の読み書きを確認する。

## 使用例
- example.py

## 調整できる箇所
- リソース名・エンドポイント・リージョンを環境変数や設定から渡す。
- ログ出力・エラーの型を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（キー・接続文字列・パスワード）をコードに書かず、キーなしの認証を使う。
- 条件付き書き込み（ETag・バージョン・上書き禁止）や、存在しないときの扱い（404 を値なしにする）を弱めない。
- SDK の既定の再試行と、ここで足した再試行を二重にしない。

## 制約
- 実行する ID に「Cognitive Services OpenAI User」を割り当てる。model にはデプロイ名を渡す。api_version は既定 2024-10-21（OPENAI_API_VERSION で上書き）。429 / 5xx は openai クライアントが max_retries 回まで再試行するので重ねない。Azure はストリームの最初に choices が空のチャンクを送る。
- 同梱テスト（httpx2.MockTransport を http_client に渡した本物の AzureOpenAI）で Bearer トークン・api-key なし・デプロイの URL と api-version・本文のパラメーター・SSE のストリーミング・入力（400 content_filter）と出力のフィルターを確認。実際の Azure への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_azure_openai.py）を実行する（pip install openai azure-identity azure-core pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（5 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azure_openai.py",
    "commit": null,
    "sha256": "06b07a0c62bcabd342833f1e8e7d65cc312ac63dc72f32b6a5b671f2d707e71b",
    "modified": false
  },
  "provenance": [
    {
      "file": "azure_openai.py",
      "path": "scripts/catalog/cloud-library/azure/azure_openai.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
